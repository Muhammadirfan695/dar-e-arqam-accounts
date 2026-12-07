export class FinancialStatusError extends Error {}
export const standardStatuses = ["Unpaid", "Partial", "Paid"];
export function displayStatus(record: {
  status: string;
  statusLabel?: string;
}) {
  return record.statusLabel || record.status;
}
export function statusFilter(value: string) {
  return value
    ? {
        $and: [
          {
            $or: [
              { statusLabel: value },
              {
                $and: [{ statusLabel: { $in: ["", null] } }, { status: value }],
              },
            ],
          },
        ],
      }
    : {};
}
export function salaryPaid(record: {
  paidAmount?: number | null;
  status: string;
  netSalary: number;
}) {
  return record.paidAmount ?? (record.status === "Paid" ? record.netSalary : 0);
}
export function labelForStatus(
  selected: string | undefined,
  calculated: string,
) {
  if (!selected) return "";
  if (standardStatuses.includes(selected)) {
    if (selected !== calculated)
      throw new FinancialStatusError(
        `Selected ${selected} does not match the payment amount (${calculated}). Update the amount received/paid first.`,
      );
    return "";
  }
  return selected;
}
export const salaryPaidExpression = {
  $ifNull: [
    "$paidAmount",
    { $cond: [{ $eq: ["$status", "Paid"] }, "$netSalary", 0] },
  ],
};
