"use client";
import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
export function Filters({
  selects = [],
  dates = false,
  month = false,
}: {
  selects?: {
    name: string;
    label: string;
    options: { value: string; label: string }[];
  }[];
  dates?: boolean;
  month?: boolean;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const path = usePathname();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const [pending, start] = useTransition();
  useEffect(() => {
    setSearch(params.get("q") ?? "");
  }, [params]);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (search === (params.get("q") ?? "")) return;
      const next = new URLSearchParams(params);
      next.set("q", search);
      next.delete("page");
      start(() => router.replace(`${path}?${next}`));
    }, 350);
    return () => clearTimeout(timer);
  }, [search, params, router, path]);
  function change(name: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    next.delete("page");
    if (name === "class") next.delete("section");
    start(() => router.replace(`${path}?${next}`));
  }
  return (
    <div className="filters" aria-busy={pending}>
      <label className="field flex-1">
        <span>Search</span>
        <input
          className="control"
          type="search"
          placeholder="Search records…"
          value={search}
          maxLength={100}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      {selects.map((s) => (
        <label className="field" key={s.name}>
          <span>{s.label}</span>
          <select
            className="control"
            value={params.get(s.name) ?? ""}
            onChange={(e) => change(s.name, e.target.value)}
          >
            <option value="">All</option>
            {s.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      ))}
      {month && (
        <label className="field">
          <span>Month</span>
          <input
            className="control"
            type="month"
            value={params.get("month") ?? ""}
            onChange={(e) => change("month", e.target.value)}
          />
        </label>
      )}
      {dates &&
        ["from", "to"].map((name) => (
          <label className="field" key={name}>
            <span>{name === "from" ? "From date" : "To date"}</span>
            <input
              className="control"
              type="date"
              value={params.get(name) ?? ""}
              onChange={(e) => change(name, e.target.value)}
            />
          </label>
        ))}
      <span role="status" className="text-sm text-slate-500">
        {pending ? "Updating…" : ""}
      </span>
    </div>
  );
}
