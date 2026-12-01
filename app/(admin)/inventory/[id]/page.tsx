import { notFound } from "next/navigation";
import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/lib/auth";
import {
  BookInventory,
  BookMovement,
  ExpenseCategory,
  Student,
} from "@/models";
import { PageTitle, Panel, Table, Pagination } from "@/components/common";
import { MovementForm } from "@/components/financial-forms";
import { dateText, formatMoney } from "@/lib/utils";
import { pagination, validId, type SearchParams } from "@/lib/query";
export default async function BookDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const { id } = await params,
    p = await searchParams;
  const { page, skip } = pagination(p);
  const book = await BookInventory.findById(validId(id)).lean();
  if (!book) notFound();
  const [movements, total, categories] = await Promise.all([
    BookMovement.find({ bookId: id })
      .sort({ occurredAt: -1, _id: -1 })
      .skip(skip)
      .limit(20)
      .lean(),
    BookMovement.countDocuments({ bookId: id }),
    ExpenseCategory.find({ isActive: true }).sort({ name: 1 }).lean(),
  ]);
  const students = await Student.find({
    _id: { $in: movements.map((m) => m.studentId).filter(Boolean) },
  })
    .select("name rollNo")
    .lean();
  return (
    <>
      <PageTitle
        title={book.name}
        subtitle={`${book.sku} · ${book.stockOnHand} units available`}
      />
      {book.isActive && (
        <Panel title="Purchase, issue or return">
          <MovementForm
            key={`${book.stockOnHand}`}
            bookId={id}
            requestId={randomUUID()}
            categories={categories.map((c) => ({
              value: String(c._id),
              label: c.name,
            }))}
          />
        </Panel>
      )}
      <Panel title="Stock history">
        <Table
          headers={[
            "Date",
            "Movement",
            "Quantity",
            "Unit amount",
            "Student",
            "Notes",
          ]}
          empty={!movements.length}
        >
          {movements.map((m) => (
            <tr key={String(m._id)}>
              <td>{dateText(m.occurredAt)}</td>
              <td>{m.type}</td>
              <td>{m.quantity}</td>
              <td>{formatMoney(m.unitAmount)}</td>
              <td>
                {students.find((s) => String(s._id) === String(m.studentId))
                  ?.name ?? "—"}
              </td>
              <td>{m.notes}</td>
            </tr>
          ))}
        </Table>
        <Pagination
          total={total}
          page={page}
          params={p}
          path={`/inventory/${id}`}
        />
      </Panel>
    </>
  );
}
