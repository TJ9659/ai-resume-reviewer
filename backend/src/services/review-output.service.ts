import { CATEGORY_KEYS, CATEGORY_WEIGHTS, CategoryKey } from "../constants/categories";
import {
  EDIT_KINDS,
  EditAction,
  EditKind,
  ENTRY_FIELDS,
  EntryField,
  ICategoryFeedback,
  IEditTarget,
  IFix,
  IFixEdit,
} from "../models/review.model";
import { IBullet, IEntry, IResumeContent, ISection } from "../models/resume.model";
import { targetKey, targetText } from "./fix-edits.service";
import { CONTENT_LIMITS } from "./resume-content.service";
import { cityOnly, EMAIL, isAddress, isHandledByCode, phoneNumbers } from "../constants/contact-patterns";

type AiObject = Record<string, unknown>;

const MAX_SAMPLE_FIXES = 5;
const MAX_REVIEW_FIXES = 20;

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

const limited = (value: unknown, maxLength: number) => text(value).slice(0, maxLength).trim();

const MAX_TITLE_LENGTH = 120;
const MAX_NOTE_LENGTH = 400;

const objects = (value: unknown): AiObject[] =>
  Array.isArray(value)
    ? value.filter((item): item is AiObject => typeof item === "object" && item !== null)
    : [];

const clampScore = (value: unknown) =>
  Math.min(100, Math.max(0, Math.round(Number(value) || 0)));

export const cleanCategories = (value: unknown) => {
  const categories = (typeof value === "object" && value !== null ? value : {}) as AiObject;
  return Object.fromEntries(
    CATEGORY_KEYS.map((key) => [key, clampScore(categories[key])]),
  ) as Record<CategoryKey, number>;
};

export const cleanCategoryFeedback = (value: unknown) => {
  const categories = (typeof value === "object" && value !== null ? value : {}) as AiObject;
  return Object.fromEntries(
    CATEGORY_KEYS.map((key) => {
      const item = (typeof categories[key] === "object" && categories[key] !== null
        ? categories[key]
        : {}) as AiObject;
      return [key, { score: clampScore(item.score), comment: limited(item.comment, MAX_NOTE_LENGTH) }];
    }),
  ) as Record<CategoryKey, ICategoryFeedback>;
};

export const scoresOf = (feedback: Record<CategoryKey, ICategoryFeedback>) =>
  Object.fromEntries(
    CATEGORY_KEYS.map((key) => [key, feedback[key].score]),
  ) as Record<CategoryKey, number>;

export const weightedScore =(categories: Record<CategoryKey, number>) =>
  Math.round(
    CATEGORY_KEYS.reduce((total, key) => total + categories[key] * CATEGORY_WEIGHTS[key], 0) / 100,
  );

export const scoreLabel = (score: number) => {
  if (score >= 85) return "Strong";
  if (score >= 70) return "Mostly there";
  if (score >= 50) return "Needs work";
  return "Needs a rewrite";
};

export const cleanSampleFixes = (value: unknown) =>
  objects(value)
    .map((fix) => ({ title: limited(fix.title, MAX_TITLE_LENGTH), hint: limited(fix.hint, MAX_NOTE_LENGTH) }))
    .filter((fix) => fix.title && fix.hint)
    .slice(0, MAX_SAMPLE_FIXES);

export interface ContentIds {
  bullets: Map<string, IBullet>;
  entries: Map<string, string>;
  sections: Map<string, string>;
  contacts: Map<number, number>;
}

const remember = <K, V>(map: Map<K, V>, key: K | "", value: V) => {
  if (key !== "" && !map.has(key)) map.set(key, value);
};

export const cleanResume = (value: unknown) => {
  const resume = (typeof value === "object" && value !== null ? value : {}) as AiObject;
  const ids: ContentIds = { bullets: new Map(), entries: new Map(), sections: new Map(), contacts: new Map() };
  let bulletCount = 0;

  const sections: ISection[] = objects(resume.sections)
    .slice(0, CONTENT_LIMITS.sections)
    .map((section, sectionIndex) => {
      const sectionId = `s${sectionIndex + 1}`;
      remember(ids.sections, text(section.id), sectionId);

      const entries: IEntry[] = objects(section.entries)
        .slice(0, CONTENT_LIMITS.entriesPerSection)
        .map((entry, entryIndex) => {
          const entryId = `${sectionId}e${entryIndex + 1}`;
          remember(ids.entries, text(entry.id), entryId);

          const bullets: IBullet[] = objects(entry.bullets)
            .slice(0, CONTENT_LIMITS.bulletsPerEntry)
            .filter((bullet) => text(bullet.text))
            .map((bullet) => {
              bulletCount += 1;
              const cleaned = { id: `b${bulletCount}`, text: limited(bullet.text, CONTENT_LIMITS.bulletLength) };
              remember(ids.bullets, text(bullet.id), cleaned);
              return cleaned;
            });

          return {
            id: entryId,
            title: limited(entry.title, CONTENT_LIMITS.fieldLength) || undefined,
            subtitle: limited(entry.subtitle, CONTENT_LIMITS.fieldLength) || undefined,
            location: limited(entry.location, CONTENT_LIMITS.fieldLength) || undefined,
            dates: limited(entry.dates, CONTENT_LIMITS.fieldLength) || undefined,
            link: limited(entry.link, CONTENT_LIMITS.fieldLength) || undefined,
            bullets,
          };
        })
        .filter((entry) => entry.title || entry.subtitle || entry.bullets.length);

      return { id: sectionId, heading: limited(section.heading, CONTENT_LIMITS.headingLength), entries };
    })
    .filter((section) => section.heading);

  const contact: string[] = [];
  const rawContact = Array.isArray(resume.contact) ? resume.contact : [];
  for (let index = 0; index < rawContact.length && contact.length < CONTENT_LIMITS.contactItems; index++) {
    const item = limited(rawContact[index], CONTENT_LIMITS.contactLength);
    if (!item) continue;
    ids.contacts.set(index, contact.length);
    contact.push(item);
  }

  const cleaned: IResumeContent = {
    name: limited(resume.name, CONTENT_LIMITS.nameLength),
    contact,
    sections,
  };

  return { resume: cleaned, ids };
};

