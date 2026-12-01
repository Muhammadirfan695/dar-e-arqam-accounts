import { notFound } from "next/navigation";
import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/lib/auth";
import { FeeVoucher, FeePayment, SchoolSettings, Student } from "@/models";
import {
  Banner,
  PageTitle,
  Panel,
  Table,
  Pagination,
} from "@/components/common";
import { ActionForm, DeleteButton } from "@/components/forms";
import { Field, Notes, Select } from "@/components/fields";
import { Share } from "@/components/share";
import { dateText, formatMoney } from "@/lib/utils";
import { feeMessage, whatsappLink } from "@/lib/whatsapp";
import { pagination, validId, type SearchParams } from "@/lib/query";
export default async function VoucherDetail({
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
  const v = await FeeVoucher.findById(validId(id)).lean();
  if (!v || !v.studentSnapshot) notFound();
  const [student, school, payments, total] = await Promise.all([
    Student.findById(v.studentId).lean(),
    SchoolSettings.findOne().lean(),
    FeePayment.find({ voucherId: v._id })
      .sort({ paymentDate: -1, _id: -1 })
      .skip(skip)
      .limit(20)
      .lean(),
    FeePayment.countDocuments({ voucherId: v._id }),
  ]);
  if (!student || !school) notFound();
  const message = feeMessage(school.name, {
    ...v,
    studentSnapshot: v.studentSnapshot,
  });
  return (
    <>
      <div className="no-print">
        <PageTitle
          title="Fee voucher"
          subtitle={`${v.voucherNo} · ${v.status}`}
        />
        <div className="mb-6">
          <Share
            message={message}
            url={whatsappLink(student.whatsappNumber, message)}
          />
          <DeleteButton entity="voucher" id={id} goTo="/fees" />
        </div>
        {v.remainingBalance > 0 && student.previousDues > 0 && (
          <Panel title="Record payment">
            <ActionForm
              operation="payment"
              key={`${v.paidAmount}`}
              label="Save payment"
            >
              <input type="hidden" name="voucherId" value={id} />
              <input type="hidden" name="idempotencyKey" value={randomUUID()} />
              <Field
                label="Amount received (PKR)"
                name="amount"
                type="number"
                min="0.01"
                max={Math.min(v.remainingBalance, student.previousDues)}
                step="0.01"
                value={Math.min(v.remainingBalance, student.previousDues)}
              />
              <Select
                label="Payment method"
                name="method"
                value="Cash"
                options={["Cash", "Bank", "Other"].map((v) => ({
                  value: v,
                  label: v,
                }))}
              />
              <Notes />
              <p className="notice col-span-full">
                Current student dues: {formatMoney(student.previousDues)}. The
                payment date is recorded automatically.
              </p>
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
        <h1>Fee Voucher / Receipt</h1>
        <div className="grid grid-cols-2 gap-3 mb-6 text-sm">
          <p>
            Student: <strong>{v.studentSnapshot.name}</strong>
          </p>
          <p>Father: {v.studentSnapshot.fatherName}</p>
          <p>Roll no: {v.studentSnapshot.rollNo}</p>
          <p>Class: {v.studentSnapshot.className}</p>
          <p>
            Billing: {v.billingMonth}/{v.billingYear}
          </p>
          <p>Due date: {dateText(v.dueDate)}</p>
          <p className="col-span-2">Voucher: {v.voucherNo}</p>
        </div>
        <Table headers={["Fee category", "Amount"]}>
          {v.items.map((item, i) => (
            <tr key={i}>
              <td>{item.categoryName}</td>
              <td>{formatMoney(item.amount)}</td>
            </tr>
          ))}
        </Table>
        <div className="receipt-summary">
          {[
            ["Current charges", v.currentTotal],
            ["Previous dues", v.previousDues],
            ["Credit applied", v.creditApplied ?? 0],
            ["Discount", v.discount],
            ["Total payable", v.netPayable],
            ["Paid / settled", v.paidAmount],
            ["Remaining dues", v.remainingBalance],
          ].map(([label, value]) => (
            <div
              className={label === "Remaining dues" ? "balance" : ""}
              key={String(label)}
            >
              <span>{label}</span>
              <strong>{formatMoney(Number(value))}</strong>
            </div>
          ))}
        </div>
        {v.notes && <p className="mt-5 text-sm">{v.notes}</p>}
        <p className="mt-8 text-xs text-slate-500">
          Status: {v.status}. Paid / settled includes later payments against
          carried-forward dues. Refer to the student ledger for dated receipts.
        </p>
      </article>
      <div className="no-print mt-6">
        <Panel title="Receipts recorded against this voucher">
          <Table
            headers={["Receipt", "Date", "Amount", "Method"]}
            empty={!payments.length}
          >
            {payments.map((r) => (
              <tr key={String(r._id)}>
                <td>{r.receiptNo}</td>
                <td>{dateText(r.paymentDate)}</td>
                <td>{formatMoney(r.amount)}</td>
                <td>{r.method}</td>
              </tr>
            ))}
          </Table>
          <Pagination
            total={total}
            page={page}
            params={p}
            path={`/fees/${id}`}
          />
        </Panel>
      </div>
    </>
  );
}
