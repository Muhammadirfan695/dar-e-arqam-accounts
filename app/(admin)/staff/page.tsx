import { configuredOptions } from "@/lib/options";
import { CSVTools } from "@/components/csv-tools";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { Staff } from "@/models";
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
  type SearchParams,
} from "@/lib/query";
export default async function StaffPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const p = await searchParams;
  const { page, skip } = pagination(p);
  const r = regexSearch(p),
    status = scalar(p, "status");
  const filter: Record<string, unknown> = {
    ...(r
      ? { $or: [{ name: r }, { designation: r }, { whatsappNumber: r }] }
      : {}),
    ...(status ? { status } : {}),
  };
  const [docs, total] = await Promise.all([
    Staff.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(20)
      .lean(),
    Staff.countDocuments(filter),
  ]);
  return (
    <>
      <PageTitle
        title="Teachers & staff"
        subtitle="The people behind every school day."
        action={<NewLink href="/staff/new">Add staff member</NewLink>}
      />
      <CSVTools kind="staff" />
      <Panel>
        <Filters
          selects={[
            {
              name: "status",
              label: "Status",
              options: await configuredOptions("staffStatuses", "", true),
            },
          ]}
        />
        <Table
          headers={[
            "Name",
            "Designation",
            "WhatsApp",
            "Base salary",
            "Status",
            "Actions",
          ]}
          empty={!docs.length}
        >
          {docs.map((d) => (
            <tr key={String(d._id)}>
              <td>{d.name}</td>
              <td>{d.designation}</td>
              <td>{d.whatsappNumber}</td>
              <td>{formatMoney(d.baseSalary)}</td>
              <td>
                <Badge value={d.status} />
              </td>
              <td>
                <Link href={`/staff/${d._id}`}>Edit</Link>
                <DeleteButton entity="staff" id={String(d._id)} />
              </td>
            </tr>
          ))}
        </Table>
        <Pagination total={total} page={page} params={p} path="/staff" />
      </Panel>
    </>
  );
}
