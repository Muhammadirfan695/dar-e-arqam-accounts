import { defaults } from "../lib/option-values";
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
    bankName: notes,
    bankAccount: notes,
    challanNote: {
      type: String,
      default: "Note: The Challan must be paid within due date.",
      maxlength: 2000,
    },
    dropdownDefaultsVersion: { type: Number, default: 0 },
    financialStatuses: {
      type: [
        { name: requiredText, isActive: { type: Boolean, default: true } },
      ],
      default: () => defaults.financialStatuses.map((name) => ({ name })),
    },
    expenseStatuses: {
      type: [
        { name: requiredText, isActive: { type: Boolean, default: true } },
      ],
      default: () => defaults.expenseStatuses.map((name) => ({ name })),
    },
    studentStatuses: {
      type: [
        { name: requiredText, isActive: { type: Boolean, default: true } },
      ],
      default: () => defaults.studentStatuses.map((name) => ({ name })),
    },
    staffStatuses: {
      type: [
        { name: requiredText, isActive: { type: Boolean, default: true } },
      ],
      default: () => defaults.staffStatuses.map((name) => ({ name })),
    },
    paymentMethods: {
      type: [
        { name: requiredText, isActive: { type: Boolean, default: true } },
      ],
      default: () =>
        defaults.paymentMethods.map((name) => ({
          name,
        })),
    },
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
