import assert from "node:assert/strict";
import { test } from "node:test";
import { Types } from "mongoose";
import {
  BookMovement,
  Expense,
  FeeVoucher,
  SalaryRecord,
  Student,
} from "../models";
import { isWhatsAppNumber, normalizeWhatsAppNumber } from "../lib/phone";

const id = () => new Types.ObjectId();
const voucher = () =>
  new FeeVoucher({
    voucherNo: "FV-2026-001",
    studentId: id(),
    studentSnapshot: {
      name: "Ali",
      fatherName: "Ahmed",
      rollNo: "001",
      className: "Grade 1",
    },
    billingMonth: 12,
    billingYear: 2026,
    issuedAt: new Date("2026-12-01T00:00:00Z"),
    dueDate: new Date("2026-12-10T00:00:00Z"),
    items: [{ categoryId: id(), categoryName: "Custom fee", amount: 1500.25 }],
    previousDues: 200,
    discount: 100.25,
    paidAmount: 500,
    createdBy: id(),
  });

test("phone normalization supports Pakistani input and rejects malformed numbers", () => {
  for (const value of [
    "03001234567",
    "+92 300-1234567",
    "00923001234567",
    "3001234567",
  ]) {
    assert.equal(normalizeWhatsAppNumber(value), "923001234567");
  }
  assert.equal(isWhatsAppNumber("923001234567"), true);
  assert.equal(isWhatsAppNumber("92300123456"), false);
  assert.equal(isWhatsAppNumber("92300abc567"), false);
});

test("voucher derives totals and payment status instead of trusting submitted totals", async () => {
  const doc = voucher();
  doc.netPayable = 999;
  await doc.validate();
  assert.equal(doc.currentTotal, 1500.25);
  assert.equal(doc.netPayable, 1600);
  assert.equal(doc.remainingBalance, 1100);
  assert.equal(doc.status, "Partial");
  doc.paidAmount = 1600;
  await doc.validate();
  assert.equal(doc.status, "Paid");
  doc.paidAmount = 0;
  await doc.validate();
  assert.equal(doc.status, "Unpaid");
});

test("voucher rejects overpayment, excessive discounts, empty and duplicate categories", async () => {
  const overpaid = voucher();
  overpaid.paidAmount = 2000;
  await assert.rejects(overpaid.validate(), /Payment cannot exceed/);
  const discounted = voucher();
  discounted.discount = 1600;
  await assert.rejects(discounted.validate(), /Discount cannot exceed/);
  const empty = voucher();
  empty.items.splice(0);
  await assert.rejects(empty.validate(), /distinct fee categories/);
  const duplicate = voucher();
  duplicate.items.push(duplicate.items[0].toObject());
  await assert.rejects(duplicate.validate(), /distinct fee categories/);
});

test("student normalizes roll number and phone; rejects negative or fractional-paisa dues", async () => {
  const doc = new Student({
    rollNo: " a-01 ",
    name: "Ali",
    fatherName: "Ahmed",
    classId: id(),
    whatsappNumber: "03001234567",
  });
  await doc.validate();
  assert.equal(doc.rollNo, "A-01");
  assert.equal(doc.whatsappNumber, "923001234567");
  doc.previousDues = -1;
  await assert.rejects(doc.validate());
  doc.previousDues = 0.001;
  await assert.rejects(doc.validate());
  doc.previousDues = 0.0000001;
  await assert.rejects(doc.validate());
});

test("salary derives net salary and requires a date only when paid", async () => {
  const doc = new SalaryRecord({
    staffId: id(),
    staffSnapshot: { name: "Ayesha", designation: "Teacher" },
    billingMonth: 12,
    billingYear: 2026,
    baseSalary: 30000,
    bonus: 1000,
    deductions: 500,
    createdBy: id(),
  });
  await doc.validate();
  assert.equal(doc.netSalary, 30500);
  doc.status = "Paid";
  await assert.rejects(doc.validate(), /requires a payment date/);
  doc.paymentDate = new Date();
  await doc.validate();
  doc.deductions = 40000;
  await assert.rejects(doc.validate(), /Deductions cannot exceed/);
});

test("expenses require a positive amount and book issues require a student", async () => {
  const expense = new Expense({
    categoryId: id(),
    categoryName: "Custom expense",
    amount: 0,
    createdBy: id(),
  });
  await assert.rejects(expense.validate());
  const movement = new BookMovement({
    bookId: id(),
    idempotencyKey: "issue-1",
    type: "Issue",
    quantity: 2,
    recordedBy: id(),
  });
  await assert.rejects(movement.validate(), /Student is required/);
  movement.studentId = id();
  await movement.validate();
  movement.quantity = 1.5;
  await assert.rejects(movement.validate());
});

test("fine is additive, legacy vouchers default to zero, and unpaid is preserved until receipt", async () => {
  const doc = voucher();
  doc.paidAmount = 0;
  await doc.validate();
  assert.equal(doc.fine, 0);
  assert.equal(doc.status, "Unpaid");
  doc.fine = 75.5;
  await doc.validate();
  assert.equal(doc.netPayable, 1675.5);
  assert.equal(doc.remainingBalance, 1675.5);
  doc.paidAmount = 25.5;
  await doc.validate();
  assert.equal(doc.status, "Partial");
  assert.equal(doc.remainingBalance, 1650);
});
test("existing students without sections and custom statuses remain valid", async () => {
  const doc = new Student({
    rollNo: "LEGACY",
    name: "Student",
    fatherName: "Parent",
    classId: id(),
    whatsappNumber: "03001234567",
    status: "Free / Scholarship",
  });
  await doc.validate();
  assert.equal(doc.section, "");
  assert.equal(doc.previousDues, 0);
});

test("partial salary has a real paid amount and requires its payment date", async () => {
  const doc = new SalaryRecord({
    staffId: id(),
    staffSnapshot: { name: "Teacher", designation: "Teacher" },
    billingMonth: 1,
    billingYear: 2027,
    baseSalary: 1000,
    bonus: 0,
    deductions: 0,
    paidAmount: 250,
    statusLabel: "Bank processing",
    createdBy: id(),
  });
  await assert.rejects(doc.validate(), /payment date/);
  doc.paymentDate = new Date();
  await doc.validate();
  assert.equal(doc.status, "Partial");
  assert.equal(doc.statusLabel, "Bank processing");
  doc.paidAmount = 1001;
  await assert.rejects(doc.validate(), /exceed/);
});
test("custom voucher labels preserve computed balances and legacy expenses remain paid", async () => {
  const v = voucher();
  v.statusLabel = "Under review";
  await v.validate();
  assert.equal(v.status, "Partial");
  assert.equal(v.statusLabel, "Under review");
  const expense = new Expense({
    categoryId: id(),
    categoryName: "General",
    amount: 50,
    createdBy: id(),
  });
  await expense.validate();
  assert.equal(expense.status, "Paid");
});
