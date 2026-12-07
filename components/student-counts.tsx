import Link from "next/link";
import { Class, Student } from "@/models";
import { Panel } from "./common";
export async function StudentCounts() {
  const [classes, counts] = await Promise.all([
    Class.find().sort({ sortOrder: 1 }).lean(),
    Student.aggregate<{
      _id: { classId: unknown; section: string };
      count: number;
    }>([
      {
        $group: {
          _id: { classId: "$classId", section: { $ifNull: ["$section", ""] } },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);
  return (
    <Panel title="Class & section count summary">
      <p className="mb-3">
        <Link href="/students">
          Total students: {counts.reduce((s, c) => s + c.count, 0)}
        </Link>
      </p>
      <div className="flex flex-wrap gap-3">
        {classes.map((c) => {
          const rows = counts.filter(
            (r) => String(r._id.classId) === String(c._id),
          );
          const sections = [
            ...new Set([
              ...(c.sections ?? []),
              ...rows.map((r) => r._id.section),
            ]),
          ];
          return (
            <div className="rounded border p-3" key={String(c._id)}>
              <Link href={`/students?class=${c._id}`}>
                <strong>
                  {c.name}: {rows.reduce((s, r) => s + r.count, 0)}
                </strong>
              </Link>
              <div className="flex flex-wrap gap-3">
                {sections.map((section) => (
                  <Link
                    key={section}
                    href={`/students?class=${c._id}&section=${encodeURIComponent(section || "__none")}`}
                  >
                    {section || "No section"}:{" "}
                    {rows.find((r) => r._id.section === section)?.count ?? 0}
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
