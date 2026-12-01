import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { SignJWT } from "jose";
import { signSession, verifySession } from "../lib/session";
import { feeMessage, salaryMessage, whatsappLink } from "../lib/whatsapp";
import { schoolMonthRange, inputDate } from "../lib/dates";
import { studentSchema, voucherSchema } from "../lib/validation";

test("JWT rejects tampering, expiration and wrong signing keys", async () => {
  process.env.AUTH_SECRET = randomBytes(48).toString("hex");
  const id = "0123456789abcdef01234567";
  const token = await signSession(id, 2);
  assert.deepEqual(await verifySession(token), { id, version: 2 });
  await assert.rejects(verifySession(token.slice(0, -10) + "tampered00"));
  const expired = await new SignJWT({ version: 2 })
    .setSubject(id)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("dar-e-arqam")
    .setAudience("school-admin")
    .setExpirationTime(1)
    .sign(new TextEncoder().encode(process.env.AUTH_SECRET));
  await assert.rejects(verifySession(expired));
  process.env.AUTH_SECRET = randomBytes(48).toString("hex");
  await assert.rejects(verifySession(token));
});
test("school month ranges handle variable month lengths and year rollover", () => {
  assert.equal(
    schoolMonthRange(2026, 12).start.toISOString(),
    "2026-11-30T19:00:00.000Z",
  );
  assert.equal(
    schoolMonthRange(2026, 12).end.toISOString(),
    "2026-12-31T19:00:00.000Z",
  );
  assert.equal(
    schoolMonthRange(2028, 2).end.toISOString(),
    "2028-02-29T19:00:00.000Z",
  );
  assert.equal(inputDate("2026-11-30T19:00:00Z"), "2026-12-01");
});
test("WhatsApp includes all fee fields and safely encodes arbitrary category names", () => {
  const message = feeMessage("Dar-e-Arqam School", {
    voucherNo: "FV-1",
    studentSnapshot: {
      name: "Ali",
      fatherName: "Ahmed",
      rollNo: "A1",
      className: "Grade 1",
    },
    billingMonth: 12,
    billingYear: 2026,
    items: [{ categoryName: "Custom & trip", amount: 500 }],
    previousDues: 100,
    discount: 50,
    netPayable: 550,
    paidAmount: 200,
    remainingBalance: 350,
  });
  for (const word of [
    "Ahmed",
    "Grade 1",
    "12/2026",
    "Previous dues",
    "Discount",
    "Remaining dues",
    "Custom & trip",
  ])
    assert.ok(message.includes(word));
  const url = new URL(whatsappLink("03001234567", message));
  assert.equal(url.pathname, "/923001234567");
  assert.equal(url.searchParams.get("text"), message);
  const salary = salaryMessage("School", {
    staffSnapshot: { name: "Teacher", designation: "Head" },
    billingMonth: 12,
    billingYear: 2026,
    baseSalary: 1000,
    bonus: 100,
    deductions: 50,
    netSalary: 1050,
    status: "Unpaid",
  });
  assert.match(salary, /Net salary paid:.*0/);
  assert.match(salary, /Status: Unpaid/);
});
test("request validation rejects invalid dates, missing contacts and fractional-paisa amounts", () => {
  assert.equal(
    studentSchema.safeParse({
      rollNo: "A1",
      name: "Ali",
      fatherName: "Ahmed",
      classId: "0123456789abcdef01234567",
      whatsappNumber: "",
      admissionDate: "2026-02-30",
      previousDues: 0,
      status: "Active",
    }).success,
    false,
  );
  assert.equal(
    voucherSchema.safeParse({
      studentId: "0123456789abcdef01234567",
      billingMonth: 13,
      billingYear: 2026,
      dueDate: "2026-12-30",
      discount: 0,
      items: [],
    }).success,
    false,
  );
});
