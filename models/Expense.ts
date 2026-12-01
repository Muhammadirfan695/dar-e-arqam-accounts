import { Schema, type InferSchemaType } from "mongoose";
import {
  money,
  notes,
  ref,
  registeredModel,
  requiredText,
  schemaOptions,
} from "./shared";

const schema = new Schema(
  {
    categoryId: ref("ExpenseCategory"),
    categoryName: requiredText,
    amount: { ...money, min: 0.01 },
    date: { type: Date, required: true, default: Date.now },
    description: notes,
    createdBy: ref("Admin"),
  },
  schemaOptions,
);
schema.index({ date: -1, _id: -1 });
schema.index({ categoryId: 1, date: -1, _id: -1 });
export type ExpenseData = InferSchemaType<typeof schema>;
export const Expense = registeredModel("Expense", schema);
