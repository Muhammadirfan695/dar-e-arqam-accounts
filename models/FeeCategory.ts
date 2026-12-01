import { Schema, type InferSchemaType } from "mongoose";
import {
  money,
  notes,
  registeredModel,
  requiredText,
  schemaOptions,
} from "./shared";

const schema = new Schema(
  {
    name: requiredText,
    defaultAmount: money,
    description: notes,
    isActive: { type: Boolean, default: true, required: true },
  },
  schemaOptions,
);
schema.index(
  { name: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);
schema.index({ isActive: 1, name: 1 });
export type FeeCategoryData = InferSchemaType<typeof schema>;
export const FeeCategory = registeredModel("FeeCategory", schema);
