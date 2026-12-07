import { Schema, type InferSchemaType } from "mongoose";
import {
  money,
  phone,
  ref,
  registeredModel,
  requiredText,
  schemaOptions,
} from "./shared";

const schema = new Schema(
  {
    rollNo: { ...requiredText, uppercase: true, maxlength: 50 },
    name: requiredText,
    fatherName: requiredText,
    classId: ref("Class"),
    section: { type: String, trim: true, default: "", maxlength: 200 },
    whatsappNumber: phone,
    admissionDate: { type: Date, required: true, default: Date.now },
    // Opening balance is immutable after ledger activation in the future actions layer.
    openingDues: money,
    // Cached current ledger balance; do not sum voucher carry-forward snapshots.
    previousDues: money,
    creditBalance: money,
    status: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "Active",
      required: true,
    },
  },
  schemaOptions,
);
schema.index({ rollNo: 1 }, { unique: true });
schema.index({ classId: 1, status: 1, createdAt: -1, _id: -1 });
schema.index({ status: 1, createdAt: -1, _id: -1 });
schema.index({ name: 1 });
schema.index({ whatsappNumber: 1 });
export type StudentData = InferSchemaType<typeof schema>;
export const Student = registeredModel("Student", schema);
