"use client";
import { FeeChoices, SalaryPaymentFields, type Choice } from "./payment-fields";
import { useEffect, useRef, useState } from "react";
import { useDataRevision } from "./data-refresh";
import { searchPeople, studentVouchers } from "@/actions/lookups";
import { ActionForm } from "./forms";
import { Field, Notes, Select } from "./fields";
import { formatMoney, today } from "@/lib/utils";
type Person = {
  id: string;
  label: string;
  amount: number;
  dues: number;
  credit: number;
};
export function PersonSelect({
  kind,
  onSelect,
}: {
  kind: "student" | "staff";
  onSelect: (person: Person | null) => void;
}) {
  const revision = useDataRevision();
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const previousRevision = useRef(revision);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Person | null>(null);
  const [options, setOptions] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (previousRevision.current === revision) return;
    previousRevision.current = revision;
    setSelected(null);
    setOptions([]);
    onSelectRef.current(null);
  }, [revision]);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      if (selected) return;
      setLoading(true);
      try {
        const result = await searchPeople(kind, search);
        if (active) {
          setOptions(result);
          setError("");
        }
      } catch {
        if (active) setError("Unable to load records. Try again.");
      } finally {
        if (active) setLoading(false);
      }
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, kind, selected, revision]);
  return (
    <div className="field col-span-full">
      <label htmlFor={`${kind}-search`}>
        {kind === "student" ? "Student" : "Teacher / staff member"}
      </label>
      <input
        id={`${kind}-search`}
        className="control"
        placeholder="Search by name or roll number…"
        autoComplete="off"
        value={selected?.label ?? search}
        onChange={(e) => {
          setSelected(null);
          onSelect(null);
          setSearch(e.target.value);
        }}
        required
      />
      <input
        type="hidden"
        name={kind === "student" ? "studentId" : "staffId"}
        value={selected?.id ?? ""}
      />
      {!selected && (
        <div className="lookup-options">
          {loading ? (
            <p className="p-3 text-sm">Searching…</p>
          ) : (
            options.map((p) => (
              <button
                type="button"
                key={p.id}
                onClick={() => {
                  setSelected(p);
                  onSelect(p);
                }}
              >
                {p.label}
              </button>
            ))
          )}
          {!loading && !options.length && (
            <p className="p-3 text-sm">
              {error || "No matching active records."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
function PeriodFields() {
  const current = today();
  return (
    <>
      <Field
        label="Billing month"
        name="billingMonth"
        type="number"
        min="1"
        max="12"
        value={Number(current.slice(5, 7))}
      />
      <Field
        label="Billing year"
        name="billingYear"
        type="number"
        min="2000"
        max="2200"
        value={Number(current.slice(0, 4))}
      />
    </>
  );
}
export function VoucherForm({
  categories,
  monthlyCategory,
  methods,
  statuses,
}: {
  categories: { id: string; name: string; amount: number }[];
  monthlyCategory: string;
  methods: { value: string; label: string }[];
  statuses: Choice[];
}) {
  const [person, setPerson] = useState<Person | null>(null),
    [items, setItems] = useState<Record<string, number>>({}),
    [discount, setDiscount] = useState(0),
    [fine, setFine] = useState(0),
    [collect, setCollect] = useState(false),
    [initialPayment, setInitialPayment] = useState(0);
  const total = Object.values(items).reduce((a, b) => a + b, 0);
  const payable = Number(
    Math.max(
      0,
      total + fine + (person?.dues ?? 0) - discount - (person?.credit ?? 0),
    ).toFixed(2),
  );
  return (
    <ActionForm operation="voucher" label="Generate voucher" goTo="/fees/:id">
      <PersonSelect
        kind="student"
        onSelect={(p) => {
          setPerson(p);
          if (
            p &&
            monthlyCategory &&
            categories.some((c) => c.id === monthlyCategory)
          )
            setItems((v) => ({ ...v, [monthlyCategory]: p.amount }));
        }}
      />
      <PeriodFields />
      <label className="field">
        <span>Fine (PKR)</span>
        <input
          className="control"
          name="fine"
          type="number"
          min="0"
          step="0.01"
          value={fine}
          onChange={(e) => setFine(Number(e.target.value))}
        />
      </label>
      <label className="col-span-full">
        <input
          type="checkbox"
          checked={collect}
          onChange={(e) => setCollect(e.target.checked)}
        />{" "}
        Collect payment now
      </label>
      {collect ? (
        <label className="field">
          <span>Amount received now</span>
          <input
            name="initialPayment"
            className="control"
            type="number"
            min="0.01"
            step="0.01"
            required
            value={initialPayment}
            onChange={(e) => setInitialPayment(Number(e.target.value))}
          />
        </label>
      ) : (
        <input type="hidden" name="initialPayment" value="0" />
      )}
      <FeeChoices
        statuses={statuses}
        methods={methods}
        calculated={
          person && Object.keys(items).length > 0 && payable === 0
            ? "Paid"
            : !collect || initialPayment === 0
              ? "Unpaid"
              : initialPayment >=
                  Math.max(
                    0,
                    total +
                      fine +
                      (person?.dues ?? 0) -
                      discount -
                      (person?.credit ?? 0),
                  )
                ? "Paid"
                : "Partial"
        }
      />
      <p className="notice col-span-full">
        By default, issue unpaid and print first. Use Update Payment when
        payment arrives.
      </p>
      <Field
        label="Due date"
        name="dueDate"
        type="date"
        value={today()}
        min={today()}
      />
      <label className="field">
        <span>Discount (PKR)</span>
        <input
          className="control"
          name="discount"
          type="number"
          step="0.01"
          min="0"
          max={total}
          value={discount}
          onChange={(e) => setDiscount(Number(e.target.value))}
        />
      </label>
      <div className="col-span-full">
        <h2>Fee breakdown</h2>
        {categories.length === 0 && (
          <p className="notice">
            Add an active fee category in Settings first.
          </p>
        )}
        <div className="space-y-3">
          {categories.map((c) => (
            <div key={c.id} className="flex items-center gap-4">
              <label className="flex flex-1 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={c.id in items}
                  onChange={(e) =>
                    setItems((v) => {
                      const next = { ...v };
                      if (e.target.checked)
                        next[c.id] =
                          c.id === monthlyCategory && person
                            ? person.amount
                            : c.amount;
                      else delete next[c.id];
                      return next;
                    })
                  }
                />
                {c.name}
              </label>
              {c.id in items && (
                <input
                  className="control max-w-40"
                  aria-label={`${c.name} amount`}
                  type="number"
                  step="0.01"
                  min="0"
                  value={items[c.id]}
                  onChange={(e) =>
                    setItems((v) => ({ ...v, [c.id]: Number(e.target.value) }))
                  }
                />
              )}
            </div>
          ))}
        </div>
      </div>
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(
          Object.entries(items).map(([categoryId, amount]) => ({
            categoryId,
            amount,
          })),
        )}
      />
      <div className="notice col-span-full">
        Current charges: {formatMoney(total)} · Previous dues:{" "}
        {formatMoney(person?.dues ?? 0)} ·{" "}
        <strong>
          Net payable:{" "}
          {formatMoney(
            Math.max(
              0,
              total +
                fine +
                (person?.dues ?? 0) -
                discount -
                (person?.credit ?? 0),
            ),
          )}
        </strong>
      </div>
      <Notes />
    </ActionForm>
  );
}
export function SalaryForm({
  methods,
  statuses,
}: {
  methods: { value: string; label: string }[];
  statuses: Choice[];
}) {
  const [person, setPerson] = useState<Person | null>(null),
    [bonus, setBonus] = useState(0),
    [deductions, setDeductions] = useState(0);
  return (
    <ActionForm operation="salary" label="Generate salary" goTo="/salaries/:id">
      <PersonSelect kind="staff" onSelect={setPerson} />
      <PeriodFields />
      <label className="field">
        <span>Bonus (PKR)</span>
        <input
          className="control"
          name="bonus"
          type="number"
          step="0.01"
          min="0"
          value={bonus}
          onChange={(e) => setBonus(Number(e.target.value))}
        />
      </label>
      <label className="field">
        <span>Deductions (PKR)</span>
        <input
          className="control"
          name="deductions"
          type="number"
          step="0.01"
          min="0"
          value={deductions}
          onChange={(e) => setDeductions(Number(e.target.value))}
        />
      </label>
      <SalaryPaymentFields
        statuses={statuses}
        methods={methods}
        net={Number(((person?.amount ?? 0) + bonus - deductions).toFixed(2))}
      />
      <div className="notice col-span-full">
        Base salary: {formatMoney(person?.amount ?? 0)} ·{" "}
        <strong>
          Net salary: {formatMoney((person?.amount ?? 0) + bonus - deductions)}
        </strong>
      </div>
      <Notes />
    </ActionForm>
  );
}
export function MovementForm({
  bookId,
  categories,
  requestId,
}: {
  bookId: string;
  categories: { value: string; label: string }[];
  requestId: string;
}) {
  const revision = useDataRevision();
  const [type, setType] = useState("Purchase"),
    [person, setPerson] = useState<Person | null>(null),
    [vouchers, setVouchers] = useState<{ id: string; label: string }[]>([]);
  useEffect(() => {
    let active = true;
    if (person)
      studentVouchers(person.id)
        .then((v) => {
          if (active) setVouchers(v);
        })
        .catch(() => {
          if (active) setVouchers([]);
        });
    else setVouchers([]);
    return () => {
      active = false;
    };
  }, [person, revision]);
  return (
    <ActionForm operation="movement" label="Record stock movement">
      <input type="hidden" name="bookId" value={bookId} />
      <input type="hidden" name="idempotencyKey" value={requestId} />
      <label className="field">
        <span>Movement</span>
        <select
          className="control"
          name="type"
          value={type}
          onChange={(e) => setType(e.target.value)}
        >
          <option>Purchase</option>
          <option>Issue</option>
          <option>Return</option>
        </select>
      </label>
      <Field
        label="Quantity"
        name="quantity"
        type="number"
        min="1"
        step="1"
        value={1}
      />
      {type === "Purchase" ? (
        <Select
          label="Purchase expense category"
          name="expenseCategoryId"
          options={categories}
        />
      ) : (
        <>
          <PersonSelect kind="student" onSelect={setPerson} />
          {type === "Issue" && (
            <Select
              label="Fee voucher (required for a sale)"
              name="voucherId"
              required={false}
              options={vouchers.map((v) => ({ value: v.id, label: v.label }))}
            />
          )}
        </>
      )}
      <p className="notice col-span-full">
        Purchases create an expense at the book’s unit cost. Sales use the
        selling price and link to existing books fee charges. Returns adjust
        stock only; they do not refund payments.
      </p>
    </ActionForm>
  );
}
