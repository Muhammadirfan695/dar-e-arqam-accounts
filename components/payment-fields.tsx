"use client";
import { useEffect, useState } from "react";
import { Select, Field } from "./fields";
import { standardStatuses } from "@/lib/financial-status";
import { today } from "@/lib/utils";
export type Choice = { value: string; label: string };
export function FeeChoices({
  statuses,
  methods,
  status = "Unpaid",
  method = "",
  calculated,
  automatic = false,
}: {
  statuses: Choice[];
  methods: Choice[];
  status?: string;
  method?: string;
  calculated?: string;
  automatic?: boolean;
}) {
  const [selected, setSelected] = useState(
    automatic && standardStatuses.includes(status)
      ? ""
      : statuses.some((o) => o.value === status)
        ? status
        : (statuses[0]?.value ?? ""),
  );
  useEffect(() => {
    if (
      !automatic &&
      calculated &&
      statuses.some((o) => o.value === calculated)
    )
      setSelected((v) => (standardStatuses.includes(v) ? calculated : v));
  }, [calculated, statuses, automatic]);
  return (
    <>
      <label className="field">
        <span>Status</span>
        <select
          className="control"
          name="statusLabel"
          required={!automatic}
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
        >
          {automatic && (
            <option value="">Automatic ({calculated ?? "from amount"})</option>
          )}
          {statuses.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <Select
        label="Payment method"
        name="paymentMethod"
        value={method || methods[0]?.value}
        options={methods}
      />
      <p className="muted col-span-full">
        Paid and Partial must match recorded payments. Custom statuses do not
        change the outstanding balance.
      </p>
    </>
  );
}
export function SalaryPaymentFields({
  statuses,
  methods,
  status = "Unpaid",
  method = "",
  net,
  paidAmount = 0,
  paymentDate = "",
}: {
  statuses: Choice[];
  methods: Choice[];
  status?: string;
  method?: string;
  net: number;
  paidAmount?: number;
  paymentDate?: string;
}) {
  const [selected, setSelected] = useState(
      statuses.some((o) => o.value === status)
        ? status
        : (statuses[0]?.value ?? ""),
    ),
    [paid, setPaid] = useState(paidAmount);
  const amount =
    selected === "Paid" ? Math.max(0, net) : selected === "Unpaid" ? 0 : paid;
  return (
    <>
      <label className="field">
        <span>Status</span>
        <select
          className="control"
          name="status"
          required
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
        >
          {statuses.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
      <Select
        label="Payment method"
        name="paymentMethod"
        value={method || methods[0]?.value}
        options={methods}
      />
      <label className="field">
        <span>Amount paid (PKR)</span>
        <input
          className="control"
          name="paidAmount"
          type="number"
          step="0.01"
          min={selected === "Partial" ? "0.01" : "0"}
          max={Math.max(0, net)}
          required
          readOnly={selected === "Paid" || selected === "Unpaid"}
          value={amount}
          onChange={(e) => setPaid(Number(e.target.value))}
        />
      </label>
      {amount > 0 ? (
        <Field
          name="paymentDate"
          label="Payment date"
          type="date"
          max={today()}
          value={paymentDate || today()}
        />
      ) : (
        <input type="hidden" name="paymentDate" value="" />
      )}
      <p className="muted col-span-full">
        Partial records the amount paid so far. Custom statuses retain an
        explicit paid amount; they do not imply full payment.
      </p>
    </>
  );
}
