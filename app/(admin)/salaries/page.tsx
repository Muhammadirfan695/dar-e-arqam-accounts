import { configuredOptions } from "@/lib/options";
import {
  displayStatus,
  statusFilter,
  salaryPaid,
} from "@/lib/financial-status";
import { CSVTools } from "@/components/csv-tools";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { SalaryRecord } from "@/models";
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
export default async function Salaries({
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
    ...monthFilter(p),
    ...(r ? { "staffSnapshot.name": r } : {}),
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
    SalaryRecord.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(20)
      .lean(),
    SalaryRecord.countDocuments(filter),
  ]);
  return (
    <>
      <PageTitle
        title="Monthly salaries"
        subtitle="A clear record of pay, bonuses and deductions."
        action={<NewLink href="/salaries/new">Generate salary</NewLink>}
      />
      <CSVTools kind="salaries" />
      <Panel>
        <Filters
          month
          selects={[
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
            "Staff",
            "Month",
            "Base salary",
            "Bonus",
            "Deductions",
            "Net salary",
            "Paid amount",
            "Status",
            "Payment method",
            "Actions",
          ]}
          empty={!docs.length}
        >
          {docs.map((d) => (
            <tr key={String(d._id)}>
              <td>
                {d.staffSnapshot?.name}
                <small>{d.staffSnapshot?.designation}</small>
              </td>
              <td>
                {d.billingMonth}/{d.billingYear}
              </td>
              <td>{formatMoney(d.baseSalary)}</td>
              <td>{formatMoney(d.bonus)}</td>
              <td>{formatMoney(d.deductions)}</td>
              <td>{formatMoney(d.netSalary)}</td>
              <td>{formatMoney(salaryPaid(d))}</td>
              <td>
                <Badge value={displayStatus(d)} />
              </td>
              <td>{d.paymentMethod ?? "Cash"}</td>
              <td>
                <Link href={`/salaries/${d._id}`}>Pay / Print / WhatsApp</Link>
                <DeleteButton entity="salary" id={String(d._id)} />
              </td>
            </tr>
          ))}
        </Table>
        <Pagination total={total} page={page} params={p} path="/salaries" />
      </Panel>
    </>
  );
}
