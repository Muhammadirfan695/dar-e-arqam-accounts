import { randomUUID } from "node:crypto";
import { Types, type ClientSession } from "mongoose";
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
import { objectId } from "./validation";
import { transaction } from "./accounting";
import { roundMoney } from "@/models/shared";

const deleteInput = z.object({
  id: objectId,
  entity: z.enum([
    "student",
    "voucher",
    "staff",
    "salary",
    "expense",
    "book",
    "class",
    "feeCategory",
    "expenseCategory",
  ]),
  confirmed: z.literal("yes"),
});

/** Replay surviving charges/receipts after a historical deletion. Credits are never discarded. */
export async function rebuildLedger(
  studentId: Types.ObjectId,
  session: ClientSession,
) {
  const student = await Student.findById(studentId).session(session);
  if (!student) return;
  const vouchers = await FeeVoucher.find({ studentId })
    .sort({ issuedAt: 1, _id: 1 })
    .session(session);
  const payments = await FeePayment.find({ studentId })
    .sort({ paymentDate: 1, _id: 1 })
    .session(session);
  const totalPaid = roundMoney(payments.reduce((sum, p) => sum + p.amount, 0));
  let charges = student.openingDues;
  for (const voucher of vouchers) {
    // At equal millisecond timestamps ObjectIds preserve creation order.
    const before = roundMoney(
      payments
        .filter(
          (p) =>
            p.paymentDate < voucher.issuedAt ||
            (+p.paymentDate === +voucher.issuedAt &&
              String(p._id) < String(voucher._id)),
        )
        .reduce((sum, p) => sum + p.amount, 0),
    );
    const current = roundMoney(
      voucher.items.reduce((sum, item) => sum + item.amount, 0) +
        (voucher.fine ?? 0) -
        voucher.discount,
    );
    const balanceAtIssue = roundMoney(charges - before);
    voucher.previousDues = Math.max(0, balanceAtIssue);
    voucher.creditApplied = Math.min(current, Math.max(0, -balanceAtIssue));
    voucher.receiptBaseline = before;
    const payable = roundMoney(
      voucher.previousDues + current - voucher.creditApplied,
    );
    voucher.paidAmount = Math.min(payable, roundMoney(totalPaid - before));
    await voucher.save({ session });
    charges = roundMoney(charges + current);
  }
  student.previousDues = Math.max(0, roundMoney(charges - totalPaid));
  student.creditBalance = Math.max(0, roundMoney(totalPaid - charges));
  student.markModified("previousDues");
  await student.save({ session });
}

