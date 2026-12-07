import { Schema, type InferSchemaType } from "mongoose";
import {
  money,
  month,
  notes,
  ref,
  registeredModel,
  requiredText,
  roundMoney,
  schemaOptions,
  year,
} from "./shared";

const item = new Schema(
  {
    categoryId: ref("FeeCategory"),
    // Preserve the issued wording after a category is renamed/deactivated.
    categoryName: requiredText,
    amount: money,
  },
  { _id: false, strict: "throw" },
);
const schema = new Schema(
  {
    voucherNo: { ...requiredText, uppercase: true, maxlength: 80 },
    studentId: ref("Student"),
    studentSnapshot: {
      name: requiredText,
      fatherName: requiredText,
      rollNo: requiredText,
      className: requiredText,
      section: { type: String, default: "" },
    },
    billingMonth: month,
    billingYear: year,
    issuedAt: { type: Date, required: true, default: Date.now },
    dueDate: { type: Date, required: true },
    items: {
      type: [item],
      required: true,
      validate: {
        validator: (items: { categoryId: unknown }[]) =>
          items.length > 0 &&
          items.length <= 100 &&
          new Set(items.map((i) => String(i.categoryId))).size === items.length,
        message: "Select between 1 and 100 distinct fee categories.",
      },
    },
    currentTotal: money,
    previousDues: money,
    receiptBaseline: money,
    creditApplied: money,
    discount: money,
    fine: money,
    netPayable: money,
    paidAmount: money,
    remainingBalance: money,
    status: {
      type: String,
      enum: ["Unpaid", "Partial", "Paid"],
      default: "Unpaid",
      required: true,
    },
    statusLabel: { type: String, trim: true, default: "", maxlength: 200 },
    paymentMethod: {
      type: String,
      trim: true,
      default: "Cash",
      maxlength: 200,
    },
    notes,
    createdBy: ref("Admin"),
  },
  schemaOptions,
);
schema.pre("validate", function () {
  this.currentTotal = roundMoney(
    this.items.reduce((sum, entry) => sum + entry.amount, 0),
  );
  // Discounts apply to newly assessed charges, never silently write off old debt.
  if (this.discount > this.currentTotal)
    this.invalidate("discount", "Discount cannot exceed current charges.");
  this.netPayable = roundMoney(
    this.currentTotal +
      (this.fine ?? 0) +
      this.previousDues -
      this.discount -
      this.creditApplied,
  );
  if (this.paidAmount > this.netPayable)
    this.invalidate("paidAmount", "Payment cannot exceed net payable.");
  this.remainingBalance = roundMoney(this.netPayable - this.paidAmount);
  this.status =
    this.remainingBalance === 0
      ? "Paid"
      : this.paidAmount > 0
        ? "Partial"
        : "Unpaid";
  if (this.dueDate && this.issuedAt && this.dueDate < this.issuedAt)
    this.invalidate("dueDate", "Due date cannot precede issue date.");
});
schema.index({ voucherNo: 1 }, { unique: true });
schema.index(
  { studentId: 1, billingYear: 1, billingMonth: 1 },
  { unique: true },
);
schema.index({
  billingYear: 1,
  billingMonth: 1,
  status: 1,
  createdAt: -1,
  _id: -1,
});
schema.index({ studentId: 1, issuedAt: -1, _id: -1 });
schema.index({ createdAt: -1, _id: -1 });
export type FeeVoucherData = InferSchemaType<typeof schema>;
export const FeeVoucher = registeredModel("FeeVoucher", schema);
