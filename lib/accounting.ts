import { labelForStatus, displayStatus } from "./financial-status";
import { assertConfigured } from "./options";
import mongoose, { type ClientSession } from "mongoose";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  BookInventory,
  BookMovement,
  Class,
  Expense,
  ExpenseCategory,
  FeeCategory,
  FeePayment,
  FeeVoucher,
  SalaryRecord,
  SchoolSettings,
  Staff,
  Student,
} from "@/models";
import {
  date,
  objectId,
  paymentSchema,
  positiveAmount,
  salarySchema,
  voucherSchema,
} from "./validation";
import { roundMoney } from "@/models/shared";

export class BusinessError extends Error {}
export function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new BusinessError(message);
}
export async function transaction<T>(
  work: (session: ClientSession) => Promise<T>,
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => work(session));
  } finally {
    await session.endSession();
  }
}
async function receipts(studentId: unknown, session: ClientSession) {
  const values = await FeePayment.aggregate<{ total: number }>([
    { $match: { studentId } },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]).session(session);
  return roundMoney(values[0]?.total ?? 0);
}

export async function issueVoucher(input: unknown, adminId: string) {
  const { initialPayment, paymentMethod, statusLabel, ...data } =
    voucherSchema.parse(input);
  ensure(
    new Set(data.items.map((i) => i.categoryId)).size === data.items.length,
    "Select each fee category only once.",
  );
  return transaction(async (session) => {
    if (statusLabel)
      await assertConfigured("financialStatuses", statusLabel, "", session);
    await assertConfigured("paymentMethods", paymentMethod, "", session);
    const student = await Student.findOne({
      _id: data.studentId,
      status: { $ne: "Left" },
    }).session(session);
    ensure(student, "Active student not found.");
    const classroom = await Class.findById(student.classId)
      .session(session)
      .orFail();
    classroom.markModified("updatedAt");
    await classroom.save({ session });
    const latest = await FeeVoucher.findOne({ studentId: student._id })
      .sort({ billingYear: -1, billingMonth: -1 })
      .session(session);
    ensure(
      !latest ||
        data.billingYear * 12 + data.billingMonth >
          latest.billingYear * 12 + latest.billingMonth,
      "Generate vouchers in month order; this month or a later month already exists.",
    );
    const categories = await FeeCategory.find({
      _id: { $in: data.items.map((i) => i.categoryId) },
      isActive: true,
    }).session(session);
    ensure(
      categories.length === data.items.length,
      "One or more selected fee categories are inactive or missing.",
    );
    for (const category of categories) {
      category.markModified("updatedAt");
      await category.save({ session });
    }
    const issuedAt = new Date();
    // A date-only due date means the end of that school day.
    const dueDate = new Date(data.dueDate.getTime() + 86_400_000 - 1);
    ensure(dueDate >= issuedAt, "Due date cannot be before today.");
    const voucher = new FeeVoucher({
      ...data,
      paymentMethod,
      dueDate,
      voucherNo: `FV-${data.billingYear}-${randomUUID().slice(0, 12).toUpperCase()}`,
      studentSnapshot: {
        name: student.name,
        fatherName: student.fatherName,
        rollNo: student.rollNo,
        className: classroom.name,
        section: student.section ?? "",
      },
      items: data.items.map((i) => ({
        ...i,
        categoryName: categories.find((c) => String(c._id) === i.categoryId)!
          .name,
      })),
      issuedAt,
      previousDues: student.previousDues,
      creditApplied: Math.min(
        student.creditBalance ?? 0,
        Math.max(
          0,
          roundMoney(
            data.items.reduce((sum, item) => sum + item.amount, 0) -
              data.discount +
              data.fine,
          ),
        ),
      ),
      receiptBaseline: await receipts(student._id, session),
      createdBy: adminId,
    });
    await voucher.save({ session });
    student.previousDues = voucher.netPayable;
    student.creditBalance = roundMoney(
      (student.creditBalance ?? 0) - voucher.creditApplied,
    );
    // Always write the student to serialize issuance and payment transactions.
    student.markModified("previousDues");
    await student.save({ session });
    if (initialPayment > 0)
      await receivePayment(
        {
          voucherId: String(voucher._id),
          amount: initialPayment,
          method: paymentMethod,
          idempotencyKey: randomUUID(),
        },
        adminId,
        session,
      );
    if (statusLabel) {
      const issued = await FeeVoucher.findById(voucher._id)
        .session(session)
        .orFail();
      issued.statusLabel = labelForStatus(statusLabel, issued.status);
      await issued.save({ session });
    }
    return String(voucher._id);
  });
}