const normalize = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

export const findUnmatchedBullets = (content: IResumeContent, sourceText: string) => {
  const source = normalize(sourceText);
  return content.sections
    .flatMap((section) => section.entries.flatMap((entry) => entry.bullets))
    .filter((bullet) => !source.includes(normalize(bullet.text)));
};

export const removeBullets = (
  content: IResumeContent,
  ids: ContentIds,
  remove: IBullet[],
) => {
  const removeIds = new Set(remove.map((bullet) => bullet.id));

  const sections = content.sections.map((section) => ({
    ...section,
    entries: section.entries
      .map((entry) => ({
        ...entry,
        bullets: entry.bullets.filter((bullet) => !removeIds.has(bullet.id)),
      }))
      .filter((entry) => entry.title || entry.subtitle || entry.bullets.length),
  }));

  const bullets = new Map([...ids.bullets].filter(([, bullet]) => !removeIds.has(bullet.id)));

  return { content: { ...content, sections }, ids: { ...ids, bullets } };
};

export const contentIds = (content: IResumeContent): ContentIds => {
  const ids: ContentIds = { bullets: new Map(), entries: new Map(), sections: new Map(), contacts: new Map() };
  for (const section of content.sections) {
    ids.sections.set(section.id, section.id);
    for (const entry of section.entries) {
      ids.entries.set(entry.id, entry.id);
      for (const bullet of entry.bullets) ids.bullets.set(bullet.id, bullet);
    }
  }
  content.contact.forEach((_, index) => ids.contacts.set(index, index));
  return ids;
};

const MAX_EDITS_PER_FIX = 10;
const REMOVABLE: EditKind[] = ["bullet", "entry", "section", "contact"];
const REWRITABLE: EditKind[] = ["bullet", "field", "heading", "name", "contact"];
const FILLER_SECTION = /referee|reference|hobb|interest|leisure|personal|other/i;
const UNPROFESSIONAL_EMAIL = /hot|sexy|babe|baby|cutie|princess|angel|lover|killer|gangsta|(^|\D)(69|420)(\D|$)/;

const rewriteLimit = (kind: EditKind) => {
  if (kind === "bullet") return CONTENT_LIMITS.bulletLength;
  if (kind === "heading") return CONTENT_LIMITS.headingLength;
  if (kind === "name") return CONTENT_LIMITS.nameLength;
  if (kind === "contact") return CONTENT_LIMITS.contactLength;
  return CONTENT_LIMITS.fieldLength;
};

const readEditTarget = (edit: AiObject, ids: ContentIds): IEditTarget | null => {
  const kind = text(edit.kind) as EditKind;
  if (!EDIT_KINDS.includes(kind)) return null;

  if (kind === "name") return { kind };
  if (kind === "contact") {
    const index = ids.contacts.get(Number(edit.contactIndex));
    return index === undefined ? null : { kind, index };
  }
  if (kind === "bullet") {
    const bullet = ids.bullets.get(text(edit.bulletId));
    return bullet ? { kind, bulletId: bullet.id } : null;
  }
  if (kind === "heading" || kind === "section") {
    const sectionId = ids.sections.get(text(edit.sectionId));
    return sectionId ? { kind, sectionId } : null;
  }

  const entryId = ids.entries.get(text(edit.entryId));
  if (!entryId) return null;
  if (kind === "entry") return { kind, entryId };

  const field = text(edit.field) as EntryField;
  return ENTRY_FIELDS.includes(field) ? { kind, entryId, field } : null;
};

