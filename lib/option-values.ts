export const defaults = {
  studentStatuses: ["Active", "Left", "Free / Scholarship", "Suspended"],
  staffStatuses: ["Active", "Inactive", "On Leave"],
  paymentMethods: ["Cash", "Bank Transfer", "JazzCash", "Easypaisa", "Cheque"],
  financialStatuses: ["Unpaid", "Partial", "Paid"],
  expenseStatuses: ["Paid", "Pending"],
};
export type OptionKind = keyof typeof defaults;
export type DropdownOption = { name: string; isActive: boolean };
export const optionTitles: Record<OptionKind, string> = {
  studentStatuses: "Student statuses",
  staffStatuses: "Staff statuses",
  paymentMethods: "Payment methods",
  financialStatuses: "Fee & salary statuses",
  expenseStatuses: "Expense statuses",
};
export function resolveOptions(
  settings:
    | (Partial<Record<OptionKind, DropdownOption[]>> & {
        dropdownDefaultsVersion?: number;
      })
    | null,
  kind: OptionKind,
): DropdownOption[] {
  const stored = settings?.[kind];
  if (!stored) return defaults[kind].map((name) => ({ name, isActive: true }));
  const list = stored.map((o) => ({
    name: o.name,
    isActive: o.isActive !== false,
  }));
  // Seed newly requested choices once, preserving disabled values. After the first
  // settings edit, removed/renamed defaults must never silently reappear.
  if ((settings?.dropdownDefaultsVersion ?? 0) < 1)
    for (const name of defaults[kind])
      if (!list.some((o) => o.name.toLowerCase() === name.toLowerCase()))
        list.push({ name, isActive: true });
  return list;
}
