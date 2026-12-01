import { Input } from "./ui/input";
export function Field({
  label,
  name,
  value,
  type = "text",
  required = true,
  hint,
  ...props
}: {
  label: string;
  name: string;
  value?: string | number;
  type?: string;
  required?: boolean;
  hint?: string;
} & Omit<React.ComponentProps<"input">, "defaultValue">) {
  return (
    <label className="field">
      <span>{label}</span>
      <Input
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        {...props}
      />
      {hint && <small>{hint}</small>}
    </label>
  );
}
export function Select({
  label,
  name,
  value,
  options,
  required = true,
}: {
  label: string;
  name: string;
  value?: string;
  options: { value: string; label: string }[];
  required?: boolean;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select
        name={name}
        defaultValue={value ?? ""}
        required={required}
        className="control"
      >
        <option value="">Choose…</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Notes({
  value = "",
  name = "notes",
  label = "Notes",
}: {
  value?: string;
  name?: string;
  label?: string;
}) {
  return (
    <label className="field col-span-full">
      <span>{label}</span>
      <textarea
        className="control"
        name={name}
        defaultValue={value}
        maxLength={2000}
        rows={3}
      />
    </label>
  );
}
export const activeOptions = [
  { value: "true", label: "Active" },
  { value: "false", label: "Inactive" },
];
