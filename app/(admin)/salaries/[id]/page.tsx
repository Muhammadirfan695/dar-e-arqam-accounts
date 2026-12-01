import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { SalaryRecord, SchoolSettings, Staff } from "@/models";
import { Banner, PageTitle, Panel, Table } from "@/components/common";
import { ActionForm, DeleteButton } from "@/components/forms";
import { Field } from "@/components/fields";
import { Share } from "@/components/share";
import { dateText, formatMoney, today } from "@/lib/utils";
import { salaryMessage, whatsappLink } from "@/lib/whatsapp";
import { validId } from "@/lib/query";
export default async function SalaryDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const s = await SalaryRecord.findById(validId(id)).lean();
  if (!s || !s.staffSnapshot) notFound();
  const [staff, school] = await Promise.all([
    Staff.findById(s.staffId).lean(),
    SchoolSettings.findOne().lean(),
  ]);
  if (!staff || !school) notFound();
  const message = salaryMessage(school.name, {
    ...s,
    staffSnapshot: s.staffSnapshot,
  });
  return (
    <>
      <div className="no-print">
        <PageTitle
          title="Salary slip"
          subtitle={`${s.staffSnapshot.name} · ${s.billingMonth}/${s.billingYear}`}
        />
        <div className="mb-6">
          <Share
            salary
            message={message}
            url={whatsappLink(staff.whatsappNumber, message)}
          />
          <DeleteButton entity="salary" id={id} goTo="/salaries" />
        </div>
        {s.status === "Unpaid" && (
          <Panel title="Mark salary paid">
            <ActionForm
              operation="paySalary"
              id={id}
              label="Record salary payment"
            >
              <Field
                label="Payment date"
                name="paymentDate"
                type="date"
                value={today()}
                max={today()}
              />
            </ActionForm>
          </Panel>
        )}
      </div>
      <article className="print-sheet">
        <Banner />
        <div className="text-center mt-3">
          <strong>{school.name}</strong>
          <p className="text-sm">
            {school.address} · {school.contactNumber}
          </p>
        </div>
        <h1>Monthly Salary Slip</h1>
        <div className="grid grid-cols-2 gap-4 text-sm mb-8">
          <p>
            Teacher: <strong>{s.staffSnapshot.name}</strong>
          </p>
          <p>Designation: {s.staffSnapshot.designation}</p>
          <p>
            Month: {s.billingMonth}/{s.billingYear}
          </p>
          <p>Status: {s.status}</p>
          <p>
            Payment date: {s.paymentDate ? dateText(s.paymentDate) : "Not paid"}
          </p>
        </div>
        <Table headers={["Description", "Amount"]}>
          {[
            ["Base salary", s.baseSalary],
            ["Bonus", s.bonus],
            ["Deductions", s.deductions],
            ["Net salary", s.netSalary],
            ["Amount paid", s.status === "Paid" ? s.netSalary : 0],
          ].map(([label, value]) => (
            <tr key={String(label)}>
              <td>{label}</td>
              <td>{formatMoney(Number(value))}</td>
            </tr>
          ))}
        </Table>
        {s.notes && <p className="mt-6">{s.notes}</p>}
        <div className="mt-16 flex justify-between text-sm">
          <span>Authorized signature: __________________</span>
          <span>Staff signature: __________________</span>
        </div>
      </article>
    </>
  );
}
