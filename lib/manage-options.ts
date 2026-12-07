import { z } from "zod";
import { Class, Student, SchoolSettings } from "@/models";
import { defaults, resolveOptions, type OptionKind } from "./option-values";
import { objectId, text } from "./validation";
import { ensure, transaction } from "./accounting";
const input = z.object({
  kind: z.enum([
    "studentStatuses",
    "staffStatuses",
    "financialStatuses",
    "expenseStatuses",
    "paymentMethods",
    "sections",
  ]),
  mode: z.enum(["save", "delete"]),
  oldName: z.string().default(""),
  name: text.optional(),
  isActive: z.enum(["true", "false"]).default("true"),
  classId: objectId.optional(),
});
export async function manageOption(raw: unknown) {
  const data = input.parse(raw);
  return transaction(async (session) => {
    if (data.kind === "sections") {
      const doc = await Class.findById(data.classId).session(session);
      ensure(doc, "Class not found.");
      const list = doc.sections ?? [];
      ensure(
        !data.oldName || list.includes(data.oldName),
        "Section changed or was deleted. Refresh and try again.",
      );
      if (data.mode === "delete") {
        ensure(data.oldName, "Choose a section.");
        doc.sections = list.filter((n) => n !== data.oldName);
        doc.inactiveSections = doc.inactiveSections.filter(
          (n) => n !== data.oldName,
        );
      } else {
        const name = text.parse(data.name);
        ensure(
          !list.some(
            (n) => n.toLowerCase() === name.toLowerCase() && n !== data.oldName,
          ),
          "A section with this name already exists.",
        );
        doc.sections = data.oldName
          ? list.map((n) => (n === data.oldName ? name : n))
          : [...list, name];
        doc.inactiveSections = doc.inactiveSections.filter(
          (n) => n !== data.oldName && n !== name,
        );
        if (data.isActive === "false") doc.inactiveSections.push(name);
        if (data.oldName && data.oldName !== name)
          await Student.updateMany(
            { classId: doc._id, section: data.oldName },
            { $set: { section: name } },
            { session },
          );
      }
      await doc.save({ session });
      return;
    }
    const existing = await SchoolSettings.findOne().session(session).lean();
    const doc = new SchoolSettings(existing ?? {});
    for (const kind of Object.keys(defaults) as OptionKind[])
      doc.set(kind, resolveOptions(doc.toObject(), kind));
    const list = resolveOptions(doc.toObject(), data.kind);
    ensure(
      !data.oldName || list.some((o) => o.name === data.oldName),
      "Option changed or was deleted. Refresh and try again.",
    );
    if (data.mode === "delete") {
      ensure(data.oldName, "Choose an option.");
      doc.set(
        data.kind,
        list.filter((o) => o.name !== data.oldName),
      );
    } else {
      const name = text.parse(data.name);
      ensure(
        !list.some(
          (o) =>
            o.name.toLowerCase() === name.toLowerCase() &&
            o.name !== data.oldName,
        ),
        "An option with this name already exists.",
      );
      const item = { name, isActive: data.isActive === "true" };
      doc.set(
        data.kind,
        data.oldName
          ? list.map((o) => (o.name === data.oldName ? item : o))
          : [...list, item],
      );
    }
    doc.dropdownDefaultsVersion = 1;
    await doc.validate();
    if (existing) {
      const values = Object.fromEntries(
        (Object.keys(defaults) as OptionKind[]).map((kind) => [
          kind,
          doc[kind].map((o) => ({ name: o.name, isActive: o.isActive })),
        ]),
      );
      await SchoolSettings.updateOne(
        { _id: existing._id },
        { $set: { ...values, dropdownDefaultsVersion: 1 }, $inc: { __v: 1 } },
        { session, runValidators: true },
      );
    } else await doc.save({ session });
  });
}
