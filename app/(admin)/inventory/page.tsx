import { CSVTools } from "@/components/csv-tools";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { BookInventory } from "@/models";
import { ActionForm, DeleteButton } from "@/components/forms";
import { Field, Select, Notes, activeOptions } from "@/components/fields";
import {
  Badge,
  PageTitle,
  Panel,
  Table,
  Pagination,
} from "@/components/common";
import { Filters } from "@/components/filters";
import { formatMoney } from "@/lib/utils";
import {
  pagination,
  regexSearch,
  scalar,
  type SearchParams,
} from "@/lib/query";
import { objectId } from "@/lib/validation";
export default async function Inventory({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const p = await searchParams;
  const { page, skip } = pagination(p),
    r = regexSearch(p),
    status = scalar(p, "status"),
    edit = scalar(p, "edit");
  const filter = {
    ...(r ? { $or: [{ name: r }, { sku: r }] } : {}),
    ...(["true", "false"].includes(status)
      ? { isActive: status === "true" }
      : {}),
  };
  const [docs, total, d] = await Promise.all([
    BookInventory.find(filter)
      .sort({ name: 1, _id: 1 })
      .skip(skip)
      .limit(20)
      .lean(),
    BookInventory.countDocuments(filter),
    objectId.safeParse(edit).success
      ? BookInventory.findById(edit).lean()
      : null,
  ]);
  return (
    <>
      <PageTitle
        title="Books & copies"
        subtitle="Know what is in stock, what was purchased and what was issued."
      />
      <CSVTools kind="inventory" />
      <Panel>
        <details open={!!d}>
          <summary>{d ? `Edit ${d.name}` : "Add inventory item"}</summary>
          <ActionForm
            operation="book"
            key={edit}
            id={d ? String(d._id) : undefined}
            goTo="/inventory"
          >
            <Field label="SKU / item code" name="sku" value={d?.sku} />
            <Field label="Book / notebook name" name="name" value={d?.name} />
            <Field
              label="Unit purchase cost (PKR)"
              name="unitCost"
              type="number"
              step="0.01"
              min="0"
              value={d?.unitCost ?? 0}
            />
            <Field
              label="Selling price (PKR)"
              name="sellingPrice"
              type="number"
              step="0.01"
              min="0"
              value={d?.sellingPrice ?? 0}
            />
            <Field
              label="Low stock threshold"
              name="reorderLevel"
              type="number"
              min="0"
              value={d?.reorderLevel ?? 5}
            />
            <Select
              label="Status"
              name="isActive"
              value={String(d?.isActive ?? true)}
              options={activeOptions}
            />
            <Notes
              name="description"
              label="Description"
              value={d?.description}
            />
          </ActionForm>
        </details>
      </Panel>
      <Panel>
        <Filters
          selects={[
            { name: "status", label: "Status", options: activeOptions },
          ]}
        />
        <Table
          headers={[
            "Item",
            "In stock",
            "Unit cost",
            "Selling price",
            "Status",
            "Actions",
          ]}
          empty={!docs.length}
        >
          {docs.map((b) => (
            <tr key={String(b._id)}>
              <td>
                <strong>{b.name}</strong>
                <small>{b.sku}</small>
              </td>
              <td>
                <strong>{b.stockOnHand}</strong>
                {b.stockOnHand <= b.reorderLevel && (
                  <small className="text-amber-700">Low stock</small>
                )}
              </td>
              <td>{formatMoney(b.unitCost)}</td>
              <td>{formatMoney(b.sellingPrice)}</td>
              <td>
                <Badge value={b.isActive ? "Active" : "Inactive"} />
              </td>
              <td>
                <Link href={`/inventory/${b._id}`}>Stock movements</Link>
                <span> · </span>
                <Link href={`/inventory?edit=${b._id}`}>Edit</Link>
                <DeleteButton entity="book" id={String(b._id)} />
              </td>
            </tr>
          ))}
        </Table>
        <Pagination total={total} page={page} params={p} path="/inventory" />
      </Panel>
    </>
  );
}
