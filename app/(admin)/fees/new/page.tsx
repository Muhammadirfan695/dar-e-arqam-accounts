import { requireAdmin } from "@/lib/auth";
import { FeeCategory, SchoolSettings } from "@/models";
import { PageTitle, Panel } from "@/components/common";
import { VoucherForm } from "@/components/financial-forms";
export default async function NewVoucher() {
  await requireAdmin();
  const [categories, school] = await Promise.all([
    FeeCategory.find({ isActive: true }).sort({ name: 1 }).lean(),
    SchoolSettings.findOne().lean(),
  ]);
  return (
    <>
      <PageTitle
        title="Generate fee voucher"
        subtitle="Choose a student and build an itemized monthly voucher."
      />
      <Panel>
        <VoucherForm
          categories={categories.map((c) => ({
            id: String(c._id),
            name: c.name,
            amount: c.defaultAmount,
          }))}
          monthlyCategory={
            school?.monthlyFeeCategoryId
              ? String(school.monthlyFeeCategoryId)
              : ""
          }
        />
      </Panel>
    </>
  );
}
