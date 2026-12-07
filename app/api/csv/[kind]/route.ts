import {
  statusFilter,
  displayStatus,
  salaryPaid,
} from "@/lib/financial-status";
import { requireAdmin } from "@/lib/auth";
import { csvHeaders, csvLine, type CSVKind } from "@/lib/csv";
import {
  Student,
  Class,
  Staff,
  Expense,
  BookInventory,
  FeeVoucher,
  SalaryRecord,
} from "@/models";
import { regexSearch, monthFilter, dateRange } from "@/lib/query";
import { objectId } from "@/lib/validation";
import { inputDate } from "@/lib/dates";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ kind: string }> },
) {
  await requireAdmin();
  const { kind } = await params;
  if (!Object.hasOwn(csvHeaders, kind))
    return new Response("Not found", { status: 404 });
  const k = kind as CSVKind;
  const q = Object.fromEntries(new URL(request.url).searchParams);
  const headers = csvHeaders[k];
  const responseHeaders = {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${k}${q.template ? "-template" : ""}.csv"`,
    "Cache-Control": "no-store",
  };
  if (q.template)
    return new Response("\uFEFF" + csvLine([...headers]), {
      headers: responseHeaders,
    });
  const r = regexSearch(q);
  const fields = {
    students: ["name", "rollNo", "whatsappNumber"],
    staff: ["name", "designation", "whatsappNumber"],
    expenses: ["description", "categoryName"],
    inventory: ["name", "sku"],
    fees: ["voucherNo", "studentSnapshot.name", "studentSnapshot.rollNo"],
    salaries: ["staffSnapshot.name", "staffSnapshot.designation"],
  }[k];
  const filter: Record<string, unknown> = {
    ...(r ? { $or: fields.map((f) => ({ [f]: r })) } : {}),
  };
  if (q.status) {
    if (k === "inventory") {
      if (["true", "false"].includes(q.status))
        filter.isActive = q.status === "true";
    } else if (k === "fees" || k === "salaries")
      Object.assign(filter, statusFilter(q.status));
    else
      filter.status =
        k === "expenses" && q.status === "Paid"
          ? { $in: ["Paid", null] }
          : q.status;
  }
  if (q.method)
    filter.paymentMethod =
      q.method === "Cash" ? { $in: ["Cash", null] } : q.method;
  if (k === "fees" && q.section) filter["studentSnapshot.section"] = q.section;
  if (k === "students") {
    if (objectId.safeParse(q.class).success) filter.classId = q.class;
    if (q.section)
      filter.section = q.section === "__none" ? { $in: ["", null] } : q.section;
  }
  if (k === "fees" || k === "salaries") Object.assign(filter, monthFilter(q));
  if (k === "expenses") {
    const range = dateRange(q);
    if (range) filter.date = range;
    if (objectId.safeParse(q.category).success) filter.categoryId = q.category;
  }
  const classes = k === "students" ? await Class.find().lean() : [];
  const cursor =
    k === "students"
      ? Student.find(filter).lean().cursor()
      : k === "staff"
        ? Staff.find(filter).lean().cursor()
        : k === "expenses"
          ? Expense.find(filter).lean().cursor()
          : k === "inventory"
            ? BookInventory.find(filter).lean().cursor()
            : k === "fees"
              ? FeeVoucher.find(filter).lean().cursor()
              : SalaryRecord.find(filter).lean().cursor();
  const encoder = new TextEncoder();
  let started = false;
  const stream = new ReadableStream({
    async pull(controller) {
      try {
        if (!started) {
          controller.enqueue(encoder.encode("\uFEFF" + csvLine([...headers])));
          started = true;
          return;
        }
        const doc = await cursor.next();
        if (!doc) {
          await cursor.close();
          controller.close();
          return;
        }
        const d = doc as unknown as Record<string, unknown>;
        const snapshot = (d.studentSnapshot ?? d.staffSnapshot ?? {}) as Record<
          string,
          unknown
        >;
        const row = {
          ...d,
          status: displayStatus({
            status: String(d.status ?? (k === "expenses" ? "Paid" : "Unpaid")),
            statusLabel: String(d.statusLabel ?? ""),
          }),
          ...(k === "salaries"
            ? {
                paidAmount: salaryPaid({
                  status: String(d.status),
                  netSalary: Number(d.netSalary),
                  paidAmount: d.paidAmount as number | undefined,
                }),
              }
            : {}),
          paymentMethod: d.paymentMethod ?? "Cash",
          id: String(d._id),
          studentName: snapshot.name,
          staffName: snapshot.name,
          ...(k === "fees"
            ? {
                rollNo: snapshot.rollNo,
                className: snapshot.className,
                section: snapshot.section ?? "",
              }
            : {}),
          ...(k === "students"
            ? {
                className: classes.find(
                  (c) => String(c._id) === String(d.classId),
                )?.name,
                section: d.section ?? "",
              }
            : {}),
        };
        controller.enqueue(
          encoder.encode(
            csvLine(
              headers.map((h) => {
                const value = (row as Record<string, unknown>)[h];
                return value instanceof Date
                  ? inputDate(value)
                  : (value ?? (["fine", "creditApplied"].includes(h) ? 0 : ""));
              }),
            ),
          ),
        );
      } catch (e) {
        await cursor.close();
        controller.error(e);
      }
    },
    async cancel() {
      await cursor.close();
    },
  });
  return new Response(stream, { headers: responseHeaders });
}
