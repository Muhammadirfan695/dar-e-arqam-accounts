import {
  Schema,
  model,
  models,
  type InferSchemaType,
  type Model,
} from "mongoose";
import { isWhatsAppNumber, normalizeWhatsAppNumber } from "../lib/phone";

export const schemaOptions = {
  timestamps: true,
  optimisticConcurrency: true,
  strict: "throw" as const,
};
export const requiredText = {
  type: String,
  required: true,
  trim: true,
  maxlength: 200,
};
export const notes = { type: String, trim: true, maxlength: 2000, default: "" };
export const phone = {
  type: String,
  required: true,
  set: normalizeWhatsAppNumber,
  validate: {
    validator: isWhatsAppNumber,
    message:
      "Enter a valid international mobile number (for Pakistan: 923XXXXXXXXX).",
  },
};

// Rupees with at most two decimal places, bounded to safe arithmetic in paisa.
export function isMoney(value: number): boolean {
  return (
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 1_000_000_000 &&
    Number(value.toFixed(2)) === value
  );
}
export const money = {
  type: Number,
  required: true,
  default: 0,
  validate: {
    validator: isMoney,
    message:
      "Amount must be nonnegative, at most 1 billion, and have at most two decimal places.",
  },
};
export const quantity = {
  type: Number,
  required: true,
  min: 0,
  validate: {
    validator: Number.isSafeInteger,
    message: "Quantity must be a whole number.",
  },
  default: 0,
};
export const month = {
  type: Number,
  required: true,
  min: 1,
  max: 12,
  validate: Number.isInteger,
};
export const year = {
  type: Number,
  required: true,
  min: 2000,
  max: 2200,
  validate: Number.isInteger,
};
export const ref = (name: string) => ({
  type: Schema.Types.ObjectId,
  ref: name,
  required: true,
});
export const roundMoney = (value: number) => Math.round(value * 100) / 100;

export function registeredModel<S extends Schema>(
  name: string,
  schema: S,
): Model<InferSchemaType<S>> {
  return (
    (models[name] as Model<InferSchemaType<S>> | undefined) ??
    model<InferSchemaType<S>>(name, schema)
  );
}
