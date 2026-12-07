import {
  Student,
  Staff,
  FeeVoucher,
  FeePayment,
  SalaryRecord,
  Expense,
  SchoolSettings,
} from "@/models";
import { resolveOptions, type OptionKind } from "./option-values";
export {
  defaults,
  resolveOptions,
  optionTitles,
  type OptionKind,
} from "./option-values";
export async function configuredOptions(
  kind: OptionKind,
  current = "",
  includeInactive = false,
) {
  const settings = await SchoolSettings.findOne().lean();
  const names = resolveOptions(settings, kind)
    .filter((o) => includeInactive || o.isActive)
    .map((o) => o.name);
  const history = includeInactive ? await historicalOptions(kind) : [];
  return [
    ...new Set([...names, ...history, ...(current ? [current] : [])]),
  ].map((value) => ({ value, label: value }));
}
export class ConfiguredOptionError extends Error {}
export async function assertConfigured(
  kind: OptionKind,
  value: string,
  current = "",
  session?: import("mongoose").ClientSession,
) {
  if (value === current && current) return;
  const settings = await SchoolSettings.findOne()
    .session(session ?? null)
    .lean();
  if (
    !resolveOptions(settings, kind).some((o) => o.name === value && o.isActive)
  )
    throw new ConfiguredOptionError(
      "Choose an enabled " + kind + " value from Settings.",
    );
}

async function historicalOptions(kind: OptionKind): Promise<string[]> {
  const values =
    kind === "studentStatuses"
      ? await Student.distinct("status")
      : kind === "staffStatuses"
        ? await Staff.distinct("status")
        : kind === "expenseStatuses"
          ? await Expense.distinct("status")
          : kind === "financialStatuses"
            ? (
                await Promise.all([
                  FeeVoucher.distinct("statusLabel"),
                  FeeVoucher.distinct("status"),
                  SalaryRecord.distinct("statusLabel"),
                  SalaryRecord.distinct("status"),
                ])
              ).flat()
            : (
                await Promise.all([
                  FeeVoucher.distinct("paymentMethod"),
                  SalaryRecord.distinct("paymentMethod"),
                  Expense.distinct("paymentMethod"),
                  FeePayment.distinct("method"),
                ])
              ).flat();
  return values.filter(
    (value): value is string => typeof value === "string" && value.length > 0,
  );
}
