import { randomUUID } from "crypto";
import { IBullet, IEntry, IResumeContent, ISection } from "../models/resume.model";
import { badRequest } from "../utils/http-error";

export const CONTENT_LIMITS = {
  nameLength: 100,
  contactItems: 8,
  contactLength: 200,
  sections: 20,
  headingLength: 60,
  entriesPerSection: 30,
  fieldLength: 200,
  linkLabelLength: 40,
  bulletsPerEntry: 20,
  bulletLength: 500,
};

const ID_PATTERN = /^[A-Za-z0-9_-]{1,40}$/;

type Raw = Record<string, unknown>;

const asObject = (value: unknown): Raw => {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) return value as Raw;
  return {};
};

const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

const readText = (value: unknown, maxLength: number, label: string) => {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length > maxLength) throw badRequest(`${label} is too long.`);
  return text;
};

const checkCount = (list: unknown[], max: number, label: string) => {
  if (list.length > max) throw badRequest(`You can have at most ${max} ${label}.`);
};

export const cleanContent = (value: unknown): IResumeContent => {
  const raw = asObject(value);
  const usedIds = new Set<string>();

  const keepId = (id: unknown, prefix: string) => {
    if (typeof id === "string" && ID_PATTERN.test(id) && !usedIds.has(id)) {
      usedIds.add(id);
      return id;
    }
    const fresh = `${prefix}-${randomUUID().slice(0, 8)}`;
    usedIds.add(fresh);
    return fresh;
  };

  const rawContact = asList(raw.contact);
  checkCount(rawContact, CONTENT_LIMITS.contactItems, "contact details");
  const contact: string[] = [];
  for (const item of rawContact) {
    const text = readText(item, CONTENT_LIMITS.contactLength, "A contact detail");
    if (text) contact.push(text);
  }

  const rawSections = asList(raw.sections);
  checkCount(rawSections, CONTENT_LIMITS.sections, "sections");
  const sections: ISection[] = [];

  for (const rawSection of rawSections) {
    const section = asObject(rawSection);
    const rawEntries = asList(section.entries);
    checkCount(rawEntries, CONTENT_LIMITS.entriesPerSection, "entries in a section");
    const entries: IEntry[] = [];

    for (const rawEntry of rawEntries) {
      const entry = asObject(rawEntry);
      const rawBullets = asList(entry.bullets);
      checkCount(rawBullets, CONTENT_LIMITS.bulletsPerEntry, "bullets in an entry");
      const bullets: IBullet[] = [];

      for (const rawBullet of rawBullets) {
        const bullet = asObject(rawBullet);
        const text = readText(bullet.text, CONTENT_LIMITS.bulletLength, "A bullet");
        if (text) bullets.push({ id: keepId(bullet.id, "b"), text });
      }

      const title = readText(entry.title, CONTENT_LIMITS.fieldLength, "A title");
      const subtitle = readText(entry.subtitle, CONTENT_LIMITS.fieldLength, "A subtitle");
      const location = readText(entry.location, CONTENT_LIMITS.fieldLength, "A location");
      const dates = readText(entry.dates, CONTENT_LIMITS.fieldLength, "A date");
      const link = readText(entry.link, CONTENT_LIMITS.fieldLength, "A link");
      const linkLabel = readText(entry.linkLabel, CONTENT_LIMITS.linkLabelLength, "Link text");

      entries.push({
        id: keepId(entry.id, "e"),
        title: title || undefined,
        subtitle: subtitle || undefined,
        location: location || undefined,
        dates: dates || undefined,
        link: link || undefined,
        linkLabel: link && linkLabel ? linkLabel : undefined,
        bullets,
      });
    }

    const heading = readText(section.heading, CONTENT_LIMITS.headingLength, "A section heading");
    sections.push({ id: keepId(section.id, "s"), heading: heading || "Untitled section", entries });
  }

  return {
    name: readText(raw.name, CONTENT_LIMITS.nameLength, "Your name"),
    contact,
    sections,
  };
};

export const hasBullets = (content: IResumeContent) => {
  for (const section of content.sections) {
    for (const entry of section.entries) {
      if (entry.bullets.length) return true;
    }
  }
  return false;
};

export const sameContent = (a: IResumeContent, b: IResumeContent) =>
  JSON.stringify(a) === JSON.stringify(b);
