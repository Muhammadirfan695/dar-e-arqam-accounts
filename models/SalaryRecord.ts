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

const schema = new Schema(
  {
    staffId: ref("Staff"),
    staffSnapshot: { name: requiredText, designation: requiredText },
    billingMonth: month,
    billingYear: year,
    baseSalary: money,
    bonus: money,
    deductions: money,
    netSalary: money,
    status: {
      type: String,
      enum: ["Paid", "Unpaid"],
      default: "Unpaid",
      required: true,
    },
    paymentDate: { type: Date, default: null },
    notes,
    createdBy: ref("Admin"),
  },
  schemaOptions,
);
schema.pre("validate", function () {
  this.netSalary = roundMoney(this.baseSalary + this.bonus - this.deductions);
  if (this.netSalary < 0)
    this.invalidate(
      "deductions",
      "Deductions cannot exceed base salary plus bonus.",
    );
  if (this.status === "Paid" && !this.paymentDate)
    this.invalidate("paymentDate", "Paid salary requires a payment date.");
  if (this.status === "Unpaid" && this.paymentDate)
    this.invalidate("paymentDate", "Unpaid salary cannot have a payment date.");
});
schema.index({ staffId: 1, billingYear: 1, billingMonth: 1 }, { unique: true });
schema.index({ billingYear: 1, billingMonth: 1, status: 1, _id: -1 });
schema.index({ status: 1, paymentDate: -1, _id: -1 });
schema.index({ createdAt: -1, _id: -1 });
export type SalaryRecordData = InferSchemaType<typeof schema>;
export const SalaryRecord = registeredModel("SalaryRecord", schema);
