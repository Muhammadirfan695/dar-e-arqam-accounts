import { Schema, type InferSchemaType } from "mongoose";
import {
  money,
  notes,
  quantity,
  ref,
  registeredModel,
  requiredText,
  schemaOptions,
} from "./shared";

const schema = new Schema(
  {
    bookId: ref("BookInventory"),
    idempotencyKey: { ...requiredText, immutable: true },
    type: {
      type: String,
      enum: ["Purchase", "Issue", "Return", "AdjustmentIn", "AdjustmentOut"],
      required: true,
    },
    quantity: { ...quantity, min: 1 },
    unitAmount: money,
    studentId: { type: Schema.Types.ObjectId, ref: "Student", default: null },
    voucherId: {
      type: Schema.Types.ObjectId,
      ref: "FeeVoucher",
      default: null,
    },
    expenseId: { type: Schema.Types.ObjectId, ref: "Expense", default: null },
    occurredAt: { type: Date, required: true, default: Date.now },
    notes,
    recordedBy: ref("Admin"),
  },
  schemaOptions,
);
schema.pre("validate", function () {
  if (["Issue", "Return"].includes(this.type) && !this.studentId)
    this.invalidate(
      "studentId",
      "Student is required for a book issue or return.",
    );
});
schema.index({ idempotencyKey: 1 }, { unique: true });
schema.index({ bookId: 1, occurredAt: -1, _id: -1 });
schema.index({ studentId: 1, occurredAt: -1, _id: -1 });
export type BookMovementData = InferSchemaType<typeof schema>;
export const BookMovement = registeredModel("BookMovement", schema);
