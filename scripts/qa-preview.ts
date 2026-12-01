// Isolated browser QA: never connects to the school database or reads .env credentials.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { MongoClient } from "mongodb";
import bcrypt from "bcryptjs";
import { connectDB, disconnectDB } from "../lib/db";
import { signSession } from "../lib/session";
import * as M from "../models";

async function main() {
  const directory = await mkdtemp(path.join(tmpdir(), "school-browser-qa-"));
  const port = 29501;
  const dbProcess = spawn(
    process.env.MONGOD_BINARY ??
      "C:/Program Files/MongoDB/Server/8.3/bin/mongod.exe",
    [
      "--dbpath",
      directory,
      "--port",
      String(port),
      "--bind_ip",
      "127.0.0.1",
      "--replSet",
      "schoolQA",
      "--oplogSize",
      "32",
      "--logpath",
      path.join(directory, "mongo.log"),
    ],
    { windowsHide: true, stdio: "ignore" },
  );
  const direct = new MongoClient(
    `mongodb://127.0.0.1:${port}/?directConnection=true`,
    { serverSelectionTimeoutMS: 500 },
  );
  let web: ReturnType<typeof spawn> | undefined;
  let finished = false;
  async function cleanup() {
    if (finished) return;
    finished = true;
    await disconnectDB();
    await direct.close();
    for (const child of [web, dbProcess])
      if (child && child.exitCode === null) {
        const exit = once(child, "exit");
        child.kill();
        await exit;
      }
    const resolved = path.resolve(directory);
    if (
      resolved.startsWith(path.resolve(tmpdir()) + path.sep) &&
      path.basename(resolved).startsWith("school-browser-qa-")
    )
      await rm(resolved, {
        recursive: true,
        force: true,
        maxRetries: 5,
        retryDelay: 200,
      });
  }
  process.on("SIGINT", () => void cleanup().then(() => process.exit(0)));
  process.on("SIGTERM", () => void cleanup().then(() => process.exit(0)));
  try {
    for (let i = 0; i < 60; i++) {
      try {
        await direct.connect();
        await direct.db("admin").command({ ping: 1 });
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    await direct
      .db("admin")
      .command({
        replSetInitiate: {
          _id: "schoolQA",
          members: [{ _id: 0, host: `127.0.0.1:${port}` }],
        },
      });
    for (let i = 0; i < 60; i++) {
      if ((await direct.db("admin").command({ hello: 1 })).isWritablePrimary)
        break;
      await new Promise((r) => setTimeout(r, 250));
    }
    process.env.MONGODB_URI = `mongodb://127.0.0.1:${port}/browser_qa?replicaSet=schoolQA`;
    process.env.AUTH_SECRET = randomBytes(48).toString("hex");
    await connectDB();
    for (const model of Object.values(M)) await model.createIndexes();
    const admin = await M.Admin.create({
      name: "QA Administrator",
      email: "qa@example.test",
      passwordHash: await bcrypt.hash("School-QA-only-2026", 12),
    });
    const fee = await M.FeeCategory.create({
      name: "Tuition",
      defaultAmount: 2500,
    });
    const books = await M.FeeCategory.create({
      name: "Books and copies",
      defaultAmount: 500,
    });
    await M.ExpenseCategory.create({ name: "Supplies" });
    await M.SchoolSettings.create({
      name: "Dar-e-Arqam School",
      address: "School office",
      contactNumber: "03001234567",
      monthlyFeeCategoryId: fee._id,
      booksFeeCategoryId: books._id,
    });
    const classroom = await M.Class.create({
      name: "Grade 1",
      defaultMonthlyFee: 2500,
    });
    await M.Student.create({
      name: "Ali Ahmed",
      fatherName: "Ahmed Khan",
      rollNo: "QA-001",
      classId: classroom._id,
      whatsappNumber: "03001234567",
      admissionDate: new Date(),
    });
    await M.Staff.create({
      name: "Ayesha Khan",
      designation: "Teacher",
      baseSalary: 30000,
      whatsappNumber: "03001234567",
    });
    await M.BookInventory.create({
      name: "English notebook",
      sku: "QA-NOTE",
      unitCost: 50,
      sellingPrice: 100,
    });
    web = spawn(
      process.execPath,
      [
        "node_modules/next/dist/bin/next",
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        "3200",
      ],
      {
        windowsHide: true,
        stdio: "inherit",
        env: { ...process.env, NODE_ENV: "production" },
      },
    );
    for (let i = 0; i < 60; i++) {
      try {
        if ((await fetch("http://localhost:3200/login")).ok) break;
      } catch {}
      await new Promise((r) => setTimeout(r, 250));
    }
    const token = await signSession(String(admin._id), 0);
    for (const route of [
      "/",
      "/students",
      "/students/new",
      "/fees",
      "/fees/new",
      "/staff",
      "/staff/new",
      "/salaries",
      "/salaries/new",
      "/expenses",
      "/inventory",
      "/settings",
    ]) {
      const unauthorized = await fetch(`http://localhost:3200${route}`, {
        redirect: "manual",
      });
      const unauthBody = await unauthorized.text();
      if (
        ![307, 303].includes(unauthorized.status) &&
        !unauthBody.includes("NEXT_REDIRECT")
      )
        throw new Error(`Route was not protected: ${route}`);
      const response = await fetch(`http://localhost:3200${route}`, {
        headers: { Cookie: `school-session=${token}` },
      });
      const body = await response.text();
      if (!response.ok || body.includes("We couldn’t load this page"))
        throw new Error(`Authenticated route failed: ${route}`);
    }
    console.info(
      "Protected-route smoke checks passed. Isolated QA preview ready at http://localhost:3200/login",
    );
    console.info("Temporary QA login: qa@example.test / School-QA-only-2026");
    // Read one line to close deterministically from a shell or automation session.
    process.stdin.resume();
    process.stdin.once(
      "data",
      () => void cleanup().then(() => process.exit(0)),
    );
    setTimeout(
      () => void cleanup().then(() => process.exit(0)),
      30 * 60_000,
    ).unref();
  } catch (error) {
    await cleanup();
    throw error;
  }
}
main().catch((error) => {
  console.error(error instanceof Error ? error.message : "QA preview failed");
  process.exitCode = 1;
});