export async function receivePayment(
  input: unknown,
  adminId: string,
  outerSession?: ClientSession,
) {
  const data = paymentSchema.parse(input);
  const work = async (session: ClientSession) => {
    await assertConfigured("paymentMethods", data.method, "", session);
    const existing = await FeePayment.findOne({
      idempotencyKey: data.idempotencyKey,
    }).session(session);
    if (existing) {
      ensure(
        String(existing.voucherId) === data.voucherId &&
          existing.amount === data.amount,
        "This request key was already used for another payment.",
      );
      return String(existing._id);
    }
    const voucher = await FeeVoucher.findById(data.voucherId).session(session);
    ensure(voucher, "Voucher not found.");
    if (data.statusLabel)
      await assertConfigured(
        "financialStatuses",
        data.statusLabel,
        displayStatus(voucher),
        session,
      );
    const student = await Student.findById(voucher.studentId)
      .session(session)
      .orFail();
    ensure(
      data.amount <= student.previousDues &&
        data.amount <= voucher.remainingBalance,
      "Payment exceeds the outstanding voucher/student balance. Use the latest voucher for newer charges.",
    );
    const [payment] = await FeePayment.create(
      [
        {
          voucherId: data.voucherId,
          amount: data.amount,
          method: data.method,
          notes: data.notes,
          idempotencyKey: data.idempotencyKey,
          receiptNo: `RC-${randomUUID().toUpperCase()}`,
          studentId: student._id,
          paymentDate: new Date(),
          receivedBy: adminId,
        },
      ],
      { session },
    );
    student.previousDues = roundMoney(student.previousDues - data.amount);
    await student.save({ session });
    const totalReceived = await receipts(student._id, session);
    const open = await FeeVoucher.find({
      studentId: student._id,
      remainingBalance: { $gt: 0 },
    }).session(session);
    for (const document of open) {
      document.paidAmount = roundMoney(
        Math.min(
          document.netPayable,
          Math.max(0, totalReceived - document.receiptBaseline),
        ),
      );
      await document.save({ session });
    }
    const updated = await FeeVoucher.findById(voucher._id)
      .session(session)
      .orFail();
    updated.paymentMethod = data.method;
    if (data.statusLabel !== undefined)
      updated.statusLabel = labelForStatus(data.statusLabel, updated.status);
    await updated.save({ session });
    return String(payment._id);
  };
  return outerSession ? work(outerSession) : transaction(work);
}

export async function generateSalary(input: unknown, adminId: string) {
  const data = salarySchema.parse(input);
  return transaction(async (session) => {
    await assertConfigured("paymentMethods", data.paymentMethod, "", session);
    const staff = await Staff.findOne({
      _id: data.staffId,
      status: { $ne: "Inactive" },
    }).session(session);
    ensure(staff, "Active staff member not found.");
    staff.markModified("updatedAt");
    await staff.save({ session });
    await assertConfigured("financialStatuses", data.status, "", session);
    const netSalary = roundMoney(
      staff.baseSalary + data.bonus - data.deductions,
    );
    const paidAmount =
      data.paidAmount ?? (data.status === "Paid" ? netSalary : 0);
    const status =
      paidAmount === 0
        ? "Unpaid"
        : paidAmount === netSalary
          ? "Paid"
          : "Partial";
    const statusLabel = labelForStatus(data.status, status);
    const paymentDate = paidAmount > 0 ? date.parse(data.paymentDate) : null;
    ensure(
      !paymentDate || paymentDate <= new Date(),
      "Payment date cannot be in the future.",
    );
    const salary = new SalaryRecord({
      ...data,
      status,
      statusLabel,
      paidAmount,
      paymentDate,
      baseSalary: staff.baseSalary,
      staffSnapshot: { name: staff.name, designation: staff.designation },
      createdBy: adminId,
    });
    await salary.save({ session });
    return String(salary._id);
  });
}

