import Link from "next/link";
import { buttonVariants } from "./ui/button";
export function PageTitle({
  title,
  subtitle,
  action,
}: {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="page-title">
      <div className="min-w-0 flex-1">
        <p className="eyebrow">DAR-E-ARQAM · SCHOOL OFFICE</p>
        <h1>{title}</h1>
        <p className="muted mt-2">{subtitle}</p>
      </div>
      <div className="flex flex-wrap gap-2 min-w-0">{action}</div>
    </header>
  );
}
export function Panel({
  title,
  children,
  className = "",
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      {title && <h2>{title}</h2>}
      {children}
    </section>
  );
}
export function Table({
  headers,
  children,
  empty,
}: {
  headers: string[];
  children: React.ReactNode;
  empty?: boolean;
}) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {empty ? (
            <tr>
              <td colSpan={headers.length} className="empty">
                No records found. Add a record or adjust your filters.
              </td>
            </tr>
          ) : (
            children
          )}
        </tbody>
      </table>
    </div>
  );
}
export function Badge({ value }: { value: string }) {
  return (
    <span
      className={`badge ${["Paid", "Active"].includes(value) ? "good" : ["Unpaid", "Left", "Inactive"].includes(value) ? "neutral" : "amber"}`}
    >
      {value}
    </span>
  );
}
export function Pagination({
  total,
  page,
  params,
  path,
}: {
  total: number;
  page: number;
  params: Record<string, string | string[] | undefined>;
  path: string;
}) {
  const pages = Math.max(1, Math.ceil(total / 20));
  function href(p: number) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params))
      if (typeof v === "string") q.set(k, v);
    q.set("page", String(p));
    return `${path}?${q}`;
  }
  return (
    <nav className="pagination" aria-label="Pagination">
      <span>
        {total} records · Page {page} of {pages}
      </span>
      <div className="flex gap-2">
        {page > 1 && (
          <Link
            className={buttonVariants({ variant: "outline" })}
            href={href(page - 1)}
          >
            Previous
          </Link>
        )}
        {page < pages && (
          <Link
            className={buttonVariants({ variant: "outline" })}
            href={href(page + 1)}
          >
            Next
          </Link>
        )}
      </div>
    </nav>
  );
}
export function NewLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={buttonVariants()}>
      {children}
    </Link>
  );
}
export function Banner({ compact = false }: { compact?: boolean }) {
  return (
    <img
      src="/dare-arqam.jpg"
      alt="Dar-e-Arqam School — English Medium, Playgroup to Grade 8"
      className={compact ? "brand-image compact" : "brand-image"}
    />
  );
}
