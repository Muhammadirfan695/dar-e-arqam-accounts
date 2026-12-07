import { CSVTools } from "@/components/csv-tools";
import { configuredOptions } from "@/lib/options";
import { ConfiguredSelect } from "@/components/configured-select";
import Link from "next/link";
import { Types } from "mongoose";
import { requireAdmin } from "@/lib/auth";
import { Expense, ExpenseCategory } from "@/models";
import { ActionForm, DeleteButton } from "@/components/forms";
import { Field, Select, Notes } from "@/components/fields";
import { PageTitle, Panel, Table, Pagination } from "@/components/common";
import { Filters } from "@/components/filters";
import { dateText, formatMoney, today } from "@/lib/utils";
import {
  pagination,
  regexSearch,
  scalar,
  dateRange,
  type SearchParams,
} from "@/lib/query";
import { objectId } from "@/lib/validation";
export default async function Expenses({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const p = await searchParams;
  const { page, skip } = pagination(p),
    r = regexSearch(p),
    category = scalar(p, "category"),
    range = dateRange(p),
    edit = scalar(p, "edit");
  const filter = {
    ...(scalar(p, "status")
      ? {
          status:
            scalar(p, "status") === "Paid"
              ? { $in: ["Paid", null] }
              : scalar(p, "status"),
        }
      : {}),
    ...(scalar(p, "method")
      ? {
          paymentMethod:
            scalar(p, "method") === "Cash"
              ? { $in: ["Cash", null] }
              : scalar(p, "method"),
        }
      : {}),
    ...(r ? { $or: [{ description: r }, { categoryName: r }] } : {}),
    ...(objectId.safeParse(category).success
      ? { categoryId: new Types.ObjectId(category) }
      : {}),
    ...(range ? { date: range } : {}),
  };
  const [docs, total, categories, sums, d] = await Promise.all([
    Expense.find(filter)
      .sort({ date: -1, _id: -1 })
      .skip(skip)
      .limit(20)
      .lean(),
    Expense.countDocuments(filter),
    ExpenseCategory.find().sort({ name: 1 }).lean(),
    Expense.aggregate<{ total: number }>([
      { $match: filter },
      { $group: { _id: null, total: { $sum: "$amount" } } },
    ]),
    objectId.safeParse(edit).success ? Expense.findById(edit).lean() : null,
  ]);
  return (
    <>
      <PageTitle
        title="School expenses"
        subtitle="Track spending with a clear, categorized record."
      />
      <CSVTools kind="expenses" />
      <Panel title={d ? "Edit expense" : "Add expense"}>
        <ActionForm
          key={edit}
          operation="expense"
          id={d ? String(d._id) : undefined}
          goTo="/expenses"
        >
          <ConfiguredSelect
            kind="expenseStatuses"
            name="status"
            label="Status"
            value={d?.status ?? (d ? "Paid" : "")}
          />
          <p className="muted col-span-full">
            Only Paid expenses count as cash outflow. Pending and custom
            statuses remain outside paid totals.
          </p>
          <Select
            label="Expense category"
            name="categoryId"
            value={d ? String(d.categoryId) : undefined}
            options={categories
              .filter(
                (c) => c.isActive || String(d?.categoryId) === String(c._id),
              )
              .map((c) => ({ value: String(c._id), label: c.name }))}
          />
          <Field
            label="Amount (PKR)"
            name="amount"
            type="number"
            step="0.01"
            min="0.01"
            value={d?.amount}
          />
          <Field
            label="Expense date"
            name="date"
            type="date"
            max={today()}
            value={
              d
                ? new Date(d.date).toLocaleDateString("en-CA", {
                    timeZone: "Asia/Karachi",
                  })
                : today()
            }
          />
          <ConfiguredSelect
            kind="paymentMethods"
            name="paymentMethod"
            label="Payment method"
            value={d?.paymentMethod ?? (d ? "Cash" : "")}
          />
          <Notes
            label="Description"
            name="description"
            value={d?.description}
          />
        </ActionForm>
      </Panel>
      <Panel>
        <Filters
          dates
          selects={[
            {
              name: "status",
              label: "Status",
              options: await configuredOptions("expenseStatuses", "", true),
            },
            {
              name: "method",
              label: "Payment method",
              options: await configuredOptions("paymentMethods", "", true),
            },
            {
              name: "category",
              label: "Category",
              options: categories.map((c) => ({
                value: String(c._id),
                label: c.name,
              })),
            },
          ]}
        />
        <p className="notice">
          Total filtered expenses:{" "}
          <strong>{formatMoney(sums[0]?.total ?? 0)}</strong>
        </p>
        <Table
          headers={[
            "Date",
            "Category",
            "Description",
            "Amount",
            "Status",
            "Payment method",
            "Actions",
          ]}
          empty={!docs.length}
        >
          {docs.map((e) => (
            <tr key={String(e._id)}>
              <td>{dateText(e.date)}</td>
              <td>{e.categoryName}</td>
              <td>{e.description}</td>
              <td>{formatMoney(e.amount)}</td>
              <td>{e.status ?? "Paid"}</td>
              <td>{e.paymentMethod ?? "Cash"}</td>
              <td>
                <Link href={`/expenses?edit=${e._id}`}>Edit</Link>
                <DeleteButton entity="expense" id={String(e._id)} />
              </td>
            </tr>
          ))}
        </Table>
        <Pagination total={total} page={page} params={p} path="/expenses" />
      </Panel>
    </>
  );
}
