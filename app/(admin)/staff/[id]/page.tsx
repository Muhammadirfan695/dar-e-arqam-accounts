import { inputDate } from "@/lib/dates";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { Staff } from "@/models";
import { PageTitle, Panel } from "@/components/common";
import { ActionForm } from "@/components/forms";
import { Field, Select } from "@/components/fields";
import { today } from "@/lib/utils";
import { validId } from "@/lib/query";
export default async function StaffEdit({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const d = id === "new" ? null : await Staff.findById(validId(id)).lean();
  if (id !== "new" && !d) notFound();
  return (
    <>
      <PageTitle
        title={d ? `Edit ${d.name}` : "Add staff member"}
        subtitle="Keep salary and contact details up to date."
      />
      <Panel>
        <ActionForm
          operation="staff"
          id={d ? String(d._id) : undefined}
          goTo="/staff"
        >
          <Field label="Name" name="name" value={d?.name} />
          <Field
            label="Designation"
            name="designation"
            value={d?.designation}
          />
          <Field
            label="WhatsApp number"
            name="whatsappNumber"
            value={d?.whatsappNumber}
            placeholder="03001234567"
          />
          <Field
            label="Base salary (PKR)"
            name="baseSalary"
            type="number"
            step="0.01"
            min="0"
            value={d?.baseSalary ?? 0}
          />
          <Field
            label="Joining date"
            name="joiningDate"
            type="date"
            value={d ? inputDate(d.joiningDate) : today()}
          />
          <Select
            name="status"
            label="Status"
            value={d?.status ?? "Active"}
            options={["Active", "Inactive"].map((v) => ({
              value: v,
              label: v,
            }))}
          />
        </ActionForm>
      </Panel>
    </>
  );
}
