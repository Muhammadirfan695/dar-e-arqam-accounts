import { Schema, type InferSchemaType } from "mongoose";
import { money, registeredModel, requiredText, schemaOptions } from "./shared";

const schema = new Schema(
  {
    name: requiredText,
    sections: { type: [String], default: [] },
    inactiveSections: { type: [String], default: [] },
    defaultMonthlyFee: money,
    sortOrder: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: Number.isInteger,
    },
    isActive: { type: Boolean, default: true, required: true },
  },
  schemaOptions,
);
schema.index(
  { name: 1 },
  { unique: true, collation: { locale: "en", strength: 2 } },
);
schema.index({ isActive: 1, sortOrder: 1 });
export type ClassData = InferSchemaType<typeof schema>;
export const Class = registeredModel("Class", schema);
