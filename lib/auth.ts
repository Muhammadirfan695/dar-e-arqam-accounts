import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connectDB } from "./db";
import { Admin } from "@/models";
import { signSession, verifySession } from "./session";

export const COOKIE = "school-session";
export async function currentAdmin() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  let session;
  try {
    session = await verifySession(token);
  } catch {
    return null;
  }
  await connectDB();
  return Admin.findOne({
    _id: session.id,
    sessionVersion: session.version,
    isActive: true,
    role: "Admin",
  });
}
export async function requireAdmin() {
  const admin = await currentAdmin();
  if (!admin) redirect("/login");
  return admin;
}
export async function setSession(id: string, version: number) {
  (await cookies()).set(COOKIE, await signSession(id, version), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 8 * 60 * 60,
  });
}
