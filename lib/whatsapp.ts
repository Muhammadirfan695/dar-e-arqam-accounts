import { displayStatus, salaryPaid } from "./financial-status";
import { normalizeWhatsAppNumber, isWhatsAppNumber } from "./phone";
import { formatMoney } from "./utils";
export function whatsappLink(number: string, message: string) {
  const normalized = normalizeWhatsAppNumber(number);
  if (!isWhatsAppNumber(normalized)) throw new Error("Invalid WhatsApp number");
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}
type FeeMessage = {
  voucherNo: string;
  studentSnapshot: {
    name: string;
    fatherName: string;
    rollNo: string;
    className: string;
    section?: string;
  };
  billingMonth: number;
  billingYear: number;
  items: { categoryName: string; amount: number }[];
  previousDues: number;
  fine?: number;
  dueDate?: Date;
  status?: string;
  statusLabel?: string;
  paymentMethod?: string;
  creditApplied?: number;
  discount: number;
  netPayable: number;
  paidAmount: number;
  remainingBalance: number;
};
export function feeMessage(school: string, voucher: FeeMessage) {
  const s = voucher.studentSnapshot;
  return [
    `*${school}*`,
    "FEE VOUCHER",
    voucher.voucherNo,
    `Student: ${s.name}`,
    `Father: ${s.fatherName}`,
    `Roll No: ${s.rollNo} | Class: ${s.className} ${s.section ?? ""}`,
    `Billing: ${voucher.billingMonth}/${voucher.billingYear}`,
    "",
    ...voucher.items.map((i) => `${i.categoryName}: ${formatMoney(i.amount)}`),
    `Previous dues: ${formatMoney(voucher.previousDues)}`,
    `Credit applied: ${formatMoney(voucher.creditApplied ?? 0)}`,
    `Payment method: ${voucher.paymentMethod ?? "Cash"}`,
    `Fine: ${formatMoney(voucher.fine ?? 0)}`,
    ...(voucher.status
      ? [
          `Status: ${displayStatus({ ...voucher, status: voucher.status ?? "Unpaid" })}`,
        ]
      : []),
    ...(voucher.dueDate
      ? [
          `Due date: ${voucher.dueDate.toLocaleDateString("en-GB", { timeZone: "Asia/Karachi" })}`,
        ]
      : []),
    `Discount: ${formatMoney(voucher.discount)}`,
    `Total payable: ${formatMoney(voucher.netPayable)}`,
    `Paid / settled: ${formatMoney(voucher.paidAmount)}`,
    `*Remaining dues: ${formatMoney(voucher.remainingBalance)}*`,
    "Thank you for your cooperation.",
  ].join("\n");
}
type SalaryMessage = {
  staffSnapshot: { name: string; designation: string };
  billingMonth: number;
  billingYear: number;
  baseSalary: number;
  bonus: number;
  deductions: number;
  netSalary: number;
  status: string;
  statusLabel?: string;
  paidAmount?: number | null;
  paymentMethod?: string;
};
export function salaryMessage(school: string, salary: SalaryMessage) {
  return [
    `*${school}*`,
    "SALARY SLIP",
    `Teacher: ${salary.staffSnapshot.name}`,
    `Designation: ${salary.staffSnapshot.designation}`,
    `Month: ${salary.billingMonth}/${salary.billingYear}`,
    `Base salary: ${formatMoney(salary.baseSalary)}`,
    `Bonus: ${formatMoney(salary.bonus)}`,
    `Deductions: ${formatMoney(salary.deductions)}`,
    `Net salary: ${formatMoney(salary.netSalary)}`,
    `Net salary paid: ${formatMoney(salaryPaid(salary))}`,
    `Status: ${displayStatus(salary)}`,
    `Payment method: ${salary.paymentMethod ?? "Cash"}`,
  ].join("\n");
}
