import "./env";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectDB, disconnectDB } from "../lib/db";
import { databaseErrorHint } from "../lib/db-errors";
import {
  Admin,
  Class,
  ExpenseCategory,
  FeeCategory,
  SchoolSettings,
} from "../models";

const adminInput = z.object({
  name: z.string().trim().min(1).max(200),
  email: z
    .email()
    .max(254)
    .transform((value) => value.toLowerCase()),
  password: z
    .string()
    .min(12)
    .refine(
      (value) => Buffer.byteLength(value, "utf8") <= 72,
      "Password must be at most 72 UTF-8 bytes for bcrypt.",
    ),
});

const classNames = [
  "Playgroup",
  "Nursery",
  "Prep",
  ...Array.from({ length: 8 }, (_, i) => `Grade ${i + 1}`),
];
const feeNames = [
  "Monthly Fee",
  "Registration Fee",
  "Admission Fee",
  "Examination Fee",
  "N.Books Payment",
  "Summer Work",
  "Security",
  "Trip Payment",
];
const expenseNames = [
  "Electricity/Gas Bills",
  "Books & Copies Purchase",
  "Stationery",
  "Building Rent",
  "Maintenance",
  "Refreshments",
];

async function seed() {
  await connectDB();
  const email = z
    .email()
    .parse(process.env.SEED_ADMIN_EMAIL?.trim())
    .toLowerCase();
  const existing = await Admin.exists({ email });
  // Validate credentials before writing anything. Existing accounts are never reset.
  const input = existing
    ? null
    : adminInput.parse({
        name: process.env.SEED_ADMIN_NAME ?? "School Administrator",
        email,
        password: process.env.SEED_ADMIN_PASSWORD,
      });
  await Promise.all([
    Admin.createIndexes(),
    Class.createIndexes(),
    FeeCategory.createIndexes(),
    ExpenseCategory.createIndexes(),
    SchoolSettings.createIndexes(),
  ]);
  if (input) {
    const passwordHash = await bcrypt.hash(input.password, 12);
    await Admin.updateOne(
      { email },
      {
        $setOnInsert: {
          name: input.name,
          email,
          passwordHash,
          role: "Admin",
          isActive: true,
        },
      },
      { upsert: true, runValidators: true },
    );
  }
  await SchoolSettings.updateOne(
    { singletonKey: "school" },
    {
      $setOnInsert: {
        name: "Dar-e-Arqam School",
        currency: "PKR",
        timezone: "Asia/Karachi",
      },
    },
    { upsert: true, runValidators: true },
  );
  for (const [sortOrder, name] of classNames.entries()) {
    await Class.updateOne(
      { name },
      { $setOnInsert: { name, sortOrder, isActive: true } },
      {
        upsert: true,
        runValidators: true,
        collation: { locale: "en", strength: 2 },
      },
    );
  }
  for (const name of feeNames) {
    await FeeCategory.updateOne(
      { name },
      {
        $setOnInsert: {
          name,
          defaultAmount: 0,
          description: "",
          isActive: true,
        },
      },
      {
        upsert: true,
        runValidators: true,
        collation: { locale: "en", strength: 2 },
      },
    );
  }
  for (const name of expenseNames) {
    await ExpenseCategory.updateOne(
      { name },
      { $setOnInsert: { name, description: "", isActive: true } },
      {
        upsert: true,
        runValidators: true,
        collation: { locale: "en", strength: 2 },
      },
    );
  }
  console.info(
    `Seed complete. Admin ${existing ? "preserved" : "created"}; ${classNames.length} classes, ${feeNames.length} fee categories, ${expenseNames.length} expense categories ensured. Existing values preserved.`,
  );
}

seed()
  .catch((error) => {
    // Do not log connection strings, credentials, or validation input.
    console.error(
      error instanceof z.ZodError
        ? `Seed configuration invalid: ${error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ")}`
        : `Seed failed: ${databaseErrorHint(error)}`,
    );
    process.exitCode = 1;
  })
  .finally(disconnectDB);
