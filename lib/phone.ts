/** Store E.164 digits without '+' for wa.me; accept common Pakistani local input. */
export function normalizeWhatsAppNumber(input: string): string {
  let value = input.trim().replace(/[\s()+-]/g, "");
  if (value.startsWith("00")) value = value.slice(2);
  if (/^03\d{9}$/.test(value)) value = `92${value.slice(1)}`;
  if (/^3\d{9}$/.test(value)) value = `92${value}`;
  return value;
}

export function isWhatsAppNumber(value: string): boolean {
  return (
    /^[1-9]\d{7,14}$/.test(value) &&
    (!value.startsWith("92") || /^923\d{9}$/.test(value))
  );
}
