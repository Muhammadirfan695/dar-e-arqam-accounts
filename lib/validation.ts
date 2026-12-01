import { z } from "zod";
import { isWhatsAppNumber, normalizeWhatsAppNumber } from "./phone";
export const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid record ID");
export const text = z.string().trim().min(1).max(200);
export const note = z.string().trim().max(2000).default("");
export const amount = z.coerce
  .number()
  .finite()
  .min(0)
  .max(1_000_000_000)
  .refine((v) => Number(v.toFixed(2)) === v, "Use at most two decimal places");
export const positiveAmount = amount.refine(
  (v) => v > 0,
  "Amount must be positive",
);
export const phoneNumber = z
  .string()
  .transform(normalizeWhatsAppNumber)
  .refine(isWhatsAppNumber, "Use a valid mobile number, e.g. 03001234567");
export const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (v) =>
      !Number.isNaN(Date.parse(v)) &&
      new Date(v).toISOString().slice(0, 10) === v,
    "Invalid date",
  )
  .transform((v) => new Date(`${v}T00:00:00+05:00`));
export const period = {
  billingMonth: z.coerce.number().int().min(1).max(12),
  billingYear: z.coerce.number().int().min(2000).max(2200),
};
export const password = z
  .string()
  .min(12)
  .refine(
    (v) => Buffer.byteLength(v, "utf8") <= 72,
    "Use at most 72 UTF-8 bytes",
  );
export const studentSchema = z.object({
  rollNo: text.max(50).transform((v) => v.toUpperCase()),
  name: text,
  fatherName: text,
  classId: objectId,
  whatsappNumber: phoneNumber,
  admissionDate: date,
  previousDues: amount,
  status: z.enum(["Active", "Left"]),
});
export const staffSchema = z.object({
  name: text,
  designation: text,
  whatsappNumber: phoneNumber,
  baseSalary: amount,
  joiningDate: date,
  status: z.enum(["Active", "Inactive"]),
});
export const voucherSchema = z.object({
  studentId: objectId,
  ...period,
  dueDate: date,
  discount: amount,
  items: z
    .array(z.object({ categoryId: objectId, amount }))
    .min(1)
    .max(100),
  notes: note,
});
export const paymentSchema = z.object({
  voucherId: objectId,
  amount: positiveAmount,
  idempotencyKey: z.uuid(),
  method: z.enum(["Cash", "Bank", "Other"]),
  notes: note,
});
export const salarySchema = z.object({
  staffId: objectId,
  ...period,
  bonus: amount,
  deductions: amount,
  status: z.enum(["Paid", "Unpaid"]),
  paymentDate: z.string(),
  notes: note,
});
export type ActionResult = { ok: boolean; message: string; id?: string };