const cleanEdit = (raw: AiObject, ids: ContentIds, content: IResumeContent): IFixEdit | null => {
  const target = readEditTarget(raw, ids);
  if (!target) return null;

  const action = text(raw.action) as EditAction;
  if (action === "remove" && !REMOVABLE.includes(target.kind)) return null;
  if (action === "rewrite" && !REWRITABLE.includes(target.kind)) return null;
  if (action !== "remove" && action !== "rewrite") return null;

  const original = targetText(content, target);
  if (original === null) return null;
  if (target.kind === "contact" && isHandledByCode(original)) return null;
  if (target.kind === "section" && action === "remove" && !FILLER_SECTION.test(original)) return null;
  if (action === "remove") return { target, action, original, applied: false };

  const suggestion = limited(raw.text, rewriteLimit(target.kind));
  if (!suggestion || suggestion === original) return null;
  return { target, action, original, suggestion, applied: false };
};

const nameWords = (name: string) =>
  name
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((word) => word.length >= 3);

const isUnprofessionalEmail = (email: string, name: string) => {
  const words = nameWords(name);
  let local = email.split("@")[0].toLowerCase();
  const hasName = words.some((word) => local.replace(/[\d._-]/g, "").includes(word));
  for (const word of words) local = local.replaceAll(word, " ");
  if (UNPROFESSIONAL_EMAIL.test(local)) return true;
  return words.length > 0 && !hasName;
};

type CodeFix = Omit<IFix, "id"> & { topic: RegExp };

const contactEdit = (content: IResumeContent, index: number, suggestion?: string): IFixEdit => {
  const original = content.contact[index];
  if (suggestion) return { target: { kind: "contact", index }, action: "rewrite", original, suggestion, applied: false };
  return { target: { kind: "contact", index }, action: "remove", original, applied: false };
};

const phoneFix = (content: IResumeContent): CodeFix | null => {
  const phones: { index: number; number: string }[] = [];
  content.contact.forEach((item, index) => {
    if (EMAIL.test(item)) return;
    for (const number of phoneNumbers(item)) phones.push({ index, number });
  });
  if (phones.length < 2) return null;

  const first = phones[0];
  const edits: IFixEdit[] = [];
  if (content.contact[first.index] !== first.number && phones[1].index === first.index) {
    edits.push(contactEdit(content, first.index, first.number));
  }
  for (const phone of phones) {
    if (phone.index === first.index || edits.some((edit) => edit.target.index === phone.index)) continue;
    edits.push(contactEdit(content, phone.index));
  }

  const digits = (number: string) => number.replace(/\D/g, "");
  const repeated = phones.every((phone) => digits(phone.number) === digits(first.number));
  return {
    title: "List one phone number",
    hint: repeated
      ? "Your phone number is listed twice."
      : "Recruiters only need one number. Keep the one you answer.",
    edits,
    status: "open",
    topic: /phone/i,
  };
};

const addressFix = (content: IResumeContent): CodeFix | null => {
  const edits: IFixEdit[] = [];
  content.contact.forEach((item, index) => {
    if (!isAddress(item)) return;
    const city = cityOnly(item);
    if (city !== item) edits.push(contactEdit(content, index, city));
  });
  if (!edits.length) return null;
  return {
    title: "Show only your city",
    hint: "Recruiters only need your city. A full address or postcode takes space and shows where you live.",
    edits,
    status: "open",
    topic: /address|postcode|post code|zip code/i,
  };
};

const emailFix = (content: IResumeContent): CodeFix | null => {
  const email = content.contact.find((item) => EMAIL.test(item));
  if (!email || !isUnprofessionalEmail(email.match(EMAIL)?.[0] ?? email, content.name)) return null;
  return {
    title: "Use a professional email address",
    hint: "A name-based address such as firstname.lastname@gmail.com looks more professional to recruiters.",
    edits: [],
    status: "open",
    topic: /e-?mail/i,
  };
};

export const cleanReviewFixes = (value: unknown, ids: ContentIds, content: IResumeContent) => {
  const usedTargets = new Set<string>();
  const fixes: Omit<IFix, "id">[] = [];
  const codeFixes: CodeFix[] = [];
  for (const fix of [addressFix(content), phoneFix(content), emailFix(content)]) {
    if (fix) codeFixes.push(fix);
  }

  for (const fix of objects(value)) {
    if (fixes.length + codeFixes.length >= MAX_REVIEW_FIXES) break;
    const title = limited(fix.title, MAX_TITLE_LENGTH);
    const hint = limited(fix.hint, MAX_NOTE_LENGTH);
    if (!title || !hint) continue;

    const rawEdits = objects(fix.edits).slice(0, MAX_EDITS_PER_FIX);
    const edits: IFixEdit[] = [];
    const keys: string[] = [];
    for (const raw of rawEdits) {
      const edit = cleanEdit(raw, ids, content);
      if (!edit) continue;
      const key = targetKey(edit.target);
      if (usedTargets.has(key) || keys.includes(key)) continue;
      keys.push(key);
      edits.push(edit);
    }

    if (rawEdits.length && !edits.length) continue;
    if (!edits.length && codeFixes.some((code) => code.topic.test(title))) continue;
    for (const key of keys) usedTargets.add(key);
    fixes.push({ title, hint, edits, status: "open" });
  }

  for (const { topic, ...fix } of codeFixes) fixes.push(fix);
  return fixes.map((fix, index) => ({ id: `f${index + 1}`, ...fix }));
};
