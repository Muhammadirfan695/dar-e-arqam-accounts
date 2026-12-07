/** RFC 4180, including escaped quotes, BOM and embedded newlines. */
export function parseCSV(source: string): Record<string, string>[] {
  const text = source.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [],
    cell = "",
    quoted = false,
    closed = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else cell += c;
    } else if (c === '"') {
      if (cell || closed) throw Error("Unexpected quote in CSV");
      quoted = true;
    } else if (c === "," || c === "\n" || c === "\r") {
      row.push(cell);
      cell = "";
      closed = false;
      if (c !== ",") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        if (row.some((v) => v !== "")) rows.push(row);
        row = [];
      }
    } else {
      if (closed) throw Error("Unexpected text after closing quote");
      cell += c;
    }
  }
  if (quoted) throw Error("Unclosed quote in CSV");
  if (cell || closed || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const headers = rows.shift()?.map((s) => s.trim()) ?? [];
  if (
    !headers.length ||
    headers.some((h) => !h) ||
    new Set(headers).size !== headers.length
  )
    throw Error("Missing or duplicate CSV headers");
  return rows.map((r, i) => {
    if (r.length !== headers.length)
      throw Error(
        `CSV row ${i + 2}: expected ${headers.length} columns, found ${r.length}`,
      );
    return Object.fromEntries(headers.map((h, j) => [h, r[j]]));
  });
}
export function csvLine(values: unknown[]) {
  return (
    values
      .map((value) => {
        let s = String(value ?? "");
        if (/^[=+@\-\t\r]/.test(s)) s = "'" + s;
        return '"' + s.replaceAll('"', '""') + '"';
      })
      .join(",") + "\r\n"
  );
}
export const csvHeaders = {
  students: [
    "rollNo",
    "name",
    "fatherName",
    "className",
    "section",
    "whatsappNumber",
    "admissionDate",
    "previousDues",
    "status",
  ],
  staff: [
    "id",
    "name",
    "designation",
    "whatsappNumber",
    "baseSalary",
    "joiningDate",
    "status",
  ],
  expenses: [
    "id",
    "categoryName",
    "amount",
    "date",
    "description",
    "paymentMethod",
    "status",
  ],
  inventory: [
    "sku",
    "name",
    "description",
    "unitCost",
    "sellingPrice",
    "stockOnHand",
    "reorderLevel",
    "isActive",
  ],
  fees: [
    "voucherNo",
    "studentName",
    "rollNo",
    "className",
    "section",
    "billingMonth",
    "billingYear",
    "dueDate",
    "currentTotal",
    "previousDues",
    "fine",
    "discount",
    "creditApplied",
    "netPayable",
    "paidAmount",
    "remainingBalance",
    "status",
    "paymentMethod",
  ],
  salaries: [
    "id",
    "staffName",
    "billingMonth",
    "billingYear",
    "baseSalary",
    "bonus",
    "deductions",
    "netSalary",
    "paidAmount",
    "status",
    "paymentDate",
    "paymentMethod",
  ],
} as const;
export type CSVKind = keyof typeof csvHeaders;
