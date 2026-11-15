import { IBullet, IEntry, IResumeContent, ISection } from "../models/resume.model";
import { IEditTarget, IFix, IFixEdit } from "../models/review.model";
import { randomBytes } from "crypto";
import { HttpError } from "../utils/http-error";

const findSection = (content: IResumeContent, sectionId?: string) => {
  for (let index = 0; index < content.sections.length; index++) {
    if (content.sections[index].id === sectionId) return { section: content.sections[index], index };
  }
  return null;
};

const findEntry = (content: IResumeContent, entryId?: string) => {
  for (const section of content.sections) {
    for (let index = 0; index < section.entries.length; index++) {
      if (section.entries[index].id === entryId) return { section, entry: section.entries[index], index };
    }
  }
  return null;
};

const findBullet = (content: IResumeContent, bulletId?: string) => {
  for (const section of content.sections) {
    for (const entry of section.entries) {
      for (let index = 0; index < entry.bullets.length; index++) {
        if (entry.bullets[index].id === bulletId) return { entry, bullet: entry.bullets[index], index };
      }
    }
  }
  return null;
};

const entryLabel = (entry: IEntry) => {
  const first = entry.bullets[0]?.text;
  if (entry.title && entry.subtitle) return `${entry.title} · ${entry.subtitle}`;
  if (entry.title && first) return `${entry.title}: ${first}`;
  return entry.title || entry.subtitle || first || "This item";
};

export const targetText = (content: IResumeContent, target: IEditTarget): string | null => {
  if (target.kind === "name") return content.name;
  if (target.kind === "contact") {
    const item = target.index === undefined ? undefined : content.contact[target.index];
    return item ?? null;
  }
  if (target.kind === "heading" || target.kind === "section") {
    return findSection(content, target.sectionId)?.section.heading ?? null;
  }
  if (target.kind === "bullet") return findBullet(content, target.bulletId)?.bullet.text ?? null;

  const found = findEntry(content, target.entryId);
  if (!found) return null;
  if (target.kind === "entry") return entryLabel(found.entry);
  if (!target.field) return null;
  return found.entry[target.field] ?? "";
};

export const targetKey = (target: IEditTarget) => {
  if (target.kind === "name") return "name";
  if (target.kind === "contact") return `contact:${target.index}`;
  if (target.kind === "field") return `field:${target.entryId}:${target.field}`;
  if (target.kind === "bullet") return `bullet:${target.bulletId}`;
  if (target.kind === "entry") return `entry:${target.entryId}`;
  return `${target.kind}:${target.sectionId}`;
};

const setText = (content: IResumeContent, target: IEditTarget, text: string) => {
  if (target.kind === "name") {
    content.name = text;
    return true;
  }
  if (target.kind === "contact") {
    if (target.index === undefined || target.index < 0 || target.index >= content.contact.length) return false;
    content.contact[target.index] = text;
    return true;
  }
  if (target.kind === "heading") {
    const found = findSection(content, target.sectionId);
    if (!found) return false;
    found.section.heading = text;
    return true;
  }
  if (target.kind === "bullet") {
    const found = findBullet(content, target.bulletId);
    if (!found) return false;
    found.bullet.text = text;
    return true;
  }
  if (target.kind === "field" && target.field) {
    const found = findEntry(content, target.entryId);
    if (!found) return false;
    found.entry[target.field] = text || undefined;
    return true;
  }
  return false;
};

const removeTarget = (content: IResumeContent, edit: IFixEdit) => {
  const { target } = edit;
  if (target.kind === "contact") {
    if (target.index === undefined || target.index < 0 || target.index >= content.contact.length) return false;
    edit.removed = content.contact.splice(target.index, 1)[0];
    edit.position = target.index;
    return true;
  }
  if (target.kind === "section") {
    const found = findSection(content, target.sectionId);
    if (!found) return false;
    edit.removed = content.sections.splice(found.index, 1)[0];
    edit.position = found.index;
    return true;
  }
  if (target.kind === "entry") {
    const found = findEntry(content, target.entryId);
    if (!found) return false;
    edit.removed = found.section.entries.splice(found.index, 1)[0];
    edit.parentId = found.section.id;
    edit.position = found.index;
    return true;
  }
  if (target.kind === "bullet") {
    const found = findBullet(content, target.bulletId);
    if (!found) return false;
    edit.removed = found.entry.bullets.splice(found.index, 1)[0];
    edit.parentId = found.entry.id;
    edit.position = found.index;
    return true;
  }
  return false;
};

const putBack = (content: IResumeContent, edit: IFixEdit) => {
  const { target } = edit;
  const position = edit.position ?? 0;

  if (target.kind === "contact" && typeof edit.removed === "string") {
    content.contact.splice(Math.min(position, content.contact.length), 0, edit.removed);
    return true;
  }
  if (target.kind === "section") {
    const section = edit.removed as ISection;
    if (findSection(content, section.id)) return false;
    content.sections.splice(Math.min(position, content.sections.length), 0, section);
    return true;
  }
  if (target.kind === "entry") {
    const entry = edit.removed as IEntry;
    const parent = findSection(content, edit.parentId);
    if (!parent || findEntry(content, entry.id)) return false;
    parent.section.entries.splice(Math.min(position, parent.section.entries.length), 0, entry);
    return true;
  }
  if (target.kind === "bullet") {
    const bullet = edit.removed as IBullet;
    const parent = findEntry(content, edit.parentId);
    if (!parent || findBullet(content, bullet.id)) return false;
    parent.entry.bullets.splice(Math.min(position, parent.entry.bullets.length), 0, bullet);
    return true;
  }
  return false;
};

