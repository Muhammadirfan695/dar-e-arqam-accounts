import { OptionManager } from "@/components/option-manager";
import {
  defaults,
  resolveOptions,
  optionTitles,
  type OptionKind,
} from "@/lib/options";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { Class, FeeCategory, ExpenseCategory, SchoolSettings } from "@/models";
import { ActionForm, DeleteButton } from "@/components/forms";
import { Field, Select, Notes, activeOptions } from "@/components/fields";
import {
  Badge,
  PageTitle,
  Panel,
  Table,
  Pagination,
} from "@/components/common";
import { Filters } from "@/components/filters";
import { changePassword } from "@/actions/auth";
import {
  pagination,
  regexSearch,
  scalar,
  type SearchParams,
} from "@/lib/query";
import { objectId } from "@/lib/validation";
import { formatMoney } from "@/lib/utils";
export default async function Settings({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  await requireAdmin();
  const p = await searchParams;
  const { page, skip } = pagination(p);
  const tab = ["classes", "fees", "expenses"].includes(scalar(p, "tab"))
    ? scalar(p, "tab")
    : "classes";
  const r = regexSearch(p);
  const filter = r ? { name: r } : {};
  const [school, activeFees] = await Promise.all([
    SchoolSettings.findOne().lean(),
    FeeCategory.find({ isActive: true }).sort({ name: 1 }).lean(),
  ]);
  const [docs, total] =
    tab === "classes"
      ? await Promise.all([
          Class.find(filter)
            .sort({ sortOrder: 1, _id: 1 })
            .skip(skip)
            .limit(20)
            .lean(),
          Class.countDocuments(filter),
        ])
      : tab === "fees"
        ? await Promise.all([
            FeeCategory.find(filter)
              .sort({ name: 1, _id: 1 })
              .skip(skip)
              .limit(20)
              .lean(),
            FeeCategory.countDocuments(filter),
          ])
        : await Promise.all([
            ExpenseCategory.find(filter)
              .sort({ name: 1, _id: 1 })
              .skip(skip)
              .limit(20)
              .lean(),
            ExpenseCategory.countDocuments(filter),
          ]);
  const edit = scalar(p, "edit");
  const d = objectId.safeParse(edit).success
    ? tab === "classes"
      ? await Class.findById(edit).lean()
      : tab === "fees"
        ? await FeeCategory.findById(edit).lean()
        : await ExpenseCategory.findById(edit).lean()
    : null;
  const entity =
    tab === "classes"
      ? "class"
      : tab === "fees"
        ? "feeCategory"
        : "expenseCategory";
  return (
    <>
      <PageTitle
        title="School settings"
        subtitle="Your school details, account security and fully editable categories."
      />
      <Panel title="School information">
        <ActionForm operation="settings">
          <Field label="School name" name="name" value={school?.name} />
          <Field
            label="Contact number"
            name="contactNumber"
            value={school?.contactNumber}
            required={false}
          />
          <Notes name="address" label="Address" value={school?.address} />
          <Field
            label="Bank name"
            name="bankName"
            value={school?.bankName}
            required={false}
          />
          <Field
            label="Bank account #"
            name="bankAccount"
            value={school?.bankAccount}
            required={false}
          />
          <Notes
            label="Due date / late fee note"
            name="challanNote"
            value={
              school?.challanNote ??
              "Note: The Challan must be paid within due date."
            }
          />
          <Select
            label="Monthly fee category (uses class fee)"
            name="monthlyFeeCategoryId"
            value={
              school?.monthlyFeeCategoryId
                ? String(school.monthlyFeeCategoryId)
                : ""
            }
            required={false}
            options={activeFees.map((c) => ({
              value: String(c._id),
              label: c.name,
            }))}
          />
          <Select
            label="Books payment category"
            name="booksFeeCategoryId"
            value={
              school?.booksFeeCategoryId
                ? String(school.booksFeeCategoryId)
                : ""
            }
            required={false}
            options={activeFees.map((c) => ({
              value: String(c._id),
              label: c.name,
            }))}
          />
          <p className="muted col-span-full">
            Your school’s supplied banner is used throughout the application and
            printed documents.
          </p>
        </ActionForm>
      </Panel>
      <Panel title="Statuses & payment methods">
        <p className="muted mb-4">
          Add, rename, enable, disable, or delete dropdown choices. Custom fee
          and salary statuses are labels; paid amounts still determine balances.
        </p>
        {(Object.keys(defaults) as OptionKind[]).map((kind) => (
          <details key={kind} className="mb-4">
            <summary>{optionTitles[kind]}</summary>
            <div className="mt-4">
              <OptionManager
                kind={kind}
                options={resolveOptions(school, kind)}
              />
            </div>
          </details>
        ))}
      </Panel>
      <Panel title="Classes & categories">
        <div className="quick-links mb-6">
          {[
            ["classes", "Classes"],
            ["fees", "Fee categories"],
            ["expenses", "Expense categories"],
          ].map(([key, label]) => (
            <Link
              key={key}
              className={
                tab === key ? "font-bold text-emerald-800" : "text-slate-500"
              }
              href={`/settings?tab=${key}`}
            >
              {label}
            </Link>
          ))}
        </div>
        <Filters />
        <Table
          headers={["Name", "Default amount", "Status", "Actions"]}
          empty={!docs.length}
        >
          {docs.map((c) => (
            <tr key={String(c._id)}>
              <td>{c.name}</td>
              <td>
                {"defaultMonthlyFee" in c
                  ? formatMoney(Number(c.defaultMonthlyFee ?? 0))
                  : "defaultAmount" in c
                    ? formatMoney(Number(c.defaultAmount))
                    : "—"}
              </td>
              <td>
                <Badge value={c.isActive ? "Active" : "Inactive"} />
              </td>
              <td>
                <Link href={`/settings?tab=${tab}&edit=${c._id}#category-form`}>
                  Edit
                </Link>
                <DeleteButton entity={entity} id={String(c._id)} />
              </td>
            </tr>
          ))}
        </Table>
        <Pagination total={total} page={page} params={p} path="/settings" />
        <div className="mt-8 border-t border-slate-100 pt-6" id="category-form">
          <h2>
            {d
              ? `Edit ${d.name}`
              : `Add ${tab === "classes" ? "class" : "category"}`}
          </h2>
          <ActionForm
            key={`${entity}-${edit}`}
            operation={entity}
            id={d ? String(d._id) : undefined}
            goTo={`/settings?tab=${tab}`}
          >
            <Field label="Name" name="name" value={d?.name} />
            <Select
              label="Status"
              name="isActive"
              value={String(d?.isActive ?? true)}
              options={activeOptions}
            />
            {tab === "classes" && !d && (
              <Field
                label="Initial sections (comma separated)"
                name="sections"
                required={false}
                value=""
              />
            )}
            {tab === "classes" ? (
              <>
                <Field
                  label="Default monthly fee (PKR)"
                  name="defaultMonthlyFee"
                  type="number"
                  step="0.01"
                  min="0"
                  value={
                    d && "defaultMonthlyFee" in d
                      ? Number(d.defaultMonthlyFee ?? 0)
                      : 0
                  }
                />
                <Field
                  label="Display order"
                  name="sortOrder"
                  type="number"
                  min="0"
                  value={d && "sortOrder" in d ? d.sortOrder : 0}
                />
              </>
            ) : (
              <>
                {tab === "fees" && (
                  <Field
                    label="Default amount (PKR)"
                    name="defaultAmount"
                    type="number"
                    step="0.01"
                    min="0"
                    value={
                      d && "defaultAmount" in d ? Number(d.defaultAmount) : 0
                    }
                  />
                )}
                <Notes
                  name="description"
                  label="Description"
                  value={d && "description" in d ? d.description : ""}
                />
              </>
            )}
          </ActionForm>
        </div>
      </Panel>
      {tab === "classes" && d && (
        <Panel title={`Sections - ${d.name}`}>
          <OptionManager
            kind="sections"
            classId={String(d._id)}
            options={("sections" in d
              ? ((d.sections as string[]) ?? [])
              : []
            ).map((name) => ({
              name,
              isActive: !(
                "inactiveSections" in d &&
                ((d.inactiveSections as string[]) ?? []).includes(name)
              ),
            }))}
          />
        </Panel>
      )}
      <Panel title="Change login password">
        <ActionForm action={changePassword} label="Update password">
          <Field
            label="Current password"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
          />
          <Field
            label="New password"
            name="newPassword"
            type="password"
            minLength={12}
            autoComplete="new-password"
            hint="At least 12 characters. Other sessions will be signed out."
          />
          <Field
            label="Confirm new password"
            name="confirmPassword"
            type="password"
            minLength={12}
            autoComplete="new-password"
          />
        </ActionForm>
      </Panel>
    </>
  );
}