export async function cascadeDelete(input: unknown, adminId: string) {
  const { id, entity } = deleteInput.parse(input);
  const root = new Types.ObjectId(id);
  return transaction(async (session) => {
    const students =
      entity === "class"
        ? await Student.find({ classId: root }).select("_id").session(session)
        : [];
    const studentIds =
      entity === "student" ? [root] : students.map((s) => s._id);
    const books =
      entity === "class"
        ? await BookInventory.find({ classId: root })
            .select("_id")
            .session(session)
        : [];
    const bookIds = entity === "book" ? [root] : books.map((b) => b._id);
    const vouchers = await FeeVoucher.find({
      $or: [
        { studentId: { $in: studentIds } },
        ...(entity === "voucher" ? [{ _id: root }] : []),
        ...(entity === "feeCategory" ? [{ "items.categoryId": root }] : []),
      ],
    })
      .select("_id studentId")
      .session(session);
    const voucherIds = vouchers.map((v) => v._id);
    const purchaseLinks = await BookMovement.find({
      bookId: { $in: bookIds },
      expenseId: { $ne: null },
    })
      .select("expenseId")
      .session(session);
    const expenses = await Expense.find({
      $or: [
        { _id: { $in: purchaseLinks.map((m) => m.expenseId) } },
        ...(entity === "expense" ? [{ _id: root }] : []),
        ...(entity === "expenseCategory" ? [{ categoryId: root }] : []),
      ],
    })
      .select("_id")
      .session(session);
    const expenseIds = expenses.map((e) => e._id);
    const movements = await BookMovement.find({
      $or: [
        { studentId: { $in: studentIds } },
        { voucherId: { $in: voucherIds } },
        { bookId: { $in: bookIds } },
        { expenseId: { $in: expenseIds } },
      ],
    }).session(session);
    const removedByBook = new Map<string, number>();
    for (const m of movements) {
      const delta = ["Issue", "AdjustmentOut"].includes(m.type)
        ? -m.quantity
        : m.quantity;
      removedByBook.set(
        String(m.bookId),
        (removedByBook.get(String(m.bookId)) ?? 0) + delta,
      );
    }
    await BookMovement.deleteMany(
      { _id: { $in: movements.map((m) => m._id) } },
      { session },
    );
    // Returns have a student/book link, not a voucher link. Trim returns that no longer
    // have surviving issues, rather than leave an impossible return history.
    for (const [bookId, removedDelta] of removedByBook) {
      if (bookIds.some((id) => String(id) === bookId)) continue;
      const book = await BookInventory.findById(bookId).session(session);
      if (!book) continue;
      let stock = book.stockOnHand - removedDelta;
      const history = await BookMovement.find({
        bookId,
        type: { $in: ["Issue", "Return"] },
      })
        .sort({ occurredAt: 1, _id: 1 })
        .session(session);
      const allowed = new Map<string, number>();
      for (const m of history.filter((m) => m.type === "Issue"))
        allowed.set(
          String(m.studentId),
          (allowed.get(String(m.studentId)) ?? 0) + m.quantity,
        );
      for (const m of history.filter((m) => m.type === "Return")) {
        const remaining = allowed.get(String(m.studentId)) ?? 0;
        const kept = Math.min(remaining, m.quantity);
        stock -= m.quantity - kept;
        allowed.set(String(m.studentId), remaining - kept);
        if (!kept) await m.deleteOne({ session });
        else if (kept !== m.quantity) {
          m.quantity = kept;
          await m.save({ session });
        }
      }
      // Deleting a purchase after stock was issued must not create negative stock.
      // Preserve an explicit reconciliation entry so the movement sum stays correct.
      if (stock < 0)
        await BookMovement.create(
          [
            {
              bookId: book._id,
              type: "AdjustmentIn",
              quantity: -stock,
              unitAmount: 0,
              idempotencyKey: randomUUID(),
              recordedBy: adminId,
              notes:
                "Reconciled to zero after permanent deletion of purchase history.",
            },
          ],
          { session },
        );
      book.stockOnHand = Math.max(0, stock);
      book.markModified("stockOnHand");
      await book.save({ session });
    }
    await FeePayment.deleteMany(
      {
        $or: [
          { voucherId: { $in: voucherIds } },
          { studentId: { $in: studentIds } },
        ],
      },
      { session },
    );
    await FeeVoucher.deleteMany({ _id: { $in: voucherIds } }, { session });
    await Expense.deleteMany({ _id: { $in: expenseIds } }, { session });
    await BookInventory.deleteMany({ _id: { $in: bookIds } }, { session });
    await Student.deleteMany({ _id: { $in: studentIds } }, { session });
    if (entity === "staff") {
      await SalaryRecord.deleteMany({ staffId: root }, { session });
      await Staff.deleteOne({ _id: root }, { session });
    }
    if (entity === "salary")
      await SalaryRecord.deleteOne({ _id: root }, { session });
    if (entity === "class") await Class.deleteOne({ _id: root }, { session });
    if (entity === "feeCategory") {
      await SchoolSettings.updateMany(
        { monthlyFeeCategoryId: root },
        { $set: { monthlyFeeCategoryId: null } },
        { session },
      );
      await SchoolSettings.updateMany(
        { booksFeeCategoryId: root },
        { $set: { booksFeeCategoryId: null } },
        { session },
      );
      await FeeCategory.deleteOne({ _id: root }, { session });
    }
    if (entity === "expenseCategory")
      await ExpenseCategory.deleteOne({ _id: root }, { session });
    const affected = new Map(
      vouchers.map((v) => [String(v.studentId), v.studentId]),
    );
    for (const [key, studentId] of affected)
      if (!studentIds.some((id) => String(id) === key))
        await rebuildLedger(studentId, session);
  });
}
