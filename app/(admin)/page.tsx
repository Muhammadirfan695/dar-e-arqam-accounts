import { salaryPaidExpression } from "@/lib/financial-status";
import { StudentCounts } from "@/components/student-counts";
import { schoolMonthRange } from "@/lib/dates";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { FeePayment, SalaryRecord, Expense, Student } from "@/models";
import { NewLink, PageTitle, Panel, Table } from "@/components/common";
import { dateText, formatMoney, today } from "@/lib/utils";
import { scalar, type SearchParams } from "@/lib/query";
export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const p = await searchParams;
  const value = scalar(p, "month") || today().slice(0, 7);
  const all = value === "all";
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
    ? value
    : today().slice(0, 7);
  const year = Number(month.slice(0, 4)),
    monthNumber = Number(month.slice(5));
  const { start, end } = schoolMonthRange(year, monthNumber);
  const dayStart = new Date(`${today()}T00:00:00+05:00`);
  const dayEnd = new Date(dayStart.getTime() + 86400000);
  const range = { $gte: start, $lt: end };
  const [fees, salaries, expenses, dues, todayFees, recent, studentCount] =
    await Promise.all([
      FeePayment.aggregate<{ total: number }>([
        { $match: all ? {} : { paymentDate: range } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),
      SalaryRecord.aggregate<{ total: number }>([
        { $match: { ...(all ? {} : { paymentDate: range }) } },
        { $group: { _id: null, total: { $sum: salaryPaidExpression } } },
      ]),
      Expense.aggregate<{ total: number }>([
        {
          $match: {
            status: { $in: ["Paid", null] },
            ...(all ? {} : { date: range }),
          },
        },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),
      Student.aggregate<{ total: number }>([
        { $group: { _id: null, total: { $sum: "$previousDues" } } },
      ]),
      FeePayment.aggregate<{ total: number }>([
        { $match: { paymentDate: { $gte: dayStart, $lt: dayEnd } } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),
      FeePayment.find(all ? {} : { paymentDate: range })
        .sort({ paymentDate: -1, _id: -1 })
        .limit(8)
        .lean(),
      Student.countDocuments({ status: "Active" }),
    ]);
  const income = fees[0]?.total ?? 0,
    payroll = salaries[0]?.total ?? 0,
    spending = expenses[0]?.total ?? 0;
  const students = await Student.find({
    _id: { $in: recent.map((r) => r.studentId) },
  })
    .select("name rollNo")
    .lean();
  const chartStart = schoolMonthRange(year, monthNumber - 5).start;
  const [incomeMonths, expenseMonths, salaryMonths] = await Promise.all([
    FeePayment.aggregate<{ _id: string; total: number }>([
      { $match: { paymentDate: { $gte: chartStart, $lt: end } } },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m",
              date: "$paymentDate",
              timezone: "Asia/Karachi",
            },
          },
          total: { $sum: "$amount" },
        },
      },
    ]),
    Expense.aggregate<{ _id: string; total: number }>([
      {
        $match: {
          status: { $in: ["Paid", null] },
          date: { $gte: chartStart, $lt: end },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m",
              date: "$date",
              timezone: "Asia/Karachi",
            },
          },
          total: { $sum: "$amount" },
        },
      },
    ]),
    SalaryRecord.aggregate<{ _id: string; total: number }>([
      {
        $match: { paymentDate: { $gte: chartStart, $lt: end } },
      },
      {
        $group: {
          _id: {
            $dateToString: {
              format: "%Y-%m",
              date: "$paymentDate",
              timezone: "Asia/Karachi",
            },
          },
          total: { $sum: salaryPaidExpression },
        },
      },
    ]),
  ]);
  const chart = Array.from({ length: 6 }, (_, i) => {
    const d = schoolMonthRange(year, monthNumber - 5 + i).start;
    const key = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Karachi",
      year: "numeric",
      month: "2-digit",
    })
      .format(d)
      .slice(0, 7);
    return {
      label: key,
      income: incomeMonths.find((v) => v._id === key)?.total ?? 0,
      out:
        (expenseMonths.find((v) => v._id === key)?.total ?? 0) +
        (salaryMonths.find((v) => v._id === key)?.total ?? 0),
    };
  });
  const max = Math.max(1, ...chart.flatMap((c) => [c.income, c.out]));
  return (
    <>
      <StudentCounts />
      <PageTitle
        title="School overview"
        subtitle={`A clear picture of your school’s finances. ${studentCount} active students.`}
        action={
          <form className="flex gap-2" action="/">
            <input
              aria-label="Reporting month"
              className="control"
              type="month"
              name="month"
              defaultValue={month}
            />
            <button className="control" type="submit">
              Apply
            </button>
            <Link className="control" href="/?month=all">
              Overall
            </Link>
          </form>
        }
      />
      <div className="stat-grid">
        {[
          [
            all ? "Overall fee collected" : "Monthly fee collected",
            income,
            "Based on dated receipts",
          ],
          [
            "Today’s collection",
            todayFees[0]?.total ?? 0,
            "Asia/Karachi school day",
          ],
          [
            "Pending student dues",
            dues[0]?.total ?? 0,
            "Current balance · all students",
          ],
          [
            "Teacher salaries paid",
            payroll,
            all ? "Overall" : "Selected month",
          ],
          ["School expenses", spending, all ? "Overall" : "Selected month"],
          [
            "Net balance / cash in hand",
            income - payroll - spending,
            "Fees − salaries − expenses",
          ],
        ].map(([label, value, hint], i) => (
          <section
            className={`stat ${i === 5 ? "featured" : ""}`}
            key={String(label)}
          >
            <p>{label}</p>
            <strong>{formatMoney(Number(value))}</strong>
            <small>{hint}</small>
          </section>
        ))}
      </div>
      <div className="quick-links mb-6">
        <NewLink href="/fees/new">Generate voucher</NewLink>
        <NewLink href="/students/new">Add student</NewLink>
        <NewLink href="/expenses">Add expense</NewLink>
      </div>
      <Panel title="Income vs expenses · six-month view">
        <p className="text-sm text-slate-500">
          Green: fee receipts · Gold: salaries + expenses
        </p>
        <div className="chart-bars">
          {chart.map((c) => (
            <div className="chart-col" key={c.label}>
              <div className="flex items-end justify-center gap-2 w-full h-full">
                <div
                  className="chart-bar"
                  title={`${c.label} income: ${formatMoney(c.income)}`}
                  style={{ height: `${(c.income / max) * 100}%` }}
                />
                <div
                  className="chart-bar out"
                  title={`${c.label} outflow: ${formatMoney(c.out)}`}
                  style={{ height: `${(c.out / max) * 100}%` }}
                />
              </div>
              <span>{c.label.slice(5)}</span>
            </div>
          ))}
        </div>
        <details className="mt-4">
          <summary>View chart values</summary>
          <Table headers={["Month", "Income", "Outflow"]}>
            {chart.map((c) => (
              <tr key={c.label}>
                <td>{c.label}</td>
                <td>{formatMoney(c.income)}</td>
                <td>{formatMoney(c.out)}</td>
              </tr>
            ))}
          </Table>
        </details>
      </Panel>
      <Panel title="Recent fee payments">
        <Table
          headers={["Student", "Date", "Method", "Amount", "Voucher"]}
          empty={!recent.length}
        >
          {recent.map((r) => (
            <tr key={String(r._id)}>
              <td>
                {students.find((s) => String(s._id) === String(r.studentId))
                  ?.name ?? "Student"}
              </td>
              <td>{dateText(r.paymentDate)}</td>
              <td>{r.method}</td>
              <td>{formatMoney(r.amount)}</td>
              <td>
                <Link href={`/fees/${r.voucherId}`}>View receipt</Link>
              </td>
            </tr>
          ))}
        </Table>
      </Panel>
    </>
  );
}
