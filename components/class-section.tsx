"use client";
import { useState } from "react";
export function ClassSection({
  classes,
  classId = "",
  section = "",
}: {
  classes: { id: string; name: string; sections: string[] }[];
  classId?: string;
  section?: string;
}) {
  const [selected, setSelected] = useState(classId);
  const [sec, setSec] = useState(section);
  const sections = [
    ...new Set([
      ...(classes.find((c) => c.id === selected)?.sections ?? []),
      ...(selected === classId && section ? [section] : []),
    ]),
  ];
  return (
    <>
      <label className="field">
        <span>Class</span>
        <select
          className="control"
          name="classId"
          required
          value={selected}
          onChange={(e) => {
            setSelected(e.target.value);
            setSec("");
          }}
        >
          <option value="">Choose...</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Section</span>
        <select
          className="control"
          name="section"
          value={sec}
          onChange={(e) => setSec(e.target.value)}
        >
          <option value="">No section</option>
          {sections.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
    </>
  );
}
