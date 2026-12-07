# Dar-e-Arqam School — Management & Accounts

Next.js App Router, TypeScript, MongoDB/Mongoose, Server Actions, Zod, Tailwind CSS and Shadcn-style Radix components. The application includes authenticated administration, students and ledgers, dynamic classes/categories, fee vouchers and partial payments, inventory, staff, salaries, expenses, dashboard reporting, printable slips, and WhatsApp click-to-send messages.

## Run the existing installation

Your Atlas database is already seeded. **Do not copy `.env.example` over your existing `.env`.** Keep your configured URI and admin credentials.

```bat
npm ci
npm run db:check
npm run db:indexes
npm run dev
```

Open [http://localhost:3000/login](http://localhost:3000/login). Sign in with the email/password originally used to seed the admin. Login verifies the stored bcrypt password hash, not the current seed environment variables. Change your password through Settings.

A strong random `AUTH_SECRET` has been generated in the local `.env` if it was missing/too short. Never commit this file or share its contents. On a new installation, configure your own `MONGODB_URI`, `AUTH_SECRET`, `SEED_ADMIN_EMAIL`, and `SEED_ADMIN_PASSWORD`, then run `npm run db:seed` once. Seed passwords require at least 12 characters and at most 72 UTF-8 bytes. The seed is non-destructive and does not reset existing passwords.

Use Atlas or a MongoDB replica set. The mutation workflows use transactions; a standalone local MongoDB is sufficient for seed/connection checks, but not for accounting writes.

## First-use configuration

1. Open Settings and enter the school name, address, and contact number.
2. Select which dynamic fee category represents the monthly fee and which represents books payments. These are ID-based settings: category names are never hardcoded in UI/business logic.
3. Edit each class's default monthly fee and each category's default amount. Existing classes without a fee value start at zero; no school rates are invented.
4. Add students and staff, including their required WhatsApp numbers. Pakistani local input is normalized to `923XXXXXXXXX`.
5. Generate vouchers and record payments. Use the voucher detail screen to print, copy text, or open the WhatsApp draft. Opening a WhatsApp link does not automatically send a message.

Branding always uses `public/dare-arqam.jpg`. There are no uploads, image services, Base64 fields, or image-writing actions. School Settings updates text and category mappings only.

## Screens and source structure

```text
app/
  login/page.tsx                 Admin sign-in
  (admin)/layout.tsx             Protected navigation and school header
  (admin)/page.tsx               Financial dashboard
  (admin)/students/[id]/         Student creation/editing and fee ledger
  (admin)/fees/new/              Voucher generator
  (admin)/fees/[id]/             Payments, printable voucher, WhatsApp
  (admin)/staff/[id]/            Staff creation/editing
  (admin)/salaries/new/          Monthly salary generator
  (admin)/salaries/[id]/         Salary payment and printable slip
  (admin)/expenses/              Expenses, filters, filtered totals
  (admin)/inventory/[id]/        Purchases, issues, returns and stock history
  (admin)/settings/              School info, classes, categories, password
  loading.tsx                   Branded loading/splash
  error.tsx                     Safe retry screen
  globals.css                   Responsive layout and A4 print styles
components/
  ui/                           Shadcn-style Button/Input primitives
  forms.tsx                     Server Action form, pending state and toasts
  financial-forms.tsx            Searchable student/staff and accounting forms
  filters.tsx                   Debounced search and URL filters
  share.tsx                     Print, WhatsApp link and clipboard fallback
  fields.tsx, common.tsx, navigation.tsx
  components.json               Shadcn configuration is at repository root
  (Other reusable UI components are colocated here.)
actions/
  auth.ts                       Login/logout/password updates
  manage.ts                     Authenticated, Zod-validated mutations
  lookups.ts                    Authenticated, bounded selector searches
lib/
  db.ts                         Cached connection, optional DNS workaround
  auth.ts, session.ts            Server-only admin verification and JWTs
  accounting.ts                 Transactional fees, payments, inventory, salary
  validation.ts                 Input schemas
  whatsapp.ts, phone.ts          Text formatters and international numbers
  dates.ts, query.ts, utils.ts   Pakistan date boundaries, pagination, formatting
models/                         All original models + payment/movement histories
  LoginAttempt.ts               Shared login throttle with TTL cleanup
scripts/
  seed.ts, create-indexes.ts, check-db.ts
  qa-preview.ts                 Isolated browser QA environment
public/dare-arqam.jpg
tests/
  application.test.ts, models.test.ts, db-errors.test.ts
  integration/database.test.ts
  integration/accounting.test.ts
```

Main list queries use `.skip()`/`.limit()` with 20 rows per page and stable `_id` ordering. Search is debounced by 350 ms. Search expressions escape user input. Compound indexes cover common date/status/class/category filters; substring name search can still scan matching collections, so Atlas Search is an optional future optimization for very large schools.

## Accounting rules

- Amounts are PKR rupees with at most two decimal places. Negative amounts and overpayments are rejected.
- One fee voucher per student/month and one salary per staff/month. Generate vouchers in chronological billing order. Issued fee charges are immutable; payment updates are separate records. Discounts cannot exceed current charges.
- `Student.previousDues` is the current authoritative outstanding balance: opening debt + new charges - discounts - receipts. Opening dues can be edited only before the first voucher.
- Each voucher snapshots previous dues, category names, and student/class details. `receiptBaseline` stores total receipts at issue time. Subsequent receipts reconcile outstanding voucher snapshots while updating the student exactly once. **Never sum remaining balances across monthly vouchers**, because those balances include carried-forward debt.
- Payments have dated receipt records and unique idempotency keys. Transactions and optimistic concurrency prevent lost updates. The student ledger exposes both paginated vouchers and paginated receipts.
- Dashboard income comes from dated receipts, salaries from payment dates on paid salaries, and expenses from expense dates. Pending dues include inactive/left students who still owe money. Reporting boundaries use Asia/Karachi time. Overall cash balance is recorded income minus recorded salaries/expenses; it does not infer an opening bank balance.
- Stock purchases add quantity and create exactly one expense. Positive-price issues must reference the same student's voucher and the configured books fee category; sales cannot exceed that voucher's unallocated books charges. No second fee or expense is silently created for an issue.
- Stock returns cannot exceed prior issues to that student. Returns restore physical stock only, with no automatic monetary refund or fee reversal.
- Admins can permanently delete students, vouchers, staff, salaries, expenses, books, classes and categories after an entity-specific confirmation. Deletes run as one MongoDB transaction. Students remove their vouchers/payments and book records; staff remove salaries; classes remove their students and class-linked books; fee categories remove whole containing vouchers and their dependents; expense categories remove their expenses. Deleting books removes stock history and linked purchase expenses, but preserves independent student fee charges. Deleting an expense removes linked purchase movements. Inventory-linked expenses remain protected from separate edits.
- Historical voucher deletion rebuilds surviving voucher snapshots and dues. Any surviving overpayment is retained in `Student.creditBalance` and applied to later vouchers via `creditApplied`. Deleting stock movements removes excess orphan returns and recalculates stock; if deleting an already-consumed purchase would produce negative stock, an explicit `AdjustmentIn` record reconciles stock to zero.
- Successful mutations revalidate all eight module routes and the root layout, display a success toast, call `router.refresh()`, and notify open tabs. Student/staff/voucher lookups reload on these notifications and on tab focus; stale selections are cleared so deleted records cannot remain selected.

Schema additions preserve the seeded collections: `Class.defaultMonthlyFee`, settings' monthly/books category IDs, `FeeVoucher.receiptBaseline`, and the `LoginAttempt` collection. This upgrade assumes the existing installation contains foundation/seed data as stated. If importing historical vouchers/payments from another system, reconcile opening balances and receipt baselines before enabling collections.

## Authentication and deployment

All protected pages and every non-login Server Action verify an active admin against MongoDB. Sessions use signed HS256 JWTs with issuer/audience checks, an eight-hour expiry, and HTTP-only SameSite=Lax cookies (Secure in production). Password changes increment a session version, invalidating other sessions. Shared database-backed login throttling limits attempts per account. Next.js Server Action origin checks remain enabled.

For Vercel:

1. Use the Next.js preset and Node.js 22.12+ runtime; Mongoose routes explicitly use Node, not Edge.
2. Set `MONGODB_URI` and a strong `AUTH_SECRET` in Vercel environment settings. Set `APP_URL` to the deployed URL for operational reference. Seed credentials are setup-only and need not be deployed.
3. Configure Atlas database permissions and network access appropriate to the deployment, and run `npm run db:indexes` against that database. The script adds indexes without dropping existing ones. Production disables automatic index creation.
4. Run `npm run build`; Vercel serves the built application. HTTPS is required for production secure session cookies.
5. Enable the database backup policy appropriate for the school's records. Keep deployment and database credentials outside source control.

The optional `MONGODB_DNS_SERVERS=1.1.1.1,8.8.8.8` setting is available for the verified local SRV DNS issue. It changes only the Node process resolver. Leave it unset where normal/private DNS works. See [MongoDB Atlas connection troubleshooting](https://www.mongodb.com/docs/atlas/troubleshoot-connection/).

## Verification

```bat
npm run typecheck
npm test
npm run test:integration
npm run build
```

- Unit tests cover monetary validation, phone normalization, WhatsApp content, JWT integrity/expiry, dates, and credential-safe error messages.
- The database integration test uses a random local test database and checks indexes, connection caching, seed reruns, and password protection.
- The accounting integration test starts a temporary local replica set and checks partial payments, carried-forward dues, concurrent payments, duplicate requests, stock purchase/issue/return rules, and duplicate salaries. It removes only its own temporary files/database.
- Integration tests require an installed `mongod`. On this computer it is found at `C:/Program Files/MongoDB/Server/8.3/bin/mongod.exe`; elsewhere set `MONGOD_BINARY`. The original seed integration test also requires local MongoDB on port 27017.
- For isolated interactive QA after building: `npx tsx scripts/qa-preview.ts`. It uses temporary synthetic data, prints its disposable login, starts a loopback-only app on port 3200, and checks protected routes. Press Enter in that terminal to shut down and clean up. It never reads the school's Atlas credentials. Do not use this test command as the normal application server.

Verified in this implementation: TypeScript, 11 unit tests, 2 integration tests, production build, protected-route HTTP smoke checks, and desktop/mobile browser workflows for login/logout, student creation/search, voucher issuance, partial payments, salary payment, inventory purchase/issue, clipboard copy, and dashboard totals. Print styles and slip contents are implemented; physical printer output and a live Vercel deployment were not exercised.

References: [Next.js authentication](https://nextjs.org/docs/app/guides/authentication), [Server Action authorization](https://nextjs.org/docs/app/getting-started/mutating-data), [Mongoose connections](https://mongoosejs.com/docs/connections.html).


## Challans, sections and CSV workflows

- Fee vouchers issue with no payment by default. Choose **Collect payment now** only for money received at issuance; otherwise print the three-copy landscape A4 challan and use **Update Payment** later. Fines are explicit charges, and historical edits recalculate carried-forward balances and available credits transactionally.
- Configure bank details, challan notes, student/staff statuses, and payment methods in **Settings**. The dedicated **Statuses & payment methods** section has Add, Save, Active/Inactive, and Delete controls. Defaults include Cheque, scholarship/suspended student statuses, On Leave, fee/salary Partial, and expense Pending. Existing records retain historical values, including deleted options. Edit a class to manage its sections; renaming updates current students but preserves issued challan snapshots. Students without a section remain supported.
- Student counts on the dashboard and student list include all statuses. Click a class or section count to filter the student list.
- Use **Download Sample CSV Template**, then **Import CSV**. Imports accept UTF-8 CSV up to 2 MB / 1,000 rows and report row errors. Students update by roll number, inventory by SKU, and staff/expenses by exported ID (blank ID inserts). Student imports create missing classes/sections, normalize mobile numbers, and refuse changes to ledger-managed dues.
- Inventory exports include stock on hand for reporting; CSV imports update item details only. Record purchases/issues/returns through stock movements. Expense amounts tied to stock purchases remain protected while other expense details can be edited.
- Export filtered or all students, staff, expenses, inventory, fee vouchers, and salaries. Exports quote CSV cells and neutralize spreadsheet formulas.
- New schema fields have defaults and historical values remain readable; no Atlas migration or record rewrite is required. Database integration tests use isolated local databases.

### Dynamic financial status behavior

Fee and salary forms offer configured status labels and payment methods on create and edit, with fee payment forms using the same lists. Standard Paid/Partial/Unpaid labels must match recorded amounts; custom labels are stored separately from the calculated balance status. A zero-payable fee voucher is settled without a receipt. Partial salaries store an explicit paid amount; legacy Paid salaries with no new amount field retain their full paid value. Pending/custom expense statuses are excluded from cash outflow until marked Paid; legacy expenses without a status remain Paid.

The shared CSV toolbar uses outlined export/template buttons, a custom filename picker, an import spinner, and per-module instructions. Historical options remain available in filters even after deletion from Settings. Restart the development server after schema updates so Mongoose reloads its cached model definitions.
