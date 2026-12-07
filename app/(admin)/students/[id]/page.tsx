import { ClassSection } from "@/components/class-section";
import { ConfiguredSelect } from "@/components/configured-select";
import { inputDate } from "@/lib/dates";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { Class, FeePayment, FeeVoucher, Student } from "@/models";
import { ActionForm } from "@/components/forms";
import { Field, Select } from "@/components/fields";
import { PageTitle, Panel, Table, Pagination } from "@/components/common";
import { dateText, formatMoney, today } from "@/lib/utils";
import { pagination, scalar, validId, type SearchParams } from "@/lib/query";
export default async function StudentDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const { id } = await params;
  const p = await searchParams;
  const { page, skip } = pagination(p);
  const isNew = id === "new";
  const s = isNew ? null : await Student.findById(validId(id)).lean();
  if (!isNew && !s) notFound();
  const classes = await Class.find({
    $or: [{ isActive: true }, ...(s ? [{ _id: s.classId }] : [])],
  })
    .sort({ sortOrder: 1 })
    .lean();
  const tab = scalar(p, "tab") === "payments" ? "payments" : "vouchers";
  const [vouchers, payments, total, hasHistory] = s
    ? await Promise.all([
        tab === "vouchers"
          ? FeeVoucher.find({ studentId: s._id })
              .sort({ issuedAt: -1, _id: -1 })
              .skip(skip)
              .limit(20)
              .lean()
          : [],
        tab === "payments"
          ? FeePayment.find({ studentId: s._id })
              .sort({ paymentDate: -1, _id: -1 })
              .skip(skip)
              .limit(20)
              .lean()
          : [],
        tab === "payments"
          ? FeePayment.countDocuments({ studentId: s._id })
          : FeeVoucher.countDocuments({ studentId: s._id }),
        FeeVoucher.exists({ studentId: s._id }),
      ])
    : [[], [], 0, null];
  return (
    <>
      <PageTitle
        title={s ? s.name : "Add student"}
        subtitle="Student profile and a complete, paginated fee ledger."
      />
      <Panel title="Student details">
        <ActionForm
          operation="student"
          id={s ? String(s._id) : undefined}
          goTo="/students/:id"
        >
          <Field label="Roll number" name="rollNo" value={s?.rollNo} />
          <Field label="Student name" name="name" value={s?.name} />
          <Field
            label="Father's name"
            name="fatherName"
            value={s?.fatherName}
          />
          <ClassSection
            classes={classes.map((c) => ({
              id: String(c._id),
              name: c.name,
              sections: (c.sections ?? []).filter(
                (name) => !(c.inactiveSections ?? []).includes(name),
              ),
            }))}
            classId={s ? String(s.classId) : ""}
            section={s?.section ?? ""}
          />
          <Field
            label="Parent WhatsApp number"
            name="whatsappNumber"
            value={s?.whatsappNumber}
            placeholder="03001234567"
          />
          <Field
            label="Admission date"
            name="admissionDate"
            type="date"
            value={s ? inputDate(s.admissionDate) : today()}
          />
          <Field
            label={
              hasHistory
                ? "Current outstanding dues (ledger managed)"
                : "Opening previous dues"
            }
            name="previousDues"
            type="number"
            step="0.01"
            min="0"
            value={s?.previousDues ?? 0}
            readOnly={!!hasHistory}
          />
          <ConfiguredSelect
            kind="studentStatuses"
            label="Status"
            name="status"
            value={s?.status ?? ""}
          />
        </ActionForm>
      </Panel>
      {s && (
        <Panel title="Fee history">
          <div className="notice">
            Opening debt: {formatMoney(s.openingDues)} · Current outstanding
            balance: <strong>{formatMoney(s.previousDues)}</strong>. Available
            credit: <strong>{formatMoney(s.creditBalance ?? 0)}</strong>.
            Carried-forward voucher balances are not added together.
          </div>
          <div className="quick-links mb-5">
            <Link href={`/students/${id}?tab=vouchers`}>Vouchers</Link>
            <Link href={`/students/${id}?tab=payments`}>Payment receipts</Link>
          </div>
          {tab === "vouchers" ? (
            <Table
              headers={[
                "Voucher",
                "Period",
                "Current charges",
                "Discount",
                "Remaining",
              ]}
              empty={!vouchers.length}
            >
              {vouchers.map((v) => (
                <tr key={String(v._id)}>
                  <td>
                    <Link href={`/fees/${v._id}`}>{v.voucherNo}</Link>
                  </td>
                  <td>
                    {v.billingMonth}/{v.billingYear}
                  </td>
                  <td>{formatMoney(v.currentTotal)}</td>
                  <td>{formatMoney(v.discount)}</td>
                  <td>{formatMoney(v.remainingBalance)}</td>
                </tr>
              ))}
            </Table>
          ) : (
            <Table
              headers={[
                "Receipt",
                "Payment date",
                "Amount",
                "Method",
                "Voucher",
              ]}
              empty={!payments.length}
            >
              {payments.map((v) => (
                <tr key={String(v._id)}>
                  <td>{v.receiptNo}</td>
                  <td>{dateText(v.paymentDate)}</td>
                  <td>{formatMoney(v.amount)}</td>
                  <td>{v.method}</td>
                  <td>
                    <Link href={`/fees/${v.voucherId}`}>View voucher</Link>
                  </td>
                </tr>
              ))}
            </Table>
          )}
          <Pagination
            total={total}
            page={page}
            params={p}
            path={`/students/${id}`}
          />
        </Panel>
      )}
    </>
  );
}
