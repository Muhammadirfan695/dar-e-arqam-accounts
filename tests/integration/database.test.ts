import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { promisify } from "node:util";
import { test } from "node:test";
import bcrypt from "bcryptjs";
import { connectDB, disconnectDB } from "../../lib/db";
import * as models from "../../models";

const run = promisify(execFile);

test(
  "local MongoDB: connection caching, indexes, seed reruns and credential safety",
  { timeout: 60000 },
  async () => {
    const databaseName = `dar_e_arqam_test_${randomUUID().replaceAll("-", "")}`;
    const uri = `mongodb://127.0.0.1:27017/${databaseName}`;
    process.env.MONGODB_URI = uri;
    const password = randomUUID();
    const env = {
      ...process.env,
      MONGODB_URI: uri,
      SEED_ADMIN_EMAIL: "seed@example.test",
      SEED_ADMIN_PASSWORD: password,
      SEED_ADMIN_NAME: "Test Admin",
    };
    const connections = await Promise.all(
      Array.from({ length: 5 }, () => connectDB()),
    );
    assert.ok(connections.every((connection) => connection === connections[0]));
    const db = connections[0];
    try {
      for (const model of Object.values(models)) await model.createIndexes();
      await run(
        process.execPath,
        ["node_modules/tsx/dist/cli.mjs", "scripts/seed.ts"],
        { env },
      );
      const admin = await models.Admin.findOne({ email: env.SEED_ADMIN_EMAIL })
        .select("+passwordHash")
        .orFail();
      assert.ok(await bcrypt.compare(password, admin.passwordHash));
      assert.equal("passwordHash" in admin.toJSON(), false);
      assert.equal(
        (await models.Admin.findById(admin._id).orFail()).passwordHash,
        undefined,
      );
      await models.FeeCategory.updateOne(
        { name: "Monthly Fee" },
        { $set: { defaultAmount: 2500, isActive: false } },
      );
      await models.SchoolSettings.updateOne(
        { singletonKey: "school" },
        { $set: { address: "Preserve this address" } },
      );
      await run(
        process.execPath,
        ["node_modules/tsx/dist/cli.mjs", "scripts/seed.ts"],
        { env: { ...env, SEED_ADMIN_PASSWORD: "" } },
      );
      assert.equal(await models.Admin.countDocuments(), 1);
      assert.equal(await models.Class.countDocuments(), 11);
      assert.equal(await models.FeeCategory.countDocuments(), 8);
      assert.equal(await models.ExpenseCategory.countDocuments(), 6);
      const category = await models.FeeCategory.findOne({
        name: "Monthly Fee",
      }).orFail();
      assert.equal(category.defaultAmount, 2500);
      assert.equal(category.isActive, false);
      assert.equal(
        (await models.SchoolSettings.findOne().orFail()).address,
        "Preserve this address",
      );
      assert.equal(
        (
          await models.Admin.findById(admin._id)
            .select("+passwordHash")
            .orFail()
        ).passwordHash,
        admin.passwordHash,
      );
      await assert.rejects(
        models.FeeCategory.create({ name: "monthly fee" }),
        (error: unknown) => (error as { code: number }).code === 11000,
      );
      const classDoc = await models.Class.findOne().orFail();
      const student = {
        rollNo: "A001",
        name: "Ali",
        fatherName: "Ahmed",
        classId: classDoc._id,
        whatsappNumber: "03001234567",
      };
      await models.Student.create(student);
      await assert.rejects(
        models.Student.create(student),
        (error: unknown) => (error as { code: number }).code === 11000,
      );
      await disconnectDB();
      await connectDB();
      assert.equal(await models.Student.countDocuments(), 1);
    } finally {
      // Only remove the random database created by this test, never an environment URI.
      if (
        db.connection.name === databaseName &&
        /^dar_e_arqam_test_[a-f0-9]{32}$/.test(databaseName)
      ) {
        await db.connection.dropDatabase();
      }
      await disconnectDB();
    }
  },
);
