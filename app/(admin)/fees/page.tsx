import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { FeeVoucher } from "@/models";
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
    ...(["Paid", "Partial", "Unpaid"].includes(status) ? { status } : {}),
  };
  const [docs, total] = await Promise.all([
    FeeVoucher.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(20)
      .lean(),
    FeeVoucher.countDocuments(filter),
  ]);
  return (
    <>
      <PageTitle
        title="Fee vouchers"
        subtitle="Generate fees, collect payments and keep dues in view."
        action={<NewLink href="/fees/new">Generate voucher</NewLink>}
      />
      <Panel>
        <Filters
          month
          selects={[
            {
              name: "status",
              label: "Status",
              options: ["Paid", "Partial", "Unpaid"].map((v) => ({
                value: v,
                label: v,
              })),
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
            "Actions",
          ]}
          empty={!docs.length}
        >
          {docs.map((d) => (
            <tr key={String(d._id)}>
              <td>
                <strong>{d.studentSnapshot?.name}</strong>
                <small>{d.voucherNo}</small>
              </td>
              <td>
                {d.billingMonth}/{d.billingYear}
              </td>
              <td>{formatMoney(d.netPayable)}</td>
              <td>{formatMoney(d.paidAmount)}</td>
              <td>{formatMoney(d.remainingBalance)}</td>
              <td>
                <Badge value={d.status} />
              </td>
              <td>
                <Link href={`/fees/${d._id}`}>Payment / Print / WhatsApp</Link>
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
