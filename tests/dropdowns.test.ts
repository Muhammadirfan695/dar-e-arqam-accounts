import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveOptions } from "../lib/option-values";
import {
  displayStatus,
  labelForStatus,
  salaryPaid,
} from "../lib/financial-status";
test("legacy options receive new defaults without enabling disabled choices", () => {
  const options = resolveOptions(
    { paymentMethods: [{ name: "Cash", isActive: false }] },
    "paymentMethods",
  );
  assert.equal(options.find((o) => o.name === "Cash")?.isActive, false);
  assert.ok(options.some((o) => o.name === "Cheque"));
});
test("deleted and renamed defaults stay deleted after settings are managed", () => {
  assert.deepEqual(
    resolveOptions(
      {
        dropdownDefaultsVersion: 1,
        financialStatuses: [{ name: "Awaiting bank", isActive: true }],
      },
      "financialStatuses",
    ),
    [{ name: "Awaiting bank", isActive: true }],
  );
  assert.deepEqual(
    resolveOptions(
      { dropdownDefaultsVersion: 1, paymentMethods: [] },
      "paymentMethods",
    ),
    [],
  );
});
test("custom display statuses do not claim payments and legacy salary amounts survive", () => {
  assert.equal(labelForStatus("Review pending", "Partial"), "Review pending");
  assert.equal(labelForStatus("Paid", "Paid"), "");
  assert.throws(() => labelForStatus("Paid", "Unpaid"), /does not match/);
  assert.equal(
    displayStatus({ status: "Partial", statusLabel: "Review pending" }),
    "Review pending",
  );
  assert.equal(salaryPaid({ status: "Paid", netSalary: 1000 }), 1000);
  assert.equal(
    salaryPaid({ status: "Partial", netSalary: 1000, paidAmount: 250 }),
    250,
  );
});
