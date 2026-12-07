"use client";
import { useId, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Download,
  FileSpreadsheet,
  Upload,
  LoaderCircle,
  FileUp,
} from "lucide-react";
import { Button, buttonVariants } from "./ui/button";
import { announceDataChange } from "./data-refresh";
import { importCSV } from "@/actions/csv";
import type { CSVKind } from "@/lib/csv";
const help: Record<CSVKind, string> = {
  students:
    "Match students by roll number. Missing classes and sections are created; ledger-managed dues stay protected.",
  staff:
    "Use the exported ID to update staff; leave ID blank to add a staff member.",
  expenses:
    "Use the exported ID to update expenses; leave ID blank to add an expense. Stock-linked amounts are protected.",
  inventory:
    "Match books by SKU. Import item details; record stock changes through stock movements.",
  fees: "Export voucher details and balances for all records or your current filters.",
  salaries:
    "Export salary details and payments for all records or your current filters.",
};
export function CSVTools({ kind }: { kind: CSVKind }) {
  const params = useSearchParams(),
    router = useRouter(),
    inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false),
    [filename, setFilename] = useState(""),
    [result, setResult] = useState<{
      imported: number;
      errors: string[];
    } | null>(null);
  const canImport = ["students", "staff", "expenses", "inventory"].includes(
    kind,
  );
  return (
    <section
      className="panel csv-card no-print"
      aria-labelledby={`${inputId}-title`}
    >
      <div className="csv-heading">
        <div className="csv-heading-label">
          <FileSpreadsheet aria-hidden="true" />
          <div className="min-w-0">
            <h2 id={`${inputId}-title`}>
              {canImport ? "Bulk CSV import / export" : "CSV export"}
            </h2>
            <p className="muted">
              {canImport
                ? "Move records in and out of your school workspace."
                : "Download a spreadsheet-ready copy of your records."}
            </p>
          </div>
        </div>
        <div className="csv-actions">
          <a
            className={buttonVariants({ variant: "outline" })}
            href={`/api/csv/${kind}?${params}`}
          >
            <Download aria-hidden="true" />
            Export Filtered CSV
          </a>
          <a
            className={buttonVariants({ variant: "outline" })}
            href={`/api/csv/${kind}`}
          >
            <Download aria-hidden="true" />
            Export All CSV
          </a>
        </div>
      </div>
      {canImport && (
        <form
          className="csv-import"
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const file = data.get("file");
            if (!(file instanceof File) || !file.name) return;
            if (!/\.csv$/i.test(file.name) || file.size > 2000000) {
              setResult({
                imported: 0,
                errors: ["Choose a .csv file smaller than 2 MB."],
              });
              return;
            }
            data.set("kind", kind);
            setBusy(true);
            setResult(null);
            try {
              setResult(await importCSV(data));
              announceDataChange();
              router.refresh();
            } catch {
              setResult({
                imported: 0,
                errors: [
                  "Import could not finish. Review your records before retrying.",
                ],
              });
            } finally {
              setBusy(false);
            }
          }}
        >
          <a
            className={buttonVariants({ variant: "outline" })}
            href={`/api/csv/${kind}?template=1`}
          >
            <FileSpreadsheet aria-hidden="true" />
            Download Sample CSV
          </a>
          <div className="csv-picker">
            <input
              ref={input}
              id={inputId}
              className="sr-only"
              type="file"
              name="file"
              accept=".csv,text/csv"
              aria-label="Choose CSV file"
              disabled={busy}
              onChange={(e) => {
                setFilename(e.target.files?.[0]?.name ?? "");
                setResult(null);
              }}
            />
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => input.current?.click()}
            >
              <FileUp aria-hidden="true" />
              Choose .csv file
            </Button>
            <span className="csv-filename" title={filename} aria-live="polite">
              {filename || "No file selected"}
            </span>
          </div>
          <Button type="submit" disabled={busy || !filename}>
            {busy ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Upload aria-hidden="true" />
            )}
            {busy ? "Importing..." : "Import CSV"}
          </Button>
        </form>
      )}
      <p className="csv-help min-w-0 break-words">
        {help[kind]}
        {canImport && " Maximum 1,000 rows / 2 MB."}
      </p>
      {result && (
        <div className="csv-result" role="status">
          <strong>
            {result.imported} imported; {result.errors.length} skipped / errors.
          </strong>
          {result.errors.length > 0 && (
            <details>
              <summary>View row errors</summary>
              <ul>
                {result.errors.map((error, i) => (
                  <li key={i}>{error}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}
