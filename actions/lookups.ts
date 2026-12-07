"use server";
import { requireAdmin } from "@/lib/auth";
import { Class, FeeVoucher, Staff, Student } from "@/models";
import { z } from "zod";
import { objectId } from "@/lib/validation";

export async function searchPeople(kind: "student" | "staff", search: string) {
  await requireAdmin();
  z.enum(["student", "staff"]).parse(kind);
  const query = z.string().trim().max(100).parse(search);
  const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  if (kind === "staff") {
    const docs = await Staff.find({ status: { $ne: "Inactive" }, name: regex })
      .sort({ name: 1 })
      .limit(20)
      .lean();
    return docs.map((d) => ({
      id: String(d._id),
      label: `${d.name} · ${d.designation}`,
      amount: d.baseSalary,
      dues: 0,
      credit: 0,
    }));
  }
  const docs = await Student.find({
    status: { $ne: "Left" },
    $or: [{ name: regex }, { rollNo: regex }, { whatsappNumber: regex }],
  })
    .sort({ name: 1 })
    .limit(20)
    .lean();
  const classes = await Class.find({
    _id: { $in: docs.map((d) => d.classId) },
  }).lean();
  return docs.map((d) => ({
    id: String(d._id),
    label: `${d.rollNo} · ${d.name} · ${classes.find((c) => String(c._id) === String(d.classId))?.name ?? ""}`,
    amount:
      classes.find((c) => String(c._id) === String(d.classId))
        ?.defaultMonthlyFee ?? 0,
    dues: d.previousDues,
    credit: d.creditBalance ?? 0,
  }));
}
export async function studentVouchers(studentId: string) {
  await requireAdmin();
  objectId.parse(studentId);
  const docs = await FeeVoucher.find({ studentId })
    .sort({ issuedAt: -1 })
    .limit(24)
    .lean();
  return docs.map((d) => ({
    id: String(d._id),
    label: `${d.voucherNo} · ${d.billingMonth}/${d.billingYear}`,
  }));
}
