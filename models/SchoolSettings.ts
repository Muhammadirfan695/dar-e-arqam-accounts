import { Schema, type InferSchemaType } from "mongoose";
import { notes, requiredText, registeredModel, schemaOptions } from "./shared";

const assetUrl = {
  type: String,
  trim: true,
  default: "",
  maxlength: 2048,
  validate: {
    validator: (value: string) =>
      !value ||
      /^https:\/\/[^\s]+$/.test(value) ||
      /^\/(?!\/)[^\s]*$/.test(value),
    message: "Use an HTTPS URL or an application-relative asset path.",
  },
};
const schema = new Schema(
  {
    singletonKey: {
      type: String,
      enum: ["school"],
      default: "school",
      required: true,
      immutable: true,
    },
    name: { ...requiredText, default: "Dar-e-Arqam School" },
    address: notes,
    contactNumber: { type: String, trim: true, default: "", maxlength: 40 },
    monthlyFeeCategoryId: {
      type: Schema.Types.ObjectId,
      ref: "FeeCategory",
      default: null,
    },
    booksFeeCategoryId: {
      type: Schema.Types.ObjectId,
      ref: "FeeCategory",
      default: null,
    },
    logoUrl: assetUrl,
    bannerUrl: assetUrl,
    currency: { type: String, enum: ["PKR"], default: "PKR", required: true },
    timezone: {
      type: String,
      default: "Asia/Karachi",
      required: true,
      validate: {
        validator: (value: string) => {
          try {
            new Intl.DateTimeFormat("en", { timeZone: value });
            return true;
          } catch {
            return false;
          }
        },
        message: "Invalid IANA time zone.",
      },
    },
  },
  schemaOptions,
);
schema.index({ singletonKey: 1 }, { unique: true });
export type SchoolSettingsData = InferSchemaType<typeof schema>;
export const SchoolSettings = registeredModel("SchoolSettings", schema);