export const movementSchema = z.object({
  bookId: objectId,
  type: z.enum(["Purchase", "Issue", "Return"]),
  quantity: z.coerce.number().int().min(1).max(1_000_000),
  studentId: z.string().default(""),
  voucherId: z.string().default(""),
  expenseCategoryId: z.string().default(""),
  idempotencyKey: z.uuid(),
});
export async function moveBooks(input: unknown, adminId: string) {
  const data = movementSchema.parse(input);
  return transaction(async (session) => {
    const existing = await BookMovement.findOne({
      idempotencyKey: data.idempotencyKey,
    }).session(session);
    if (existing) {
      ensure(
        String(existing.bookId) === data.bookId &&
          existing.type === data.type &&
          existing.quantity === data.quantity,
        "This request key was already used.",
      );
      return String(existing._id);
    }
    const book = await BookInventory.findOne({
      _id: data.bookId,
      isActive: true,
    }).session(session);
    ensure(book, "Active book not found.");
    let expenseId = null;
    let voucherId = null;
    let studentId = null;
    const unitAmount =
      data.type === "Purchase" ? book.unitCost : book.sellingPrice;
    if (data.type === "Purchase") {
      const category = await ExpenseCategory.findOne({
        _id: objectId.parse(data.expenseCategoryId),
        isActive: true,
      }).session(session);
      ensure(category, "Choose an active expense category for the purchase.");
      category.markModified("updatedAt");
      await category.save({ session });
      const amount = positiveAmount.parse(
        roundMoney(unitAmount * data.quantity),
      );
      const [expense] = await Expense.create(
        [
          {
            categoryId: category._id,
            categoryName: category.name,
            amount,
            date: new Date(),
            description: `Inventory purchase: ${book.name} × ${data.quantity}`,
            createdBy: adminId,
          },
        ],
        { session },
      );
      expenseId = expense._id;
    } else {
      const student = await Student.findById(
        objectId.parse(data.studentId),
      ).session(session);
      ensure(student, "Student not found.");
      student.markModified("updatedAt");
      await student.save({ session });
      studentId = student._id;
      if (data.type === "Issue") {
        ensure(book.stockOnHand >= data.quantity, "Insufficient stock.");
        if (unitAmount > 0) {
          const voucher = await FeeVoucher.findOne({
            _id: objectId.parse(data.voucherId),
            studentId,
          }).session(session);
          ensure(
            voucher,
            "A sale must link to a fee voucher belonging to this student.",
          );
          const settings = await SchoolSettings.findOne().session(session);
          ensure(
            settings?.booksFeeCategoryId,
            "Select the books payment category in Settings first.",
          );
          const bookCharge =
            voucher.items.find(
              (i) =>
                String(i.categoryId) === String(settings.booksFeeCategoryId),
            )?.amount ?? 0;
          const used = await BookMovement.aggregate<{ total: number }>([
            { $match: { voucherId: voucher._id, type: "Issue" } },
            {
              $group: {
                _id: null,
                total: { $sum: { $multiply: ["$quantity", "$unitAmount"] } },
              },
            },
          ]).session(session);
          ensure(
            roundMoney((used[0]?.total ?? 0) + unitAmount * data.quantity) <=
              bookCharge,
            "The linked voucher does not have enough unallocated books charges.",
          );
          voucherId = voucher._id;
          // Serialize simultaneous issues against the same voucher's charge allowance.
          voucher.markModified("notes");
          await voucher.save({ session });
        }
      } else {
        const totals = await BookMovement.aggregate<{
          _id: string;
          total: number;
        }>([
          { $match: { bookId: book._id, studentId } },
          { $group: { _id: "$type", total: { $sum: "$quantity" } } },
        ]).session(session);
        const issued = totals.find((t) => t._id === "Issue")?.total ?? 0;
        const returned = totals.find((t) => t._id === "Return")?.total ?? 0;
        ensure(
          data.quantity <= issued - returned,
          "Return exceeds the quantity issued to this student.",
        );
      }
    }
    book.stockOnHand += data.type === "Issue" ? -data.quantity : data.quantity;
    await book.save({ session });
    const [movement] = await BookMovement.create(
      [
        {
          bookId: book._id,
          type: data.type,
          quantity: data.quantity,
          unitAmount,
          studentId,
          voucherId,
          expenseId,
          idempotencyKey: data.idempotencyKey,
          recordedBy: adminId,
          notes:
            data.type === "Return"
              ? "Stock return only; no automatic fee refund."
              : "",
        },
      ],
      { session },
    );
    return String(movement._id);
  });
}