const newBulletId = (content: IResumeContent) => {
  let id = `b-${randomBytes(4).toString("hex")}`;
  while (findBullet(content, id)) id = `b-${randomBytes(4).toString("hex")}`;
  return id;
};

const addBullet = (content: IResumeContent, edit: IFixEdit, text: string) => {
  const found = findEntry(content, edit.target.entryId);
  if (!found || !text) return false;
  const id = newBulletId(content);
  found.entry.bullets.push({ id, text });
  edit.target = { ...edit.target, bulletId: id };
  return true;
};

const removeAddedBullet = (content: IResumeContent, edit: IFixEdit) => {
  const found = findBullet(content, edit.target.bulletId);
  if (!found || found.bullet.text !== edit.appliedText) return false;
  found.entry.bullets.splice(found.index, 1);
  return true;
};

const resetTarget = (edit: IFixEdit): IEditTarget => {
  if (edit.action !== "add") return edit.target;
  return { kind: edit.target.kind, entryId: edit.target.entryId };
};

const resetEdit = (edit: IFixEdit): IFixEdit => ({
  target: resetTarget(edit),
  action: edit.action,
  original: edit.original,
  suggestion: edit.suggestion,
  ...(edit.choices?.length ? { choices: edit.choices } : {}),
  applied: false,
});

const locateContact = (contact: string[], index: number | undefined, text: string) => {
  if (index !== undefined && contact[index] === text) return index;
  return contact.indexOf(text);
};

const withContactIndex = (edit: IFixEdit, contact: string[], text: string) => {
  if (edit.target.kind !== "contact") return;
  edit.target = { ...edit.target, index: locateContact(contact, edit.target.index, text) };
};

const GONE_MESSAGE = "Part of this fix is no longer in your resume. Untick it, or change it in the builder.";

export const applyEdits = (
  content: IResumeContent,
  edits: IFixEdit[],
  selected: number[],
  texts: Map<number, string>,
): IFixEdit[] => {
  const result = edits.map(resetEdit);
  for (const index of selected) withContactIndex(result[index], content.contact, result[index].original);
  let order = 0;

  for (const index of selected) {
    const edit = result[index];
    if (edit.action !== "rewrite") continue;
    const text = texts.get(index) ?? edit.suggestion ?? "";
    if (!setText(content, edit.target, text)) throw new HttpError(409, GONE_MESSAGE);
    edit.applied = true;
    edit.appliedText = text;
    edit.order = order++;
  }

  for (const index of selected) {
    const edit = result[index];
    if (edit.action !== "add") continue;
    const text = texts.get(index) ?? edit.suggestion ?? "";
    if (!addBullet(content, edit, text)) throw new HttpError(409, GONE_MESSAGE);
    edit.applied = true;
    edit.appliedText = text;
    edit.order = order++;
  }

  const removals = selected.filter((index) => result[index].action === "remove");
  removals.sort((a, b) => (result[b].target.index ?? 0) - (result[a].target.index ?? 0));
  for (const index of removals) {
    const edit = result[index];
    if (!removeTarget(content, edit)) throw new HttpError(409, GONE_MESSAGE);
    edit.applied = true;
    edit.order = order++;
  }

  return result;
};

export const undoEdits = (content: IResumeContent, edits: IFixEdit[]) => {
  let changed = false;
  const applied = edits.filter((edit) => edit.applied);
  applied.sort((a, b) => (b.order ?? 0) - (a.order ?? 0));

  for (const edit of applied) {
    if (edit.action === "rewrite") withContactIndex(edit, content.contact, edit.appliedText ?? "");
    if (edit.action === "add") {
      if (removeAddedBullet(content, edit)) changed = true;
    } else if (edit.action === "remove") {
      if (putBack(content, edit)) changed = true;
    } else if (targetText(content, edit.target) === edit.appliedText) {
      if (setText(content, edit.target, edit.original)) changed = true;
    }
  }

  return { edits: edits.map(resetEdit), changed };
};

export const fixEdits = (fix: IFix): IFixEdit[] => {
  if (fix.edits?.length) return fix.edits;
  if (!fix.bulletId || !fix.original) return [];
  const applied = fix.status === "applied" && Boolean(fix.appliedText);
  return [
    {
      target: { kind: "bullet", bulletId: fix.bulletId },
      action: "rewrite",
      original: fix.original,
      suggestion: fix.suggestion,
      applied,
      appliedText: applied ? fix.appliedText : undefined,
      order: applied ? 0 : undefined,
    },
  ];
};
