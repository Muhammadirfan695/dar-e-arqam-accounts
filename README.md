# Dar-e-Arqam School — database foundation

Steps 1 and 2 of the requested implementation are complete: a Next.js App Router / TypeScript / Tailwind scaffold, cached Mongoose connection, schemas, indexes, and initial seed. This is **not yet a complete production application**. Authentication, Server Actions, Shadcn components, management screens, printing, reporting, and WhatsApp message formatting are subsequent modules. The home page explicitly identifies the installation stage; it exposes no database records.

## Project structure

```text
app/
  globals.css                 Tailwind entry point
  layout.tsx                  Root layout and metadata
  page.tsx                    Installation landing page
lib/
  db.ts                       Cached connection and CLI shutdown
  phone.ts                    Shared phone normalization/validation
models/
  Admin.ts
  BookInventory.ts
  BookMovement.ts             Inventory audit records
  Class.ts
  Expense.ts
  ExpenseCategory.ts
  FeeCategory.ts
  FeePayment.ts               Dated cash receipts
  FeeVoucher.ts
  SalaryRecord.ts
  SchoolSettings.ts
  Staff.ts
  Student.ts
  index.ts                    Model registration/exports
  shared.ts                   Common validation and schema options
scripts/
  env.ts                      CLI environment loading
  seed.ts                     Non-destructive initial data
  create-indexes.ts           Explicit production index creation
tests/
  models.test.ts              Database-free business validation
  integration/database.test.ts  Real local MongoDB and seed checks
.env.example
.gitignore
next-env.d.ts
next.config.ts
package.json
package-lock.json
postcss.config.mjs
tsconfig.json
```

Planned folders for the next modules: `app/(auth)/login`, `app/(admin)/dashboard`, `app/(admin)/students`, `app/(admin)/fees`, `app/(admin)/books`, `app/(admin)/staff`, `app/(admin)/salaries`, `app/(admin)/expenses`, `app/(admin)/settings`, `actions/`, `components/ui/`, `components/print/`, and `lib/validators/`. These will be created with their implementations rather than empty files.

## Local setup (PowerShell)

Use Node.js 22.12 or newer and a running local MongoDB server. MongoDB Compass is a database client; it does not replace the MongoDB server.

```powershell
npm ci
Copy-Item .env.example .env
```

Edit `.env` and set `SEED_ADMIN_PASSWORD` to a unique password of at least 12 characters and at most 72 UTF-8 bytes. Configure the admin name and email as needed. No known default password is included. Leave the local URI as:

```dotenv
MONGODB_URI=mongodb://127.0.0.1:27017/dar_e_arqam_school
SEED_ADMIN_NAME=School Administrator
SEED_ADMIN_EMAIL=admin@dar-e-arqam.local
SEED_ADMIN_PASSWORD=
AUTH_SECRET=
APP_URL=http://localhost:3000
```

`AUTH_SECRET` is reserved for the authentication module; it is not used in this phase. `.env` and `.env.local` are ignored by Git. Shell variables take priority, then `.env.local`, then `.env` for CLI scripts.

```powershell
npm run db:seed
npm run db:indexes
npm run dev
```

Open `http://localhost:3000`. In Compass connect to the same MongoDB URI. Collections appear after seeding/index creation. Initial data contains 11 classes (Playgroup through Grade 8), 8 fee categories, 6 expense categories, one settings record, and the configured admin with a bcrypt cost-12 password hash. Category amounts start at zero because actual school rates were not supplied.

Seed reruns preserve existing passwords, category amounts, inactive status, class ordering, and settings. Names are matched case-insensitively for categories/classes. Renaming or deleting a seeded category and rerunning the seed can restore its original name as a new record; use the seed for setup/recovery, not every application startup. Use the same `SEED_ADMIN_EMAIL` on reruns; a different email intentionally creates another admin. After setup, remove `SEED_ADMIN_PASSWORD` from the environment. An existing admin can be preserved without the password.

## Schema and accounting decisions

