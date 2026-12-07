import { Schema, type InferSchemaType } from "mongoose";
import {
  money,
  notes,
  ref,
  registeredModel,
  requiredText,
  schemaOptions,
} from "./shared";

// Separate dated receipts let reports count cash received, not voucher creation dates.
const schema = new Schema(
  {
    receiptNo: { ...requiredText, uppercase: true },
    idempotencyKey: { ...requiredText, immutable: true },
    studentId: ref("Student"),
    voucherId: ref("FeeVoucher"),
    amount: { ...money, min: 0.01 },
    paymentDate: { type: Date, required: true, default: Date.now },
    method: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "Cash",
      required: true,
    },
    notes,
    receivedBy: ref("Admin"),
  },
  schemaOptions,
);
schema.index({ receiptNo: 1 }, { unique: true });
schema.index({ idempotencyKey: 1 }, { unique: true });
schema.index({ paymentDate: -1, _id: -1 });
schema.index({ studentId: 1, paymentDate: -1, _id: -1 });
schema.index({ voucherId: 1, paymentDate: -1 });
export type FeePaymentData = InferSchemaType<typeof schema>;
export const FeePayment = registeredModel("FeePayment", schema);
