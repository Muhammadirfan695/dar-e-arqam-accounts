"use server";
import { revalidatePath } from "next/cache";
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
    if (operation === "voucher")
      resultId = await issueVoucher(
        { ...raw, items: JSON.parse(String(raw.items)) },
        String(admin._id),
      );
    else if (operation === "payment")
      resultId = await receivePayment(raw, String(admin._id));
    else if (operation === "salary")
      resultId = await generateSalary(raw, String(admin._id));
    else if (operation === "movement")
      resultId = await moveBooks(raw, String(admin._id));
    else
      await transaction(async (session) => {
        switch (operation) {
          case "student": {
            const data = studentSchema.parse(raw);
            const classroom = await Class.findOne({
              _id: data.classId,
              isActive: true,
            }).session(session);
            ensure(classroom, "Choose an active class.");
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
            staff.set(data);
            await staff.save({ session });
            resultId = String(staff._id);
            break;
          }
          case "class": {
            const data = z
              .object({
                name: text,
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
                contactNumber: z.string().trim().max(40),
                monthlyFeeCategoryId: z.union([objectId, z.literal("")]),
                booksFeeCategoryId: z.union([objectId, z.literal("")]),
              })
              .parse(raw);
            for (const category of [
              data.monthlyFeeCategoryId,
              data.booksFeeCategoryId,
            ].filter(Boolean))
              ensure(
                await FeeCategory.exists({
                  _id: category,
                  isActive: true,
                }).session(session),
                "Select active fee categories.",
              );
            const doc = await SchoolSettings.findOne({ singletonKey: "school" })
              .session(session)
              .orFail();
            doc.set({
              ...data,
              monthlyFeeCategoryId: data.monthlyFeeCategoryId || null,
              booksFeeCategoryId: data.booksFeeCategoryId || null,
            });
            await doc.save({ session });
            break;
          }
          case "expense": {
            const data = z
              .object({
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
              isActive: true,
            }).session(session);
            ensure(category, "Select an active expense category.");
            if (id)
              ensure(
                !(await BookMovement.exists({ expenseId: id }).session(
                  session,
                )),
                "Inventory purchase expenses are locked to their stock movement.",
              );
            const doc = id
              ? await Expense.findById(id).session(session)
              : new Expense({ createdBy: admin._id });
            ensure(doc, "Expense not found.");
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
            ensure(doc.status === "Unpaid", "Salary already paid.");
            const paid = date.parse(raw.paymentDate);
            ensure(paid <= new Date(), "Payment date cannot be in the future.");
            doc.status = "Paid";
            doc.paymentDate = paid;
            await doc.save({ session });
            break;
          }
          case "delete": {
            ensure(id, "Missing record ID.");
            switch (
              z
                .enum([
                  "student",
                  "staff",
                  "class",
                  "feeCategory",
                  "expenseCategory",
                  "book",
                  "expense",
                ])
                .parse(raw.entity)
            ) {
              case "student":
                ensure(
                  !(await FeeVoucher.exists({ studentId: id }).session(
                    session,
                  )) &&
                    !(await BookMovement.exists({ studentId: id }).session(
                      session,
                    )),
                  "Student has history. Set status to Left instead.",
                );
                await Student.deleteOne({ _id: id }, { session });
                break;
              case "staff":
                ensure(
                  !(await SalaryRecord.exists({ staffId: id }).session(
                    session,
                  )),
                  "Staff member has salary history. Deactivate instead.",
                );
                await Staff.deleteOne({ _id: id }, { session });
                break;
              case "class":
                ensure(
                  !(await Student.exists({ classId: id }).session(session)) &&
                    !(await BookInventory.exists({ classId: id }).session(
                      session,
                    )),
                  "Class is in use. Deactivate instead.",
                );
                await Class.deleteOne({ _id: id }, { session });
                break;
              case "feeCategory":
                ensure(
                  !(await FeeVoucher.exists({ "items.categoryId": id }).session(
                    session,
                  )) &&
                    !(await SchoolSettings.exists({
                      $or: [
                        { monthlyFeeCategoryId: id },
                        { booksFeeCategoryId: id },
                      ],
                    }).session(session)),
                  "Fee category is in use. Deactivate instead.",
                );
                await FeeCategory.deleteOne({ _id: id }, { session });
                break;
              case "expenseCategory":
                ensure(
                  !(await Expense.exists({ categoryId: id }).session(session)),
                  "Expense category is in use. Deactivate instead.",
                );
                await ExpenseCategory.deleteOne({ _id: id }, { session });
                break;
              case "book":
                ensure(
                  !(await BookMovement.exists({ bookId: id }).session(session)),
                  "Book has movement history. Deactivate instead.",
                );
                await BookInventory.deleteOne(
                  { _id: id, stockOnHand: 0 },
                  { session },
                );
                break;
              case "expense":
                ensure(
                  !(await BookMovement.exists({ expenseId: id }).session(
                    session,
                  )),
                  "Inventory purchase expenses cannot be deleted independently.",
                );
                await Expense.deleteOne({ _id: id }, { session });
                break;
            }
            break;
          }
          default:
            throw new BusinessError("Unknown operation.");
        }
      });
    revalidatePath("/", "layout");
    return {
      ok: true,
      message:
        operation === "delete" ? "Record deleted." : "Saved successfully.",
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
    if (error instanceof BusinessError)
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
