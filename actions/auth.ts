"use server";
import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Admin, LoginAttempt } from "@/models";
import { connectDB } from "@/lib/db";
import { COOKIE, requireAdmin, setSession } from "@/lib/auth";
import { password, type ActionResult } from "@/lib/validation";

export async function signIn(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  const parsed = z
    .object({
      email: z
        .email()
        .max(254)
        .transform((v) => v.toLowerCase()),
      password: z
        .string()
        .min(1)
        .max(72)
        .refine((value) => Buffer.byteLength(value, "utf8") <= 72),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return { ok: false, message: "Enter a valid email and password." };
  await connectDB();
  const now = new Date();
  const key = createHash("sha256").update(parsed.data.email).digest("hex");
  // Atomic fixed-window account throttle shared by every server instance.
  await LoginAttempt.updateOne(
    { _id: key, expiresAt: { $lte: now } },
    { $set: { attempts: 0, expiresAt: new Date(Date.now() + 15 * 60_000) } },
  );
  const attempt = await LoginAttempt.findOneAndUpdate(
    { _id: key },
    {
      $inc: { attempts: 1 },
      $setOnInsert: { expiresAt: new Date(Date.now() + 15 * 60_000) },
    },
    { upsert: true, returnDocument: "after" },
  );
  if (attempt.attempts > 10)
    return {
      ok: false,
      message: "Too many sign-in attempts. Try again in 15 minutes.",
    };
  const admin = await Admin.findOne({
    email: parsed.data.email,
    isActive: true,
  }).select("+passwordHash");
  const valid = await bcrypt.compare(
    parsed.data.password,
    admin?.passwordHash ??
      "$2b$12$C6UzMDM.H6dfI/f/IKcEe.6pufK.7Z2z.TKZHr3AJ8mALZ7Y1R7he",
  );
  if (!admin || !valid)
    return { ok: false, message: "Email or password is incorrect." };
  admin.lastLoginAt = now;
  await admin.save();
  await setSession(String(admin._id), admin.sessionVersion ?? 0);
  await LoginAttempt.deleteOne({ _id: key });
  redirect("/");
}
export async function signOut() {
  await requireAdmin();
  (await cookies()).delete(COOKIE);
  redirect("/login");
}
export async function changePassword(
  _state: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  const current = await requireAdmin();
  const parsed = z
    .object({
      currentPassword: z.string().min(1).max(72),
      newPassword: password,
      confirmPassword: z.string(),
    })
    .refine(
      (v) => v.newPassword === v.confirmPassword,
      "New passwords do not match",
    )
    .safeParse(Object.fromEntries(form));
  if (!parsed.success)
    return { ok: false, message: parsed.error.issues[0].message };
  const admin = await Admin.findById(current._id)
    .select("+passwordHash")
    .orFail();
  if (!(await bcrypt.compare(parsed.data.currentPassword, admin.passwordHash)))
    return { ok: false, message: "Current password is incorrect." };
  admin.passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  admin.sessionVersion = (admin.sessionVersion ?? 0) + 1;
  await admin.save();
  await setSession(String(admin._id), admin.sessionVersion);
  return {
    ok: true,
    message: "Password changed. Other sessions have been signed out.",
  };
}
