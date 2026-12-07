"use server";
import { manageOption } from "@/lib/manage-options";
import {
  FinancialStatusError,
  labelForStatus,
  displayStatus,
  salaryPaid,
} from "@/lib/financial-status";
import { rebuildLedger, cascadeDelete } from "@/lib/cascade-delete";
import { revalidatePath } from "next/cache";
import { assertConfigured, ConfiguredOptionError } from "@/lib/options";
import { Types } from "mongoose";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import {
  BookInventory,
  BookMovement,
  Class,
  Expense,
  ExpenseCategory,
  FeeCategory,
  FeeVoucher,
  SalaryRecord,
  SchoolSettings,
  Staff,
  Student,
} from "@/models";
import {
  voucherSchema,
  amount,
  date,
  note,
  objectId,
  positiveAmount,
  staffSchema,
  studentSchema,
  text,
  type ActionResult,
} from "@/lib/validation";
import {
  BusinessError,
  ensure,
  generateSalary,
  issueVoucher,
  moveBooks,
  receivePayment,
  transaction,
} from "@/lib/accounting";
import { databaseErrorHint } from "@/lib/db-errors";

export async function mutate(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  const admin = await requireAdmin();
  const raw = Object.fromEntries(form);
  const operation = String(raw.operation);
  try {
    const id = raw.id ? objectId.parse(raw.id) : undefined;
    let resultId: string | undefined;
    if (operation === "option") await manageOption(raw);
    else if (operation === "voucher")
      resultId = await issueVoucher(
        { ...raw, items: JSON.parse(String(raw.items)) },
        String(admin._id),
      );
    else if (operation === "payment")
      resultId = await receivePayment(
        { ...raw, method: raw.method ?? raw.paymentMethod },
        String(admin._id),
      );
    else if (operation === "salary")
      resultId = await generateSalary(raw, String(admin._id));
    else if (operation === "movement")
      resultId = await moveBooks(raw, String(admin._id));
    else if (operation === "delete")
      await cascadeDelete(raw, String(admin._id));
    else
      await transaction(async (session) => {
        switch (operation) {
          case "editVoucher": {
            const doc = await FeeVoucher.findById(id).session(session);
            ensure(doc, "Voucher not found.");
            const data = voucherSchema.parse({
              ...raw,
              studentId: String(doc.studentId),
              billingMonth: doc.billingMonth,
              billingYear: doc.billingYear,
              items: JSON.parse(String(raw.items)),
            });
            ensure(
              new Set(data.items.map((i) => i.categoryId)).size ===
                data.items.length,
              "Duplicate fee categories.",
            );
            const cats = await FeeCategory.find({
              _id: { $in: data.items.map((i) => i.categoryId) },
            }).session(session);
            ensure(cats.length === data.items.length, "Fee category missing.");
            doc.items.splice(
              0,
              doc.items.length,
              ...data.items.map((i) => ({
                ...i,
                categoryId: new Types.ObjectId(i.categoryId),
                categoryName: cats.find((c) => String(c._id) === i.categoryId)!
                  .name,
              })),
            );
            const settings = await SchoolSettings.findOne().session(session);
            const issued = await BookMovement.find({
              voucherId: doc._id,
              type: "Issue",
            }).session(session);
            if (issued.length)
              ensure(
                data.items
                  .filter(
                    (i) =>
                      i.categoryId === String(settings?.booksFeeCategoryId),
                  )
                  .reduce((sum, i) => sum + i.amount, 0) >=
                  issued.reduce((sum, m) => sum + m.quantity * m.unitAmount, 0),
                "Books charges cannot be less than inventory already issued against this voucher.",
              );
            await assertConfigured(
              "paymentMethods",
              data.paymentMethod,
              doc.paymentMethod,
              session,
            );
            if (data.statusLabel)
              await assertConfigured(
                "financialStatuses",
                data.statusLabel,
                displayStatus(doc),
                session,
              );
            doc.paymentMethod = data.paymentMethod;
            doc.fine = data.fine;
            doc.discount = data.discount;
            doc.notes = data.notes;
            doc.dueDate = new Date(data.dueDate.getTime() + 86400000 - 1);
            // Persist the edit in this transaction before replaying historical balances.
            doc.paidAmount = 0;
            doc.creditApplied = 0;
            await doc.save({ session });
            await rebuildLedger(doc.studentId, session);
            if (data.statusLabel) {
              const updated = await FeeVoucher.findById(doc._id)
                .session(session)
                .orFail();
              updated.statusLabel = labelForStatus(
                data.statusLabel,
                updated.status,
              );
              await updated.save({ session });
            }
            resultId = String(doc._id);
            break;
          }
          case "editSalary": {
            const doc = await SalaryRecord.findById(id).session(session);
            ensure(doc, "Salary not found.");
            doc.baseSalary = amount.parse(raw.baseSalary);
            doc.bonus = amount.parse(raw.bonus);
            doc.deductions = amount.parse(raw.deductions);
            await assertConfigured(
              "paymentMethods",
              String(raw.paymentMethod),
              doc.paymentMethod,
              session,
            );
            doc.paymentMethod = text.parse(raw.paymentMethod);
            doc.notes = note.parse(raw.notes);
            const selectedStatus = text.parse(raw.status);
            await assertConfigured(
              "financialStatuses",
              selectedStatus,
              displayStatus(doc),
              session,
            );
            const net = Number(
              (doc.baseSalary + doc.bonus - doc.deductions).toFixed(2),
            );
            doc.paidAmount = amount.parse(
              raw.paidAmount ??
                (selectedStatus === "Paid" ? net : salaryPaid(doc)),
            );
            doc.status =
              doc.paidAmount === 0
                ? "Unpaid"
                : doc.paidAmount === net
                  ? "Paid"
                  : "Partial";
            doc.statusLabel = labelForStatus(selectedStatus, doc.status);
            doc.paymentDate =
              doc.paidAmount > 0 ? date.parse(raw.paymentDate) : null;
            ensure(
              !doc.paymentDate || doc.paymentDate <= new Date(),
              "Payment date cannot be in the future.",
            );
            await doc.save({ session });
            break;
          }
          case "student": {
            const data = studentSchema.parse(raw);
            const classroom = await Class.findOne({
              _id: data.classId,
            }).session(session);
            ensure(classroom, "Class not found.");
            const existingStudent = id
              ? await Student.findById(id).session(session)
              : null;
            ensure(
              classroom.isActive ||
                String(existingStudent?.classId) === data.classId,
              "Choose an active class.",
            );
            ensure(
              !data.section ||
                ((classroom.sections ?? []).includes(data.section) &&
                  !(classroom.inactiveSections ?? []).includes(data.section)) ||
                (String(existingStudent?.classId) === data.classId &&
                  existingStudent?.section === data.section),
              "Choose a section in this class.",
            );
            classroom.markModified("updatedAt");
            await classroom.save({ session });
            const student = id
              ? await Student.findById(id).session(session)
              : new Student({ openingDues: data.previousDues });
            ensure(student, "Student not found.");
            if (
              id &&
              (await FeeVoucher.exists({ studentId: id }).session(session))
            ) {
              ensure(
                data.previousDues === student.previousDues,
                "Dues are managed by the fee ledger once a voucher exists. Record a payment instead.",
              );
            } else student.openingDues = data.previousDues;
            await assertConfigured(
              "studentStatuses",
              data.status,
              id ? student.status : "",
              session,
            );
            student.set(data);
            await student.save({ session });
            resultId = String(student._id);
            break;
          }
          case "staff": {
            const data = staffSchema.parse(raw);
            const staff = id
              ? await Staff.findById(id).session(session)
              : new Staff();
            ensure(staff, "Staff member not found.");
            await assertConfigured(
              "staffStatuses",
              data.status,
              id ? staff.status : "",
              session,
            );
            staff.set(data);
            await staff.save({ session });
            resultId = String(staff._id);
            break;
          }
          case "class": {
            const data = z
              .object({
                name: text,
                sections: z
                  .string()
                  .default("")
                  .transform((v) => [
                    ...new Set(
                      v
                        .split(",")
                        .map((s) => s.trim())
                        .filter(Boolean),
                    ),
                  ])
                  .pipe(z.array(text).max(100)),
                defaultMonthlyFee: amount,
                sortOrder: z.coerce.number().int().min(0).max(1000),
                isActive: z
                  .enum(["true", "false"])
                  .transform((v) => v === "true"),
              })
              .parse(raw);
            const doc = id
              ? await Class.findById(id).session(session)
              : new Class();
            ensure(doc, "Class not found.");
            if (!("sections" in raw)) data.sections = doc.sections;
            doc.set(data);
            await doc.save({ session });
            break;
          }
          case "feeCategory": {
            const data = z
              .object({
                name: text,
                defaultAmount: amount,
                description: note,
                isActive: z
                  .enum(["true", "false"])
                  .transform((v) => v === "true"),
              })
              .parse(raw);
            const doc = id
              ? await FeeCategory.findById(id).session(session)
              : new FeeCategory();
            ensure(doc, "Category not found.");
            doc.set(data);
            await doc.save({ session });
            break;
          }
          case "expenseCategory": {
            const data = z
              .object({
                name: text,
                description: note,
                isActive: z
                  .enum(["true", "false"])
                  .transform((v) => v === "true"),
              })
              .parse(raw);
            const doc = id
              ? await ExpenseCategory.findById(id).session(session)
              : new ExpenseCategory();
            ensure(doc, "Category not found.");
            doc.set(data);
            await doc.save({ session });
            break;
          }
          case "settings": {
            const data = z
              .object({
                name: text,
                address: note,
                bankName: note,
                bankAccount: note,
                challanNote: note,
                contactNumber: z.string().trim().max(40),
                monthlyFeeCategoryId: z.union([objectId, z.literal("")]),
                booksFeeCategoryId: z.union([objectId, z.literal("")]),
              })
              .parse(raw);
            for (const category of [
              data.monthlyFeeCategoryId,
              data.booksFeeCategoryId,
            ].filter(Boolean)) {
              const linkedCategory = await FeeCategory.findOne({
                _id: category,
                isActive: true,
              }).session(session);
              ensure(linkedCategory, "Select active fee categories.");
              linkedCategory.markModified("updatedAt");
              await linkedCategory.save({ session });
            }
            const doc = await SchoolSettings.findOne().session(session).lean();
            const values = {
              ...data,
              monthlyFeeCategoryId: data.monthlyFeeCategoryId || null,
              booksFeeCategoryId: data.booksFeeCategoryId || null,
            };
            if (doc)
              await SchoolSettings.updateOne(
                { _id: doc._id },
                { $set: values, $inc: { __v: 1 } },
                { session, runValidators: true },
              );
            else await new SchoolSettings(values).save({ session });
            break;
          }
          case "expense": {
            const data = z
              .object({
                status: text.default("Paid"),
                paymentMethod: text.default("Cash"),
                categoryId: objectId,
                amount: positiveAmount,
                date,
                description: note,
              })
              .parse(raw);
            ensure(
              data.date <= new Date(),
              "Expense date cannot be in the future.",
            );
            const category = await ExpenseCategory.findOne({
              _id: data.categoryId,
            }).session(session);
            ensure(category, "Expense category not found.");
            const existingExpense = id
              ? await Expense.findById(id).session(session)
              : null;
            ensure(
              category.isActive ||
                String(existingExpense?.categoryId) === data.categoryId,
              "Select an active expense category.",
            );
            category.markModified("updatedAt");
            await category.save({ session });
            if (id)
              ensure(
                !(await BookMovement.exists({ expenseId: id }).session(
                  session,
                )) || existingExpense?.amount === data.amount,
                "The amount is linked to a stock purchase. Other expense details can be edited.",
              );
            const doc = id
              ? await Expense.findById(id).session(session)
              : new Expense({ createdBy: admin._id });
            ensure(doc, "Expense not found.");
            await assertConfigured(
              "paymentMethods",
              data.paymentMethod,
              id ? doc.paymentMethod : "",
              session,
            );
            await assertConfigured(
              "expenseStatuses",
              data.status,
              id ? doc.status : "",
              session,
            );
            doc.set({ ...data, categoryName: category.name });
            await doc.save({ session });
            break;
          }
          case "book": {
            const data = z
              .object({
                sku: text.max(80),
                name: text,
                description: note,
                unitCost: amount,
                sellingPrice: amount,
                reorderLevel: z.coerce.number().int().min(0).max(1_000_000),
                isActive: z
                  .enum(["true", "false"])
                  .transform((v) => v === "true"),
              })
              .parse(raw);
            const doc = id
              ? await BookInventory.findById(id).session(session)
              : new BookInventory();
            ensure(doc, "Book not found.");
            doc.set(data);
            await doc.save({ session });
            break;
          }
          case "paySalary": {
            const doc = await SalaryRecord.findById(
              objectId.parse(raw.id),
            ).session(session);
            ensure(doc, "Salary not found.");
            ensure(doc.status !== "Paid", "Salary already paid.");
            const paid = date.parse(raw.paymentDate);
            ensure(paid <= new Date(), "Payment date cannot be in the future.");
            await assertConfigured(
              "paymentMethods",
              String(raw.paymentMethod ?? "Cash"),
              "",
              session,
            );
            doc.paymentMethod = text.parse(raw.paymentMethod ?? "Cash");
            doc.paidAmount = doc.netSalary;
            doc.statusLabel = "";
            doc.status = "Paid";
            doc.paymentDate = paid;
            await doc.save({ session });
            break;
          }
          default:
            throw new BusinessError("Unknown operation.");
        }
      });
    for (const path of [
      "/",
      "/students",
      "/fees",
      "/inventory",
      "/staff",
      "/salaries",
      "/expenses",
      "/settings",
    ])
      revalidatePath(path);
    revalidatePath("/", "layout");
    return {
      ok: true,
      message:
        operation === "delete"
          ? "Record and linked records permanently deleted. All lists and balances refreshed."
          : "Saved successfully.",
      id: resultId,
    };
  } catch (error) {
    if (error instanceof z.ZodError)
      return {
        ok: false,
        message: error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; "),
      };
    if (
      error instanceof BusinessError ||
      error instanceof ConfiguredOptionError ||
      error instanceof FinancialStatusError
    )
      return { ok: false, message: error.message };
    if ((error as { code?: number })?.code === 11000)
      return {
        ok: false,
        message:
          "This record already exists. Check the roll number, SKU, name, or billing month.",
      };
    if ((error as { name?: string })?.name === "ValidationError")
      return {
        ok: false,
        message:
          "Check the amounts and required fields. Discounts/deductions cannot exceed charges/salary; amounts allow two decimal places.",
      };
    return { ok: false, message: databaseErrorHint(error) };
  }
}
