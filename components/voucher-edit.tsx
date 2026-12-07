"use client";
import { FeeChoices, type Choice } from "./payment-fields";
import { useState } from "react";
import { ActionForm } from "./forms";
import { Field, Notes } from "./fields";
export function VoucherEdit({
  id,
  items,
  categories,
  fine,
  discount,
  dueDate,
  notes,
  status,
  method,
  statuses,
  methods,
}: {
  id: string;
  items: { categoryId: string; amount: number }[];
  categories: { id: string; name: string }[];
  fine: number;
  discount: number;
  dueDate: string;
  notes: string;
  status: string;
  method: string;
  statuses: Choice[];
  methods: Choice[];
}) {
  const [rows, setRows] = useState(items);
  return (
    <details open id="edit" className="panel">
      <summary>Edit voucher</summary>
      <ActionForm operation="editVoucher" id={id}>
        <input type="hidden" name="items" value={JSON.stringify(rows)} />
        {categories.map((c) => {
          const row = rows.find((r) => r.categoryId === c.id);
          return (
            <label className="field" key={c.id}>
              <span>
                <input
                  type="checkbox"
                  checked={!!row}
                  onChange={(e) =>
                    setRows(
                      e.target.checked
                        ? [...rows, { categoryId: c.id, amount: 0 }]
                        : rows.filter((r) => r.categoryId !== c.id),
                    )
                  }
                />{" "}
                {c.name}
              </span>
              {row && (
                <input
                  className="control"
                  aria-label={c.name}
                  type="number"
                  min="0"
                  step="0.01"
                  value={row.amount}
                  onChange={(e) =>
                    setRows(
                      rows.map((r) =>
                        r.categoryId === c.id
                          ? { ...r, amount: Number(e.target.value) }
                          : r,
                      ),
                    )
                  }
                />
              )}
            </label>
          );
        })}
        <Field
          label="Fine"
          name="fine"
          type="number"
          min="0"
          step="0.01"
          value={fine}
        />
        <Field
          label="Discount"
          name="discount"
          type="number"
          min="0"
          step="0.01"
          value={discount}
        />
        <Field label="Due date" name="dueDate" type="date" value={dueDate} />
        <FeeChoices
          statuses={statuses}
          methods={methods}
          status={status}
          method={method}
        />
        <Notes value={notes} />
      </ActionForm>
    </details>
  );
}
