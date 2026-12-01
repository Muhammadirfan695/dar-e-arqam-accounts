import assert from "node:assert/strict";
import { cascadeDelete } from "../../lib/cascade-delete";
import { test } from "node:test";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { MongoClient } from "mongodb";
import { connectDB, disconnectDB } from "../../lib/db";
import * as M from "../../models";
import {
  issueVoucher,
  receivePayment,
  moveBooks,
  generateSalary,
} from "../../lib/accounting";
import { today } from "../../lib/utils";

test(
  "transactional ledger, concurrent receipts, inventory and salaries",
  { timeout: 120000 },
  async () => {
    const binary =
      process.env.MONGOD_BINARY ??
      "C:/Program Files/MongoDB/Server/8.3/bin/mongod.exe";
    await access(binary);
    const directory = await mkdtemp(
      path.join(tmpdir(), "school-accounting-test-"),
    );
    const port = 28000 + Math.floor(Math.random() * 1000);
    const processHandle = spawn(
      binary,
      [
        "--dbpath",
        directory,
        "--port",
        String(port),
        "--bind_ip",
        "127.0.0.1",
        "--replSet",
        "schoolTest",
        "--oplogSize",
        "32",
        "--logpath",
        path.join(directory, "mongo.log"),
      ],
      { windowsHide: true, stdio: "ignore" },
    );
    let spawnError: Error | undefined;
    processHandle.on("error", (e) => {
      spawnError = e;
    });
    const direct = new MongoClient(
      `mongodb://127.0.0.1:${port}/?directConnection=true`,
      { serverSelectionTimeoutMS: 500 },
    );
    try {
      let ready = false;
      for (let i = 0; i < 60; i++) {
        if (spawnError) throw spawnError;
        try {
          await direct.connect();
          await direct.db("admin").command({ ping: 1 });
          ready = true;
          break;
        } catch {
          await new Promise((r) => setTimeout(r, 250));
        }
      }
      assert.ok(ready, "Temporary MongoDB server did not start");
      await direct.db("admin").command({
        replSetInitiate: {
          _id: "schoolTest",
          members: [{ _id: 0, host: `127.0.0.1:${port}` }],
        },
      });
      for (let i = 0; i < 60; i++) {
        const hello = await direct.db("admin").command({ hello: 1 });
        if (hello.isWritablePrimary) break;
        await new Promise((r) => setTimeout(r, 250));
      }
      process.env.MONGODB_URI = `mongodb://127.0.0.1:${port}/accounting_test?replicaSet=schoolTest`;
      await connectDB();
      for (const model of Object.values(M)) await model.createIndexes();
      const adminId = "0123456789abcdef01234567";
      const classroom = await M.Class.create({
        name: "Test class",
        defaultMonthlyFee: 1000,
      });
      const category = await M.FeeCategory.create({ name: "Dynamic tuition" });
      const booksCategory = await M.FeeCategory.create({
        name: "Custom materials",
      });
      const expenses = await M.ExpenseCategory.create({
        name: "Custom purchases",
      });
      await M.SchoolSettings.create({ booksFeeCategoryId: booksCategory._id });
      const student = await M.Student.create({
        rollNo: "T001",
        name: "Test",
        fatherName: "Parent",
        classId: classroom._id,
        whatsappNumber: "03001234567",
        openingDues: 100,
        previousDues: 100,
      });
      const due = new Date(Date.now() + 10 * 86400000)
        .toISOString()
        .slice(0, 10);
      const first = await issueVoucher(
        {
          studentId: String(student._id),
          billingMonth: 1,
          billingYear: 2090,
          dueDate: due,
          discount: 0,
          items: [{ categoryId: String(category._id), amount: 1000 }],
        },
        adminId,
      );
      const pay = {
        voucherId: first,
        amount: 400,
        method: "Cash",
        idempotencyKey: randomUUID(),
      };
      await receivePayment(pay, adminId);
      await receivePayment(pay, adminId);
      assert.equal(await M.FeePayment.countDocuments(), 1);
      assert.equal(
        (await M.Student.findById(student._id).orFail()).previousDues,
        700,
      );
      const second = await issueVoucher(
        {
          studentId: String(student._id),
          billingMonth: 2,
          billingYear: 2090,
          dueDate: due,
          discount: 100,
          items: [
            { categoryId: String(category._id), amount: 1000 },
            { categoryId: String(booksCategory._id), amount: 200 },
          ],
        },
        adminId,
      );
      assert.equal(
        (await M.Student.findById(student._id).orFail()).previousDues,
        1800,
      );
      await Promise.all([
        receivePayment(
          {
            voucherId: second,
            amount: 500,
            method: "Cash",
            idempotencyKey: randomUUID(),
          },
          adminId,
        ),
        receivePayment(
          {
            voucherId: second,
            amount: 300,
            method: "Bank",
            idempotencyKey: randomUUID(),
          },
          adminId,
        ),
      ]);
      assert.equal(
        (await M.Student.findById(student._id).orFail()).previousDues,
        1000,
      );
      assert.equal(
        (await M.FeeVoucher.findById(first).orFail()).remainingBalance,
        0,
      );
      assert.equal(
        (await M.FeeVoucher.findById(second).orFail()).remainingBalance,
        1000,
      );
      await assert.rejects(
        receivePayment(
          {
            voucherId: second,
            amount: 1001,
            method: "Cash",
            idempotencyKey: randomUUID(),
          },
          adminId,
        ),
      );
      assert.equal(await M.FeePayment.countDocuments(), 3);
      const book = await M.BookInventory.create({
        sku: "TEST-BOOK",
        name: "Notebook",
        unitCost: 50,
        sellingPrice: 100,
      });
      const purchase = {
        bookId: String(book._id),
        type: "Purchase",
        quantity: 10,
        expenseCategoryId: String(expenses._id),
        idempotencyKey: randomUUID(),
      };
      await moveBooks(purchase, adminId);
      await moveBooks(purchase, adminId);
      assert.equal(
        (await M.BookInventory.findById(book._id).orFail()).stockOnHand,
        10,
      );
      assert.equal(await M.Expense.countDocuments(), 1);
      await moveBooks(
        {
          bookId: String(book._id),
          type: "Issue",
          quantity: 2,
          studentId: String(student._id),
          voucherId: second,
          idempotencyKey: randomUUID(),
        },
        adminId,
      );
      assert.equal(
        (await M.BookInventory.findById(book._id).orFail()).stockOnHand,
        8,
      );
      await assert.rejects(
        moveBooks(
          {
            bookId: String(book._id),
            type: "Issue",
            quantity: 1,
            studentId: String(student._id),
            voucherId: second,
            idempotencyKey: randomUUID(),
          },
          adminId,
        ),
      );
      assert.equal(
        (await M.BookInventory.findById(book._id).orFail()).stockOnHand,
        8,
      );
      await assert.rejects(
        moveBooks(
          {
            bookId: String(book._id),
            type: "Return",
            quantity: 3,
            studentId: String(student._id),
            idempotencyKey: randomUUID(),
          },
          adminId,
        ),
      );
      await moveBooks(
        {
          bookId: String(book._id),
          type: "Return",
          quantity: 1,
          studentId: String(student._id),
          idempotencyKey: randomUUID(),
        },
        adminId,
      );
      assert.equal(
        (await M.BookInventory.findById(book._id).orFail()).stockOnHand,
        9,
      );
      const staff = await M.Staff.create({
        name: "Teacher",
        designation: "Teacher",
        baseSalary: 30000,
        whatsappNumber: "03001234567",
      });
      const salaryInput = {
        staffId: String(staff._id),
        billingMonth: 12,
        billingYear: 2090,
        bonus: 1000,
        deductions: 500,
        status: "Paid",
        paymentDate: today(),
      };
      const salaryId = await generateSalary(salaryInput, adminId);
      assert.equal(
        (await M.SalaryRecord.findById(salaryId).orFail()).netSalary,
        30500,
      );
      await assert.rejects(generateSalary(salaryInput, adminId));
      assert.equal(await M.SalaryRecord.countDocuments(), 1);
      // Permanent deletion requires the explicit UI confirmation marker.
      await assert.rejects(
        cascadeDelete({ entity: "student", id: String(student._id) }, adminId),
      );
      assert.ok(await M.Student.exists({ _id: student._id }));
      const remove = (entity: string, id: unknown) =>
        cascadeDelete({ entity, id: String(id), confirmed: "yes" }, adminId);
      const purchaseExpense = await M.Expense.findOne().orFail();
      await remove("expense", purchaseExpense._id);
      assert.equal(await M.Expense.countDocuments(), 0);
      assert.equal(
        await M.BookMovement.countDocuments({ expenseId: purchaseExpense._id }),
        0,
      );
      assert.equal(
        (await M.BookInventory.findById(book._id).orFail()).stockOnHand,
        0,
      );
      assert.equal(
        await M.BookMovement.countDocuments({ type: "AdjustmentIn" }),
        1,
      );
      await remove("voucher", first);
      assert.equal(
        (await M.Student.findById(student._id).orFail()).previousDues,
        400,
      );
      assert.equal(
        (await M.FeeVoucher.findById(second).orFail()).remainingBalance,
        400,
      );
      assert.equal(await M.FeePayment.countDocuments({ voucherId: first }), 0);
      await remove("salary", salaryId);
      assert.equal(await M.SalaryRecord.countDocuments(), 0);
      await generateSalary(salaryInput, adminId);
      await remove("staff", staff._id);
      assert.equal(await M.SalaryRecord.countDocuments(), 0);
      assert.equal(await M.Staff.countDocuments(), 0);

      // Deleting old charges can turn a surviving later receipt into a credit.
      const creditStudent = await M.Student.create({
        rollNo: "CREDIT",
        name: "Credit",
        fatherName: "Parent",
        classId: classroom._id,
        whatsappNumber: "03001234567",
      });
      const issue = (month: number, value: number) =>
        issueVoucher(
          {
            studentId: String(creditStudent._id),
            billingMonth: month,
            billingYear: 2090,
            dueDate: due,
            discount: 0,
            items: [{ categoryId: String(category._id), amount: value }],
          },
          adminId,
        );
      const oldCharge = await issue(1, 1000),
        laterCharge = await issue(2, 100);
      await receivePayment(
        {
          voucherId: laterCharge,
          amount: 1000,
          method: "Cash",
          idempotencyKey: randomUUID(),
        },
        adminId,
      );
      await remove("voucher", oldCharge);
      assert.equal(
        (await M.Student.findById(creditStudent._id).orFail()).creditBalance,
        900,
      );
      const future = await issue(3, 200);
      assert.equal(
        (await M.FeeVoucher.findById(future).orFail()).netPayable,
        0,
      );
      assert.equal(
        (await M.Student.findById(creditStudent._id).orFail()).creditBalance,
        700,
      );
      await remove("student", creditStudent._id);
      assert.equal(
        await M.FeePayment.countDocuments({ studentId: creditStudent._id }),
        0,
      );
      assert.equal(
        await M.FeeVoucher.countDocuments({ studentId: creditStudent._id }),
        0,
      );

      await M.SchoolSettings.updateOne(
        {},
        { $set: { monthlyFeeCategoryId: category._id } },
      );
      await remove("feeCategory", category._id);
      assert.equal(await M.FeeVoucher.countDocuments(), 0);
      assert.equal(await M.FeePayment.countDocuments(), 0);
      assert.equal(
        (await M.Student.findById(student._id).orFail()).previousDues,
        100,
      );
      assert.equal(
        (await M.SchoolSettings.findOne().orFail()).monthlyFeeCategoryId,
        null,
      );
      assert.equal(
        await M.BookMovement.countDocuments({
          type: { $in: ["Issue", "Return"] },
        }),
        0,
      );
      await remove("book", book._id);
      assert.equal(await M.BookMovement.countDocuments(), 0);
      assert.equal(await M.BookInventory.countDocuments(), 0);

      const classBook = await M.BookInventory.create({
        sku: "CLASS-BOOK",
        name: "Class book",
        classId: classroom._id,
        unitCost: 10,
      });
      await moveBooks(
        {
          bookId: String(classBook._id),
          type: "Purchase",
          quantity: 2,
          expenseCategoryId: String(expenses._id),
          idempotencyKey: randomUUID(),
        },
        adminId,
      );
      await remove("class", classroom._id);
      assert.equal(await M.Student.countDocuments(), 0);
      assert.equal(await M.BookInventory.countDocuments(), 0);
      assert.equal(await M.BookMovement.countDocuments(), 0);
      assert.equal(await M.Expense.countDocuments(), 0);
      await M.Expense.create({
        categoryId: expenses._id,
        categoryName: expenses.name,
        amount: 100,
        createdBy: adminId,
      });
      await remove("expenseCategory", expenses._id);
      assert.equal(await M.Expense.countDocuments(), 0);
      assert.equal(await M.ExpenseCategory.countDocuments(), 0);
    } finally {
      await disconnectDB();
      await direct.close();
      if (processHandle.exitCode === null) {
        const exited = once(processHandle, "exit");
        processHandle.kill();
        await exited;
      }
      const resolved = path.resolve(directory),
        root = path.resolve(tmpdir());
      if (
        resolved.startsWith(root + path.sep) &&
        path.basename(resolved).startsWith("school-accounting-test-")
      )
        await rm(resolved, {
          recursive: true,
          force: true,
          maxRetries: 5,
          retryDelay: 200,
        });
    }
  },
);
