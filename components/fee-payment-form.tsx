"use client";
import { useState } from "react";
import { ActionForm } from "./forms";
import { Notes } from "./fields";
import { FeeChoices, type Choice } from "./payment-fields";
export function FeePaymentForm({
  id,
  requestId,
  maximum,
  paid,
  net,
  status,
  method,
  statuses,
  methods,
}: {
  id: string;
  requestId: string;
  maximum: number;
  paid: number;
  net: number;
  status: string;
  method: string;
  statuses: Choice[];
  methods: Choice[];
}) {
  const [amount, setAmount] = useState(maximum);
  return (
    <ActionForm operation="payment" label="Save payment">
      <input type="hidden" name="voucherId" value={id} />
      <input type="hidden" name="idempotencyKey" value={requestId} />
      <label className="field">
        <span>Amount received (PKR)</span>
        <input
          className="control"
          name="amount"
          type="number"
          step="0.01"
          min="0.01"
          max={maximum}
          required
          value={amount}
          onChange={(e) => setAmount(Number(e.target.value))}
        />
      </label>
      <FeeChoices
        automatic
        statuses={statuses}
        methods={methods}
        status={status}
        method={method}
        calculated={
          Number((paid + amount).toFixed(2)) >= net ? "Paid" : "Partial"
        }
      />
      <Notes />
    </ActionForm>
  );
}
