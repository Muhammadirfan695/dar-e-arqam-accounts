import { configuredOptions } from "@/lib/options";
import {
  displayStatus,
  statusFilter,
  salaryPaid,
} from "@/lib/financial-status";
import { CSVTools } from "@/components/csv-tools";
import { feeMessage, whatsappLink } from "@/lib/whatsapp";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { Student, SchoolSettings, FeeVoucher } from "@/models";
import {
  Badge,
  NewLink,
  PageTitle,
  Panel,
  Table,
  Pagination,
} from "@/components/common";
import { Filters } from "@/components/filters";
import { DeleteButton } from "@/components/forms";
import { formatMoney } from "@/lib/utils";
import {
  pagination,
  regexSearch,
  scalar,
  monthFilter,
  type SearchParams,
} from "@/lib/query";
export default async function Fees({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const p = await searchParams;
  const { page, skip } = pagination(p),
    r = regexSearch(p),
    status = scalar(p, "status");
  const filter: Record<string, unknown> = {
    ...(scalar(p, "section")
      ? { "studentSnapshot.section": scalar(p, "section") }
      : {}),
    ...monthFilter(p),
    ...(r
      ? {
          $or: [
            { voucherNo: r },
            { "studentSnapshot.name": r },
            { "studentSnapshot.rollNo": r },
          ],
        }
      : {}),
    ...statusFilter(status),
    ...(scalar(p, "method")
      ? {
          paymentMethod:
            scalar(p, "method") === "Cash"
              ? { $in: ["Cash", null] }
              : scalar(p, "method"),
        }
      : {}),
  };
  const [docs, total] = await Promise.all([
    FeeVoucher.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(20)
      .lean(),
    FeeVoucher.countDocuments(filter),
  ]);
  const people = await Student.find({
    _id: { $in: docs.map((d) => d.studentId) },
  }).lean();
  const school = await SchoolSettings.findOne().lean();
  return (
    <>
      <PageTitle
        title="Fee vouchers"
        subtitle="Generate fees, collect payments and keep dues in view."
        action={<NewLink href="/fees/new">Generate voucher</NewLink>}
      />
      <CSVTools kind="fees" />
      <Panel>
        <Filters
          month
          selects={[
            {
              name: "section",
              label: "Section",
              options: (await FeeVoucher.distinct("studentSnapshot.section"))
                .filter(Boolean)
                .map((value) => ({
                  value: String(value),
                  label: String(value),
                })),
            },
            {
              name: "method",
              label: "Payment method",
              options: await configuredOptions("paymentMethods", "", true),
            },
            {
              name: "status",
              label: "Status",
              options: await configuredOptions("financialStatuses", "", true),
            },
          ]}
        />
        <Table
          headers={[
            "Student / voucher",
            "Month",
            "Payable",
            "Paid / settled",
            "Remaining",
            "Status",
            "Payment method",
            "Actions",
          ]}
          empty={!docs.length}
        >
          {docs.map((d) => (
            <tr key={String(d._id)}>
              <td>
                <strong>{d.studentSnapshot?.name}</strong>
                <small>{d.voucherNo}</small>
                <small>
                  {d.studentSnapshot?.className}{" "}
                  {d.studentSnapshot?.section &&
                    `/ ${d.studentSnapshot.section}`}
                </small>
              </td>
              <td>
                {d.billingMonth}/{d.billingYear}
              </td>
              <td>{formatMoney(d.netPayable)}</td>
              <td>{formatMoney(d.paidAmount)}</td>
              <td>{formatMoney(d.remainingBalance)}</td>
              <td>
                <Badge value={displayStatus(d)} />
              </td>
              <td>{d.paymentMethod ?? "Cash"}</td>
              <td>
                <div className="flex flex-wrap gap-2">
                  <Link href={`/fees/${d._id}#edit`}>Edit Voucher</Link>
                  <Link href={`/fees/${d._id}#payment`}>Update Payment</Link>
                  <Link href={`/fees/${d._id}?print=1`}>
                    Print (3-Copy Challan)
                  </Link>
                  {d.studentSnapshot &&
                    people.find(
                      (p) => String(p._id) === String(d.studentId),
                    ) && (
                      <a
                        target="_blank"
                        rel="noopener noreferrer"
                        href={whatsappLink(
                          people.find(
                            (p) => String(p._id) === String(d.studentId),
                          )!.whatsappNumber,
                          feeMessage(school?.name ?? "Dar-e-Arqam School", {
                            ...d,
                            studentSnapshot: d.studentSnapshot,
                          }),
                        )}
                      >
                        WhatsApp
                      </a>
                    )}
                </div>
                <DeleteButton entity="voucher" id={String(d._id)} />
              </td>
            </tr>
          ))}
        </Table>
        <Pagination total={total} page={page} params={p} path="/fees" />
      </Panel>
    </>
  );
}
