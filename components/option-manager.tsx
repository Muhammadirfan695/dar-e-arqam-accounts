import { ActionForm } from "./forms";
import { Field, Select, activeOptions } from "./fields";
import type { DropdownOption } from "@/lib/option-values";
export function OptionManager({
  kind,
  options,
  classId,
}: {
  kind: string;
  options: DropdownOption[];
  classId?: string;
}) {
  const hidden = (mode: string, oldName = "") => (
    <>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="oldName" value={oldName} />
      {classId && <input type="hidden" name="classId" value={classId} />}
    </>
  );
  return (
    <div className="option-list">
      {options.map((option) => (
        <div key={`${option.name}-${option.isActive}`} className="option-row">
          <ActionForm
            operation="option"
            className="option-row flex-1"
            label="Save option"
          >
            {hidden("save", option.name)}
            <Field name="name" label="Name" value={option.name} />
            <Select
              name="isActive"
              label="Availability"
              value={String(option.isActive)}
              options={activeOptions}
            />
          </ActionForm>
          <ActionForm
            operation="option"
            className="min-w-0"
            label="Delete option"
            confirm={`Delete ${option.name} from this dropdown? Existing records keep their saved value.`}
          >
            {hidden("delete", option.name)}
          </ActionForm>
        </div>
      ))}
      <ActionForm operation="option" className="option-row" label="Add option">
        {hidden("save")}
        <Field
          name="name"
          label={kind === "sections" ? "New section" : "New option"}
        />
        <Select
          name="isActive"
          label="Availability"
          value="true"
          options={activeOptions}
        />
      </ActionForm>
      <p className="muted">
        Inactive or deleted choices remain visible on records that already use
        them. Renaming a section updates students in that class; issued challans
        keep their original section.
      </p>
    </div>
  );
}
