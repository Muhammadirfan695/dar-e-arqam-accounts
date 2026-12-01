import { Schema, type InferSchemaType } from "mongoose";
import { registeredModel, requiredText, schemaOptions } from "./shared";

const schema = new Schema(
  {
    name: requiredText,
    email: {
      type: String,
      trim: true,
      lowercase: true,
      required: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
      match: /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/,
    },
    role: { type: String, enum: ["Admin"], default: "Admin", required: true },
    isActive: { type: Boolean, default: true, required: true },
    sessionVersion: {
      type: Number,
      default: 0,
      min: 0,
      validate: Number.isSafeInteger,
    },
    lastLoginAt: Date,
  },
  schemaOptions,
);
schema.index({ email: 1 }, { unique: true });
schema.set("toJSON", {
  transform: (_document, result) => {
    const { passwordHash: _passwordHash, ...safe } = result;
    return safe;
  },
});
export type AdminData = InferSchemaType<typeof schema>;
export const Admin = registeredModel("Admin", schema);
