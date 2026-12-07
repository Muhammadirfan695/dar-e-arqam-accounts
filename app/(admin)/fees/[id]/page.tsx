import { FeePaymentForm } from "@/components/fee-payment-form";
import { configuredOptions } from "@/lib/options";
import { displayStatus } from "@/lib/financial-status";
import { PrintOnLoad } from "@/components/print-on-load";
import { VoucherEdit } from "@/components/voucher-edit";
import { ConfiguredSelect } from "@/components/configured-select";
import { inputDate } from "@/lib/dates";
import { notFound } from "next/navigation";
import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/lib/auth";
import {
  FeeCategory,
  FeeVoucher,
  FeePayment,
  SchoolSettings,
  Student,
} from "@/models";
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
      {p.print === "1" && <PrintOnLoad />}
      <div className="no-print">
        <VoucherEdit
          status={displayStatus(v)}
          method={v.paymentMethod ?? "Cash"}
          statuses={await configuredOptions(
            "financialStatuses",
            displayStatus(v),
          )}
          methods={await configuredOptions(
            "paymentMethods",
            v.paymentMethod ?? "Cash",
          )}
          id={id}
          items={v.items.map((i) => ({
            categoryId: String(i.categoryId),
            amount: i.amount,
          }))}
          categories={(await FeeCategory.find().lean()).map((c) => ({
            id: String(c._id),
            name: c.name,
          }))}
          fine={v.fine ?? 0}
          discount={v.discount}
          dueDate={inputDate(v.dueDate)}
          notes={v.notes ?? ""}
        />
        <PageTitle
          title="Fee voucher"
          subtitle={`${v.voucherNo} · ${displayStatus(v)}`}
        />
        <div className="mb-6">
          <Share
            message={message}
            url={whatsappLink(student.whatsappNumber, message)}
          />
          <DeleteButton entity="voucher" id={id} goTo="/fees" />
        </div>
        {v.remainingBalance > 0 && student.previousDues > 0 ? (
          <div id="payment">
            <Panel title="Update payment">
              <FeePaymentForm
                key={`${v.paidAmount}-${v.netPayable}-${displayStatus(v)}-${v.paymentMethod}`}
                id={id}
                requestId={randomUUID()}
                maximum={Math.min(v.remainingBalance, student.previousDues)}
                paid={v.paidAmount}
                net={v.netPayable}
                status={displayStatus(v)}
                method=""
                statuses={await configuredOptions(
                  "financialStatuses",
                  displayStatus(v),
                )}
                methods={await configuredOptions("paymentMethods")}
              />
            </Panel>
          </div>
        ) : (
          <div id="payment" className="notice">
            No outstanding balance remains to collect. Payment receipts are
            listed below.
          </div>
        )}
      </div>
      <div className="challan-sheet" id="challan">
        {["Campus Copy", "Parent's Copy", "Head Office Copy"].map((copy) => (
          <article className="challan-copy" key={copy}>
            <header>
              <img src="/dare-arqam.jpg" alt="Dar-e-Arqam School" />
              <h2>{school.name}</h2>
              <p>
                {school.address} {school.contactNumber}
              </p>
              {(school.bankName || school.bankAccount) && (
                <p>
                  {school.bankName}
                  <br />
                  A/C # {school.bankAccount}
                </p>
              )}
            </header>
            <p>
              <strong>Roll No:</strong> {v.studentSnapshot!.rollNo}
            </p>
            <p>
              <strong>Name:</strong> {v.studentSnapshot!.name}
            </p>
            <p>
              <strong>Class & section:</strong> {v.studentSnapshot!.className}{" "}
              {v.studentSnapshot!.section || ""}
            </p>
            <p>
              <strong>Due Date:</strong> {dateText(v.dueDate)}
            </p>
            <p>
              <strong>Fee For:</strong>{" "}
              {new Date(
                Date.UTC(v.billingYear, v.billingMonth - 1, 1),
              ).toLocaleDateString("en-GB", {
                month: "short",
                year: "numeric",
                timeZone: "UTC",
              })}
            </p>
            <p className="challan-number">{v.voucherNo}</p>
            <table>
              <thead>
                <tr>
                  <th>Description</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {v.items.map((item, i) => (
                  <tr key={i}>
                    <td>{item.categoryName}</td>
                    <td>{formatMoney(item.amount)}</td>
                  </tr>
                ))}
                {[
                  ["Pending / Previous Dues", v.previousDues],
                  ["Sub-Total", v.currentTotal + v.previousDues],
                  ["Fine (If Any)", v.fine ?? 0],
                  ["Discount", v.discount],
                  ["Advance Adj.", v.creditApplied ?? 0],
                  ["Total / Net Payable", v.netPayable],
                  ["Paid Amount / Settled", v.paidAmount],
                  ["Remaining Dues", v.remainingBalance],
                ].map(([label, value]) => (
                  <tr key={String(label)}>
                    <td>{label}</td>
                    <td>{formatMoney(Number(value))}</td>
                  </tr>
                ))}
                <tr>
                  <td>Payment Status</td>
                  <td>{displayStatus(v)}</td>
                </tr>
                <tr>
                  <td>Payment method</td>
                  <td>{v.paymentMethod ?? "Cash"}</td>
                </tr>
              </tbody>
            </table>
            <footer>
              <div>
                <strong>{copy}</strong>
                <span>
                  ________________
                  <br />
                  Admin Officer
                </span>
              </div>
              <p>
                {school.challanNote ??
                  "Note: The Challan must be paid within due date."}
              </p>
              {v.notes && <p>{v.notes}</p>}
              <small>
                Settled amounts include receipts against carried-forward dues.
              </small>
            </footer>
          </article>
        ))}
      </div>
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
