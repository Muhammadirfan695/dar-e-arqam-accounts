import { notFound } from "next/navigation";
import { objectId } from "./validation";
export type SearchParams = Record<string, string | string[] | undefined>;
export function scalar(params: SearchParams, key: string) {
  return typeof params[key] === "string" ? (params[key] as string) : "";
}
export function pagination(params: SearchParams) {
  const n = Number(scalar(params, "page"));
  const page = Number.isSafeInteger(n) ? Math.max(1, Math.min(n, 100000)) : 1;
  return { page, skip: (page - 1) * 20 };
}
export function regexSearch(params: SearchParams) {
  const value = scalar(params, "q").trim().slice(0, 100);
  return value
    ? new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")
    : null;
}
export function validId(value: string) {
  if (!objectId.safeParse(value).success) notFound();
  return value;
}
export function monthFilter(params: SearchParams) {
  const month = scalar(params, "month");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return {};
  return {
    billingYear: Number(month.slice(0, 4)),
    billingMonth: Number(month.slice(5)),
  };
}
export function dateRange(params: SearchParams) {
  const range: { $gte?: Date; $lt?: Date } = {};
  const from = scalar(params, "from"),
    to = scalar(params, "to");
  for (const [key, value] of [
    ["$gte", from],
    ["$lt", to],
  ] as const)
    if (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)))
      range[key] = new Date(
        new Date(`${value}T00:00:00+05:00`).getTime() +
          (key === "$lt" ? 86400000 : 0),
      );
  return Object.keys(range).length ? range : undefined;
}
