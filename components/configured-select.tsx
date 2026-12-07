import { configuredOptions, type OptionKind } from "@/lib/options";
import { Select } from "./fields";
export async function ConfiguredSelect({
  kind,
  name,
  label,
  value = "",
}: {
  kind: OptionKind;
  name: string;
  label: string;
  value?: string;
}) {
  const options = await configuredOptions(kind, value);
  return (
    <Select
      name={name}
      label={label}
      value={value || options[0]?.value}
      options={options}
    />
  );
}
