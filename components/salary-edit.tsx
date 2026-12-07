"use client";
import { useState } from "react";
import { ActionForm } from "./forms";
import { Notes } from "./fields";
import { SalaryPaymentFields, type Choice } from "./payment-fields";
export function SalaryEdit({
  id,
  baseSalary,
  bonus,
  deductions,
  status,
  method,
  paidAmount,
  paymentDate,
  notes,
  statuses,
  methods,
}: {
  id: string;
  baseSalary: number;
  bonus: number;
  deductions: number;
  status: string;
  method: string;
  paidAmount: number;
  paymentDate: string;
  notes: string;
  statuses: Choice[];
  methods: Choice[];
}) {
  const [values, setValues] = useState({ baseSalary, bonus, deductions });
  const net = Number(
    (values.baseSalary + values.bonus - values.deductions).toFixed(2),
  );
  return (
    <details className="panel">
      <summary>Edit salary</summary>
      <ActionForm operation="editSalary" id={id}>
        {(["baseSalary", "bonus", "deductions"] as const).map((name) => (
          <label className="field" key={name}>
            <span>
              {name === "baseSalary"
                ? "Base salary"
                : name === "bonus"
                  ? "Bonus"
                  : "Deductions"}
            </span>
            <input
              name={name}
              className="control"
              type="number"
              min="0"
              step="0.01"
              required
              value={values[name]}
              onChange={(e) =>
                setValues({ ...values, [name]: Number(e.target.value) })
              }
            />
          </label>
        ))}
        <SalaryPaymentFields
          net={net}
          status={status}
          method={method}
          paidAmount={paidAmount}
          paymentDate={paymentDate}
          statuses={statuses}
          methods={methods}
        />
        <Notes value={notes} />
      </ActionForm>
    </details>
  );
}
