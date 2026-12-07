import { Schema, type InferSchemaType } from "mongoose";
import {
  money,
  phone,
  registeredModel,
  requiredText,
  schemaOptions,
} from "./shared";

const schema = new Schema(
  {
    name: requiredText,
    designation: requiredText,
    whatsappNumber: phone,
    baseSalary: money,
    joiningDate: { type: Date, required: true, default: Date.now },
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
schema.index({ status: 1, name: 1, _id: 1 });
schema.index({ whatsappNumber: 1 });
export type StaffData = InferSchemaType<typeof schema>;
export const Staff = registeredModel("Staff", schema);
