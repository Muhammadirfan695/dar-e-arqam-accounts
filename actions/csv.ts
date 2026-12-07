"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { parseCSV, csvHeaders } from "@/lib/csv";
import { importRows } from "@/lib/csv-import";
export async function importCSV(form: FormData) {
  const admin = await requireAdmin();
  const kind = z
    .enum(["students", "staff", "expenses", "inventory"])
    .parse(form.get("kind"));
  const file = form.get("file");
  if (!(file instanceof File) || file.size > 2_000_000)
    return { imported: 0, errors: ["Choose a CSV file smaller than 2 MB."] };
  let rows: Record<string, string>[];
  try {
    rows = parseCSV(await file.text());
  } catch (e) {
    return { imported: 0, errors: [(e as Error).message] };
  }
  if (rows.length > 1000)
    return { imported: 0, errors: ["Import at most 1,000 rows per file."] };
  if (
    rows.length &&
    csvHeaders[kind].some(
      (h) => !(kind === "expenses" && h === "status") && !(h in rows[0]),
    )
  )
    return {
      imported: 0,
      errors: ["Headers must match the downloadable template."],
    };
  const result = await importRows(kind, rows, String(admin._id));
  revalidatePath("/", "layout");
  return result;
}
