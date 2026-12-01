/** School accounting dates use Pakistan time (UTC+05:00, without DST). */
export function schoolMonthRange(year: number, month: number) {
  return {
    start: new Date(Date.UTC(year, month - 1, 1, -5)),
    end: new Date(Date.UTC(year, month, 1, -5)),
  };
}
export function inputDate(value: Date | string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}
