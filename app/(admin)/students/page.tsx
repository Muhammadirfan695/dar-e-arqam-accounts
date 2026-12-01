import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { Class, Student } from "@/models";
import {
  Badge,
  NewLink,
  PageTitle,
  Pagination,
  Panel,
  Table,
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
import { objectId } from "@/lib/validation";
export default async function Students({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const { page, skip } = pagination(params);
  const search = regexSearch(params);
  const classId = scalar(params, "class");
  const status = scalar(params, "status");
  const filter: Record<string, unknown> = {
    ...(search
      ? {
          $or: [
            { name: search },
            { rollNo: search },
            { whatsappNumber: search },
          ],
        }
      : {}),
    ...(objectId.safeParse(classId).success ? { classId } : {}),
    ...(["Active", "Left"].includes(status) ? { status } : {}),
  };
  const [students, total, classes] = await Promise.all([
    Student.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(20)
      .lean(),
    Student.countDocuments(filter),
    Class.find().sort({ sortOrder: 1 }).lean(),
  ]);
  return (
    <>
      <PageTitle
        title="Students"
        subtitle="Every learner, their family contact and fee balance."
        action={<NewLink href="/students/new">Add student</NewLink>}
      />
      <Panel>
        <Filters
          selects={[
            {
              name: "class",
              label: "Class",
              options: classes.map((c) => ({
                value: String(c._id),
                label: c.name,
              })),
            },
            {
              name: "status",
              label: "Status",
              options: ["Active", "Left"].map((v) => ({ value: v, label: v })),
            },
          ]}
        />
        <Table
          headers={[
            "Student",
            "Class",
            "Parent contact",
            "Outstanding dues",
            "Status",
            "Actions",
          ]}
          empty={!students.length}
        >
          {students.map((s) => (
            <tr key={String(s._id)}>
              <td>
                <Link href={`/students/${s._id}`}>{s.name}</Link>
                <small>
                  {s.rollNo} · {s.fatherName}
                </small>
              </td>
              <td>
                {classes.find((c) => String(c._id) === String(s.classId))?.name}
              </td>
              <td>{s.whatsappNumber}</td>
              <td>{formatMoney(s.previousDues)}</td>
              <td>
                <Badge value={s.status} />
              </td>
              <td>
                <Link href={`/students/${s._id}`}>Edit / ledger</Link>
                <DeleteButton entity="student" id={String(s._id)} />
              </td>
            </tr>
          ))}
        </Table>
        <Pagination
          total={total}
          page={page}
          params={params}
          path="/students"
        />
      </Panel>
    </>
  );
}