- All eleven requested models exist. `FeePayment` and `BookMovement` are additional supporting models so payment and inventory histories are independently paginated instead of unbounded embedded arrays.
- Categories live in MongoDB. Initial category names occur only in the seed and tests, never in UI decision logic. Fee items and expenses keep category-name snapshots for historical accuracy. Student/staff snapshots preserve the names/classes printed at issue time.
- Monetary values are PKR rupees with at most two decimal places, nonnegative and bounded to one billion per field. Convert to integer paisa for calculations and round at monetary boundaries. No fees, salaries, or expenses are fabricated by the seed.
- Vouchers derive `currentTotal`, `netPayable`, `remainingBalance`, and status on document validation. Discounts apply only to current charges. Overpayment is rejected. There is one voucher per student/month and one salary per staff/month. Additional fee items should be included before monthly issuance; a supplementary-voucher workflow would require an explicit extension.
- `Student.openingDues` is the imported opening debt. `previousDues` is the cached **current outstanding ledger balance**. A voucher's `previousDues` is a historical snapshot, not new income/debt. The authoritative balance is opening dues + all assessed current charges − discounts − all receipts. Never sum `remainingBalance` across monthly vouchers: carried-forward balances would be counted repeatedly. In the future actions, late payments must reduce this one ledger balance and reconcile the currently displayed balance; snapshot fields on earlier documents are not independently collectible debt.
- Each receipt has its actual `paymentDate` and a unique idempotency key. Reports must sum `FeePayment.amount` by receipt date, not voucher totals. Salaries count as cash outflow only when paid, using `paymentDate`; expenses use their actual date. Inventory purchases link to expense records so stock movement value is not counted a second time as an expense.
- Model hooks validate individual documents; **they do not implement cross-collection accounting**. Future payment/issue Server Actions must verify referenced documents, enforce authorization and category status, use idempotency, and atomically update the ledger/cache and receipt or stock/movement. Mongoose references do not enforce foreign keys. Avoid hard deletion of referenced records; deactivate them instead.
- Use hydrated document `.save()` for voucher/salary calculations. Query updates and bulk inserts bypass document validation hooks. `optimisticConcurrency` protects document saves, not arbitrary `$inc`/`updateOne` operations. Those operations need explicit conditions and validators.
- A standalone local MongoDB supports this foundation and seed. Multi-document transactions in the upcoming accounting modules require a replica set (a single-node local replica set is sufficient); Atlas supports transactions. Do not silently use non-atomic payment updates on a standalone server.
- Students, vouchers, salaries, expenses, receipts and movements have indexes for filtering and stable pagination. Later queries must use bounded page sizes, `.skip()`/`.limit()`, and a stable `_id` tie-breaker. Name/roll/phone indexes support escaped anchored prefix queries; arbitrary substring search needs a separate search design.
- Dates are stored as UTC instants. Future date filters must translate Asia/Karachi day boundaries to UTC. The default school timezone is configurable and validated.

## Verification

```powershell
npm run typecheck
npm test
npm run test:integration
npm run build
```

The integration test connects only to `127.0.0.1:27017`, creates a randomly named `dar_e_arqam_test_<uuid>` database, exercises seed reruns, indexes, password hashing/redaction, and connection reuse, then drops only that temporary database. It never reads `.env` to choose a test database and never seeds the school database.

## Atlas / Vercel preparation

Run `npm run db:check` to test the configured connection without seeding records. If Atlas reports `querySrv ECONNREFUSED`, your DNS resolver may be refusing SRV lookups. Where public DNS is permitted, set `MONGODB_DNS_SERVERS=1.1.1.1,8.8.8.8` in `.env`. This opt-in setting changes DNS for the Node process only, not Windows network settings. Leave it unset for private/corporate DNS and on deployments where the default resolver works. See [Atlas connection troubleshooting](https://www.mongodb.com/docs/atlas/troubleshoot-connection/).

Set `MONGODB_URI` to the Atlas URI with the intended database name. Use Vercel's Node.js runtime, not Edge, for Mongoose. Configure Atlas network access and database credentials, and set environment variables in Vercel rather than committing `.env`. `lib/db.ts` shares an in-flight connection and an established connection across requests/hot reload, limits the pool to 10 per process, and allows retry after a connection failure.

Production disables automatic index creation. Run `npm run db:indexes` against the intended deployment database during release/setup; it adds declared indexes and never drops indexes. Resolve duplicate existing data before creating unique indexes. Authentication, request validation, transactional accounting, backups, and deployment checks remain required before this application can serve real users.

Architecture references: [Next.js installation](https://nextjs.org/docs/app/getting-started/installation) and [Mongoose connection management](https://mongoosejs.com/docs/connections.html).
