import { Schema, type InferSchemaType } from "mongoose";
import {
  money,
  notes,
  quantity,
  registeredModel,
  requiredText,
  schemaOptions,
} from "./shared";

const schema = new Schema(
  {
    sku: { ...requiredText, uppercase: true, maxlength: 80 },
    name: requiredText,
    description: notes,
    classId: { type: Schema.Types.ObjectId, ref: "Class", default: null },
    unitCost: money,
    sellingPrice: money,
    stockOnHand: quantity,
    reorderLevel: quantity,
    isActive: { type: Boolean, default: true, required: true },
  },
  schemaOptions,
);
schema.index({ sku: 1 }, { unique: true });
schema.index({ isActive: 1, name: 1 });
schema.index({ classId: 1, name: 1 });
export type BookInventoryData = InferSchemaType<typeof schema>;
export const BookInventory = registeredModel("BookInventory", schema);
