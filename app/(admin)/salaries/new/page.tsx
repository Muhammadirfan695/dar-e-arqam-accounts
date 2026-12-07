import { configuredOptions } from "@/lib/options";
import { requireAdmin } from "@/lib/auth";
import { PageTitle, Panel } from "@/components/common";
import { SalaryForm } from "@/components/financial-forms";
export default async function NewSalary() {
  await requireAdmin();
  return (
    <>
      <PageTitle
        title="Generate monthly salary"
        subtitle="Base salary is taken from the selected staff member’s current profile."
      />
      <Panel>
        <SalaryForm
          statuses={await configuredOptions("financialStatuses")}
          methods={await configuredOptions("paymentMethods")}
        />
      </Panel>
    </>
  );
}
