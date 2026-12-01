import { Schema } from "mongoose";
import { registeredModel } from "./shared";
const schema = new Schema({
  _id: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
});
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const LoginAttempt = registeredModel("LoginAttempt", schema);
