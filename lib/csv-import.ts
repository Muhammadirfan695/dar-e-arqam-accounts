import { z } from "zod";
import {
  Student,
  Staff,
  Class,
  FeeVoucher,
  Expense,
  ExpenseCategory,
  BookInventory,
  BookMovement,
} from "@/models";
import { transaction, ensure } from "@/lib/accounting";
import {
  studentSchema,
  staffSchema,
  objectId,
  text,
  note,
  amount,
  positiveAmount,
  date,
} from "@/lib/validation";
import { assertConfigured, configuredOptions } from "@/lib/options";

export async function importRows(
  kind: "students" | "staff" | "expenses" | "inventory",
  rows: Record<string, string>[],
  adminId: string,
) {
  const statuses = await configuredOptions(
    kind === "staff" ? "staffStatuses" : "studentStatuses",
  );
  const methods = await configuredOptions("paymentMethods");
  const errors: string[] = [];
  let imported = 0;
  const seen = new Set<string>();
  for (const [i, row] of rows.entries()) {
    try {
      const key =
        kind === "students"
          ? row.rollNo.trim().toUpperCase()
          : kind === "inventory"
            ? row.sku.trim().toUpperCase()
            : row.id?.trim();
      if (key) {
        ensure(!seen.has(key), "Duplicate identifier in this file.");
        seen.add(key);
      }
      await transaction(async (session) => {
        if (kind === "students") {
          const className = text.parse(row.className);
          let classroom = await Class.findOne({ name: className })
            .collation({ locale: "en", strength: 2 })
            .session(session);
          const existing = await Student.findOne({
            rollNo: row.rollNo.trim().toUpperCase(),
          }).session(session);
          const data = studentSchema.parse({
            ...row,
            classId: String(classroom?._id ?? "000000000000000000000001"),
          });
          ensure(
            statuses.some((s) => s.value === data.status) ||
              existing?.status === data.status,
            "Unknown or disabled student status.",
          );
          if (
            existing &&
            (await FeeVoucher.exists({ studentId: existing._id }).session(
              session,
            ))
          )
            ensure(
              data.previousDues === existing.previousDues,
              "Outstanding dues are ledger managed; keep the exported balance unchanged.",
            );
          if (!classroom) {
            classroom = new Class({ name: className });
          }
          ensure(
            classroom.isActive ||
              String(existing?.classId) === String(classroom._id),
            "Class is inactive.",
          );
          ensure(
            !(classroom.inactiveSections ?? []).includes(data.section) ||
              (String(existing?.classId) === String(classroom._id) &&
                existing?.section === data.section),
            "Section is inactive.",
          );
          if (data.section && !classroom.sections.includes(data.section))
            classroom.sections.push(data.section);
          await classroom.save({ session });
          data.classId = String(classroom._id);
          const doc =
            existing ?? new Student({ openingDues: data.previousDues });
          if (
            existing &&
            !(await FeeVoucher.exists({ studentId: existing._id }).session(
              session,
            ))
          )
            doc.openingDues = data.previousDues;
          doc.set(data);
          await doc.save({ session });
        } else if (kind === "staff") {
          const data = staffSchema.parse(row);
          const doc = row.id
            ? await Staff.findById(objectId.parse(row.id)).session(session)
            : new Staff();
          ensure(doc, "Staff ID not found.");
          ensure(
            statuses.some((s) => s.value === data.status) ||
              (!!row.id && doc.status === data.status),
            "Unknown or disabled staff status.",
          );
          doc.set(data);
          await doc.save({ session });
        } else if (kind === "expenses") {
          const data = z
            .object({
              status: text.default("Paid"),
              categoryName: text,
              amount: positiveAmount,
              date,
              description: note,
              paymentMethod: text,
            })
            .parse(row);
          ensure(data.date <= new Date(), "Expense date is in the future.");
          const doc = row.id
            ? await Expense.findById(objectId.parse(row.id)).session(session)
            : new Expense({ createdBy: adminId });
          ensure(doc, "Expense ID not found.");
          ensure(
            methods.some((m) => m.value === data.paymentMethod) ||
              (!!row.id && doc.paymentMethod === data.paymentMethod),
            "Unknown or disabled payment method.",
          );
          let category = await ExpenseCategory.findOne({
            name: data.categoryName,
          })
            .collation({ locale: "en", strength: 2 })
            .session(session);
          if (!category)
            category = new ExpenseCategory({ name: data.categoryName });
          ensure(
            category.isActive ||
              String(doc.categoryId) === String(category._id),
            "Expense category is inactive.",
          );
          await category.save({ session });
          ensure(
            !(await BookMovement.exists({ expenseId: doc._id }).session(
              session,
            )) || doc.amount === data.amount,
            "The amount is linked to a stock purchase; keep its exported amount unchanged.",
          );
          await assertConfigured(
            "expenseStatuses",
            data.status,
            row.id ? doc.status : "",
            session,
          );
          doc.set({ ...data, categoryId: category._id });
          await doc.save({ session });
        } else {
          const data = z
            .object({
              sku: text.max(80).transform((s) => s.toUpperCase()),
              name: text,
              description: note,
              unitCost: amount,
              sellingPrice: amount,
              reorderLevel: z.coerce.number().int().min(0).max(1000000),
              isActive: z
                .enum(["true", "false"])
                .transform((v) => v === "true"),
            })
            .parse(row);
          const doc =
            (await BookInventory.findOne({ sku: data.sku }).session(session)) ??
            new BookInventory();
          doc.set(data);
          await doc.save({ session });
        }
      });
      imported++;
    } catch (e) {
      errors.push(
        `Row ${i + 2}: ${e instanceof z.ZodError ? e.issues.map((i) => i.path.join(".") + ": " + i.message).join("; ") : (e as { code?: number }).code === 11000 ? "Duplicate record." : (e as Error).message}`,
      );
    }
  }
  return { imported, errors };
}
