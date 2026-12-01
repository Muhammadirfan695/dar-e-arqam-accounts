export const deleteMessages = {
  student:
    "Deleting this student will permanently delete all their fee vouchers, payments, and book issue/return records. Stock totals will be recalculated.",
  voucher:
    "Deleting this fee voucher will permanently delete its payments and linked book issues. Later voucher balances and student dues/credit will be recalculated.",
  staff:
    "Deleting this staff member will permanently delete all their salary records, including paid salaries.",
  salary:
    "This salary record will be permanently deleted, including its payment record. Dashboard totals will change.",
  expense:
    "This expense and its linked inventory purchase records will be permanently deleted. Stock totals will be reconciled; existing student fee charges remain.",
  book: "Deleting this inventory item will permanently delete its stock movements and linked purchase expenses. Existing student fee vouchers remain.",
  class:
    "Deleting this class will permanently delete its students, their fee vouchers/payments/book records, and class-linked inventory items and purchase expenses.",
  feeCategory:
    "Deleting this fee category will permanently delete every voucher containing it (including other items on those vouchers), their payments and linked book issues. Category mappings and student balances will be updated.",
  expenseCategory:
    "Deleting this expense category will permanently delete all its expenses and linked inventory purchase records. Stock totals will be reconciled.",
} as const;
export type DeleteEntity = keyof typeof deleteMessages;
