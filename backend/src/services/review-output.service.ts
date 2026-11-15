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
import { ExperienceLevel } from "../constants/targets";
import { LABEL_OPENER, WEAK_OPENER } from "../constants/bullet-patterns";
import { HAS_RESULT, MIN_BULLETS_FOR_IMPACT, workBulletItems } from "./rule-scores";
import { cityOnly, EMAIL, isAddress, isHandledByCode, isLabel, phoneNumbers } from "../constants/contact-patterns";

type AiObject = Record<string, unknown>;

const MAX_SAMPLE_FIXES = 5;
const MAX_REVIEW_FIXES = 20;

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

const limited = (value: unknown, maxLength: number) => text(value).slice(0, maxLength).trim();

const ID_AFTER_BULLET = /\b(bullets?)\s*\[?\b[bes]\d+(?:e\d+)?\b\]?/gi;
const BARE_ID = /\s*\[?\b[bs]\d+(?:e\d+)?\b\]?/g;

const withoutIds = (value: string) =>
  value
    .replace(ID_AFTER_BULLET, (_, word: string) => (word[0] === "B" ? "This bullet" : "one bullet"))
    .replace(BARE_ID, "")
    .replace(/\s{2,}/g, " ")
    .trim();

const shown = (value: unknown, maxLength: number) => withoutIds(limited(value, maxLength));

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
      return [key, { score: clampScore(item.score), comment: shown(item.comment, MAX_NOTE_LENGTH) }];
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
    .map((fix) => ({ title: shown(fix.title, MAX_TITLE_LENGTH), hint: shown(fix.hint, MAX_NOTE_LENGTH) }))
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

const ORGANISATION =
  /\b(university|universiti|college|school|institute|academy|polytechnic|ltd|limited|sdn bhd|bhd|inc|llc|plc|corp|company|group|bank|council|forum|union|club|society|charity|foundation|hospital|agency)\b/i;
const ROLE_OR_DEGREE =
  /\b(bachelor|masters?|diploma|degree|bsc|msc|mba|phd|a-levels?|gcse|engineer|developer|intern|analyst|assistant|manager|officer|executive|lead|head|consultant|designer|technician|specialist|administrator|coordinator|tutor|webmaster|web-master|bartender|cashier|volunteer)\b|\band\b.*\b(science|management|engineering|studies)\b|\b(computer|information|business) (science|technology|systems|management)\b/i;
const EDUCATION_SECTION = /education|academic|qualification/i;
const JOB_SECTION = /experience|employment|work|career history|volunteer|internship/i;
const NOT_ROLE_SECTION = /project|skill|summary|profile|objective|about|referee|reference/i;

const hasRoleAndPlace = (heading: string) =>
  (EDUCATION_SECTION.test(heading) || JOB_SECTION.test(heading)) && !NOT_ROLE_SECTION.test(heading);

const isPlace = (value?: string) => Boolean(value && ORGANISATION.test(value) && !ROLE_OR_DEGREE.test(value));
const isRole = (value?: string) => Boolean(value && ROLE_OR_DEGREE.test(value) && !ORGANISATION.test(value));

const putRoleFirst = (entry: IEntry): IEntry => {
  if (isRole(entry.subtitle) && !isRole(entry.title)) return { ...entry, title: entry.subtitle, subtitle: entry.title };
  if (isPlace(entry.title) && !entry.subtitle) return { ...entry, title: undefined, subtitle: entry.title };
  return entry;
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

      const heading = limited(section.heading, CONTENT_LIMITS.headingLength);
      return { id: sectionId, heading, entries: hasRoleAndPlace(heading) ? entries.map(putRoleFirst) : entries };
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
const FILLER_SECTION = /\b(referees?|references?|hobby|hobbies|interests?|leisure|personal (details|information|particulars|data)|others?)\b/i;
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

const REFEREE_SECTION = /\b(referees?|references?)\b/i;
const MAX_ADDS_PER_ENTRY = 2;
const LIST_SECTION = /skill|technolog|tools|languages|stack|certific/i;
const KEEP_SECTION = /\b(responsibilit|leadership|award|achievement|activit|volunteer|extracurricular|societ|club)/i;
const EXPERIENCE_SECTION = /experience|employment|work|career history|project|volunteer|responsibilit|leadership/i;
const MAX_FRAGMENT_WORDS = 5;
const MIN_KEPT_SHARE = 0.4;
const MIN_REMOVALS = 3;
const REMOVAL_SHARE = 0.2;

interface CleanState {
  adds: Map<string, number>;
  locked: Set<string>;
  removalsLeft: number;
}
const EARLY_CAREER: ExperienceLevel[] = ["student", "junior"];

const sectionOf = (content: IResumeContent, target: IEditTarget) => {
  for (const section of content.sections) {
    if (section.id === target.sectionId) return section;
    for (const entry of section.entries) {
      if (entry.id === target.entryId) return section;
      if (entry.bullets.some((bullet) => bullet.id === target.bulletId)) return section;
    }
  }
  return undefined;
};

const TECH_WORD = /^(?:[A-Za-z]+[.#+][\w.#+]*|[A-Za-z]*[a-z][A-Z]\w*|[A-Z]{2,}s?|[A-Z][a-z]+)$/;

const resumeWords = (content: IResumeContent) => {
  const words = new Set<string>();
  const add = (value?: string) => {
    for (const word of (value ?? "").toLowerCase().split(/[^\p{L}\p{N}.#+]+/u)) {
      if (word) words.add(word.replace(/\.+$/, ""));
    }
  };
  add(content.name);
  content.contact.forEach(add);
  for (const section of content.sections) {
    add(section.heading);
    for (const entry of section.entries) {
      [entry.title, entry.subtitle, entry.location, entry.dates, entry.link].forEach(add);
      entry.bullets.forEach((bullet) => add(bullet.text));
    }
  }
  return words;
};

const editDistance = (a: string, b: string) => {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current.push(Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost));
    }
    previous = current;
  }
  return previous[b.length];
};

const isKnown = (word: string, known: Set<string>) => {
  const lower = word.toLowerCase();
  if (known.has(lower)) return true;
  if (/\d/.test(lower) || lower.length < 5) return false;
  for (const other of known) {
    if (Math.abs(other.length - lower.length) <= 2 && editDistance(other, lower) <= 2) return true;
  }
  return false;
};

const bracketUnknownTools = (text: string, known: Set<string>, skipFirstWord = true) => {
  let first = skipFirstWord;
  return text.replace(/\[[^\]]*\]|[\p{L}\p{N}.#+]+/gu, (word) => {
    const isFirst = first;
    first = false;
    if (word.startsWith("[")) return word;
    const bare = word.replace(/\.+$/, "");
    const ending = word.slice(bare.length);
    if (!TECH_WORD.test(bare) && !/\d/.test(bare)) return word;
    if (isKnown(bare, known)) return word;
    if (isFirst && /^[A-Z][a-z]+$/.test(bare)) return word;
    return `[${bare}]${ending}`;
  });
};

const cleanAdd = (raw: AiObject, ids: ContentIds, content: IResumeContent, { adds }: CleanState): IFixEdit | null => {
  if (text(raw.kind) !== "bullet") return null;
  const entryId = ids.entries.get(text(raw.entryId));
  if (!entryId) return null;
  const target: IEditTarget = { kind: "bullet", entryId };

  const section = sectionOf(content, target);
  const entry = section?.entries.find((item) => item.id === entryId);
  if (!section || !entry || REFEREE_SECTION.test(section.heading)) return null;

  const added = adds.get(entryId) ?? 0;
  if (added >= MAX_ADDS_PER_ENTRY || entry.bullets.length + added >= CONTENT_LIMITS.bulletsPerEntry) return null;

  const given = limited(raw.text, CONTENT_LIMITS.bulletLength);
  const isListItem = LIST_SECTION.test(section.heading);
  const suggestion = bracketUnknownTools(given, resumeWords(content), !isListItem);
  if (!suggestion) return null;
  adds.set(entryId, added + 1);
  return { target, action: "add", original: "", suggestion, applied: false };
};

const bulletsIn = (content: IResumeContent, target: IEditTarget) => {
  for (const section of content.sections) {
    if (target.kind === "section" && section.id === target.sectionId) {
      return section.entries.flatMap((entry) => entry.bullets);
    }
    for (const entry of section.entries) {
      if (target.kind === "entry" && entry.id === target.entryId) return entry.bullets;
      const bullet = entry.bullets.find((item) => item.id === target.bulletId);
      if (target.kind === "bullet" && bullet) return [bullet];
    }
  }
  return [];
};

const stems = (value: string) =>
  value
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 4)
    .map((word) => word.slice(0, 4));

const PLACEHOLDER = /\[[^\]]*\]/g;
const NUMBER = /\d[\d,.]*(?:[kKmM]\+?|\+|%)?(?:\/\d+)?/g;
const MIN_KEPT_WITH_PLACEHOLDER = 0.7;
const MIN_REST_KEPT = 0.8;

const keepsNumbers = (original: string, suggestion: string) => {
  const visible = suggestion.replace(PLACEHOLDER, " ").toLowerCase();
  return (original.match(NUMBER) ?? []).every((number) => visible.includes(number.toLowerCase()));
};

const YEAR = /\b(19|20)\d{2}\b/g;

const keepsFieldNumbers = (field: EntryField | undefined, original: string, suggestion: string) => {
  if (field !== "dates") return keepsNumbers(original, suggestion);
  const years = (value: string) => (value.match(YEAR) ?? []).join(" ");
  return years(original) === years(suggestion);
};

const placeholdersIn = (value: string) => (value.match(PLACEHOLDER) ?? []).length;

const keptShare = (original: string, suggestion: string) => {
  const before = stems(original);
  if (!before.length) return 1;
  const after = new Set(stems(suggestion));
  return before.filter((stem) => after.has(stem)).length / before.length;
};

const firstWord = (value: string) => value.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
const afterFirstWord = (value: string) => value.trim().split(/\s+/).slice(1).join(" ");

const onlySwapsVerb = (original: string, suggestion: string) => {
  if (WEAK_OPENER.test(original) || LABEL_OPENER.test(original)) return false;
  if (firstWord(original) === firstWord(suggestion)) return false;
  if (placeholdersIn(suggestion) > placeholdersIn(original)) return false;
  return keptShare(afterFirstWord(original), afterFirstWord(suggestion)) >= MIN_REST_KEPT;
};

const isHonestRewrite = (original: string, suggestion: string) => {
  if (!keepsNumbers(original, suggestion)) return false;
  const minimum = placeholdersIn(suggestion) > placeholdersIn(original) ? MIN_KEPT_WITH_PLACEHOLDER : MIN_KEPT_SHARE;
  if (keptShare(afterFirstWord(original), suggestion) < minimum) return false;
  return !onlySwapsVerb(original, suggestion);
};

const wordCountOf = (value: string) => value.split(/\s+/).filter(Boolean).length;

const MAX_CHOICES = 3;

const HIGH_SCHOOL = /\b(a-?levels?|as-?levels?|gcses?|gcse’s|igcse|o-?levels?|spm|stpm|uec|high school|secondary|sixth form|ib diploma)\b/i;
const SCHOOL_TOPIC = /high school|a-?levels?|gcse|secondary|spm|stpm|school (grades|results|details)/i;
const GRADE = /\(\s*(A\*|[A-F][+-]?)\s*\)/g;
const GRADE_ORDER = ["A*", "A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D", "E", "F"];

const isHighSchool = (entry: IEntry) => HIGH_SCHOOL.test(`${entry.title ?? ""} ${entry.subtitle ?? ""}`);

const isSchoolTarget = (section: ISection, target: IEditTarget) => {
  if (!EDUCATION_SECTION.test(section.heading)) return false;
  return section.entries.some(
    (entry) =>
      isHighSchool(entry) &&
      (entry.id === target.entryId || entry.bullets.some((bullet) => bullet.id === target.bulletId)),
  );
};

const REPEATED_CHARACTER = /(.)\1{7,}/;
const MAX_GROWTH = 1.6;
const MAX_EXTRA_LENGTH = 120;

const isGarbage = (original: string, option: string) =>
  REPEATED_CHARACTER.test(option) || option.length > original.length * MAX_GROWTH + MAX_EXTRA_LENGTH;

const bulletOptions = (given: unknown[], original: string, content: IResumeContent) => {
  const known = resumeWords(content);
  const options: string[] = [];
  for (const value of given) {
    const option = limited(value, CONTENT_LIMITS.bulletLength);
    if (!option || option === original || isGarbage(original, option)) continue;
    if (!isHonestRewrite(original, option)) continue;
    const bracketed = bracketUnknownTools(option, known);
    if (!options.includes(bracketed)) options.push(bracketed);
    if (options.length === MAX_CHOICES) break;
  }
  return options;
};

const cleanEdit = (raw: AiObject, ids: ContentIds, content: IResumeContent, state: CleanState): IFixEdit | null => {
  const action = text(raw.action) as EditAction;
  if (action === "add") return cleanAdd(raw, ids, content, state);

  const target = readEditTarget(raw, ids);
  if (!target) return null;
  const section = sectionOf(content, target);
  if (section && REFEREE_SECTION.test(section.heading)) return null;
  if (section && isSchoolTarget(section, target)) return null;

  if (action === "remove" && !REMOVABLE.includes(target.kind)) return null;
  if (action === "rewrite" && !REWRITABLE.includes(target.kind)) return null;
  if (action !== "remove" && action !== "rewrite") return null;

  const original = targetText(content, target);
  if (original === null) return null;
  if (target.kind === "contact" && isHandledByCode(original)) return null;
  if (target.kind === "section" && action === "remove") {
    if (!FILLER_SECTION.test(original) || KEEP_SECTION.test(original)) return null;
  }

  const touched = bulletsIn(content, target);
  if (touched.some((bullet) => state.locked.has(bullet.id))) return null;

  const inExperience = Boolean(
    section && EXPERIENCE_SECTION.test(section.heading) && !FILLER_SECTION.test(section.heading),
  );
  if (action === "remove" && inExperience) {
    if (target.kind === "entry") return null;
    if (target.kind === "bullet" && wordCountOf(original) > MAX_FRAGMENT_WORDS) return null;
  }

  if (action === "remove") {
    const isHobbyLine = target.kind === "bullet" && Boolean(section && FILLER_SECTION.test(section.heading));
    const cost = target.kind === "contact" || isHobbyLine ? 0 : Math.max(1, touched.length);
    if (cost > state.removalsLeft) return null;
    state.removalsLeft -= cost;
    return { target, action, original, applied: false };
  }

  if (target.kind === "bullet") {
    const options = bulletOptions([raw.text], original, content);
    if (!options.length) return null;
    const edit: IFixEdit = { target, action, original, suggestion: options[0], applied: false };
    if (options.length > 1) edit.choices = options;
    return edit;
  }

  const suggestion = limited(raw.text, rewriteLimit(target.kind));
  if (target.kind === "field" && !keepsFieldNumbers(target.field, original, suggestion)) return null;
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
  const firstItem = content.contact[first.index];
  let rest = firstItem;
  for (const phone of phones) if (phone.index === first.index) rest = rest.replace(phone.number, "");
  if (firstItem !== first.number && phones[1].index === first.index && isLabel(rest)) {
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

const labelFix = (content: IResumeContent, skip: CodeFix | null): CodeFix | null => {
  const taken = new Set(skip?.edits.map((edit) => edit.target.index));
  const edits: IFixEdit[] = [];
  content.contact.forEach((item, index) => {
    if (taken.has(index)) return;
    const numbers = phoneNumbers(item);
    const value = item.match(EMAIL)?.[0] ?? (numbers.length === 1 ? numbers[0] : undefined);
    if (!value || value === item.trim()) return;
    if (EMAIL.test(item) && numbers.length) return;
    if (isLabel(item.replace(value, ""))) edits.push(contactEdit(content, index, value));
  });
  if (!edits.length) return null;
  return {
    title: "Remove contact labels",
    hint: "Words like \"Email\" or \"Tel\" take space. Recruiters can tell an email or phone number at a glance.",
    edits,
    status: "open",
    topic: /label/i,
  };
};

const ON_REQUEST = /on request|upon request|when requested|available/i;

const refereeFix = (content: IResumeContent, level: ExperienceLevel): CodeFix | null => {
  const section = content.sections.find((item) => REFEREE_SECTION.test(item.heading));
  if (!section) return null;

  const entryText = (entry: IEntry) =>
    [entry.title, entry.subtitle, ...entry.bullets.map((bullet) => bullet.text)].filter(Boolean).join(" ");
  const hasContact = (entry: IEntry) => {
    const words = entryText(entry);
    return EMAIL.test(words) || phoneNumbers(words).length > 0;
  };
  const referees = section.entries.filter((entry) => entryText(entry));
  const withContact = referees.filter(hasContact);
  const onRequest = ON_REQUEST.test(referees.map(entryText).join(" "));
  const topic = REFEREE_SECTION;
  const removeSection: IFixEdit = {
    target: { kind: "section", sectionId: section.id },
    action: "remove",
    original: section.heading,
    applied: false,
  };

  if (!withContact.length && onRequest) {
    return {
      title: "Remove \"references on request\"",
      hint: "Recruiters assume references are available. Add 2 referees with contact details, or leave this out.",
      edits: [removeSection],
      status: "open",
      topic,
    };
  }

  if (!EARLY_CAREER.includes(level)) {
    return {
      title: "Remove the referees section",
      hint: "At your level, references are given when an employer asks, so this space is better used for experience.",
      edits: [removeSection],
      status: "open",
      topic,
    };
  }

  if (referees.length > 3) {
    return {
      title: "Keep two or three referees",
      hint: "Two or three referees are enough. Keep the ones who know your work best.",
      edits: referees.slice(3).map((entry) => ({
        target: { kind: "entry", entryId: entry.id },
        action: "remove",
        original: entryText(entry).slice(0, 120),
        applied: false,
      })),
      status: "open",
      topic,
    };
  }

  if (withContact.length < referees.length) {
    return {
      title: "Add contact details for referees",
      hint: "Give an email or phone number for each referee so employers can reach them.",
      edits: [],
      status: "open",
      topic,
    };
  }

  return null;
};

const RESULTS_TITLE = "Add results to your bullets";
const MAX_MISSING_SHARE = 0.15;
const MIN_RESULT_WORDS = 4;

const PROJECT_SECTION = /project/i;
const PROJECT_RESULT = "[add a result: how many it handles, how fast it is, or test coverage]";
const JOB_RESULT = "[add a result: how many people used it, or time or money saved]";
const MAX_RESULT_EDITS = 10;

const withResultPlaceholder = (text: string, isProject: boolean) =>
  `${text.replace(/[\s.;,]+$/, "")}, ${isProject ? PROJECT_RESULT : JOB_RESULT}`;

const projectBulletIds = (content: IResumeContent) => {
  const ids = new Set<string>();
  for (const section of content.sections) {
    if (!PROJECT_SECTION.test(section.heading)) continue;
    for (const entry of section.entries) entry.bullets.forEach((bullet) => ids.add(bullet.id));
  }
  return ids;
};

type ResultOptions = Map<string, string[]>;

const RESULTS_TOPIC = /\b(add|show)\b.*\bresults?\b/i;

const readResultOptions = (value: unknown, ids: ContentIds, content: IResumeContent): ResultOptions => {
  const options: ResultOptions = new Map();
  for (const item of objects(value)) {
    const bullet = ids.bullets.get(text(item.bulletId));
    if (!bullet || HAS_RESULT.test(bullet.text) || options.has(bullet.id)) continue;
    const given = Array.isArray(item.options) ? item.options : [];
    const cleaned = bulletOptions(given, bullet.text, content);
    if (cleaned.length) options.set(bullet.id, cleaned);
  }
  return options;
};

const foldIntoOptions = (edits: IFixEdit[], options: ResultOptions) => {
  for (const edit of edits) {
    const bulletId = edit.target.bulletId;
    if (edit.action !== "rewrite" || edit.target.kind !== "bullet" || !bulletId || !edit.suggestion) continue;
    const current = options.get(bulletId) ?? [];
    if (!current.includes(edit.suggestion)) options.set(bulletId, [edit.suggestion, ...current].slice(0, MAX_CHOICES));
  }
};

const resultsFix = (content: IResumeContent, fixes: Omit<IFix, "id">[], options: ResultOptions): CodeFix | null => {
  const bullets = workBulletItems(content);
  if (bullets.length < MIN_BULLETS_FOR_IMPACT) return null;
  const missing = bullets.filter((bullet) => !HAS_RESULT.test(bullet.text));
  if (missing.length / bullets.length <= MAX_MISSING_SHARE) return null;
  const worthAsking = missing.filter((bullet) => wordCountOf(bullet.text) >= MIN_RESULT_WORDS);

  const taken = new Set<string>();
  for (const fix of fixes) {
    for (const edit of fix.edits) {
      if (edit.target.bulletId) taken.add(edit.target.bulletId);
    }
  }
  const open = worthAsking.filter((bullet) => !taken.has(bullet.id));
  open.sort((a, b) => Number(options.has(b.id)) - Number(options.has(a.id)));
  if (!open.length) return null;

  const projects = projectBulletIds(content);
  const edits: IFixEdit[] = open.slice(0, MAX_RESULT_EDITS).map((bullet) => {
    const given = options.get(bullet.id);
    const edit: IFixEdit = {
      target: { kind: "bullet", bulletId: bullet.id },
      action: "rewrite",
      original: bullet.text,
      suggestion: given?.[0] ?? withResultPlaceholder(bullet.text, projects.has(bullet.id)),
      applied: false,
    };
    if (given && given.length > 1) edit.choices = given;
    return edit;
  });

  return {
    title: RESULTS_TITLE,
    hint: `${missing.length} of ${bullets.length} bullets show no result. Pick the result that's true for each, replace the brackets with your real numbers, or untick the ones you can't measure.`,
    edits,
    status: "open",
    topic: /^$/,
  };
};

const MAX_DETAIL_EDITS = 10;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

const DETAIL_HINTS = {
  job: {
    title: "[your job title, e.g. Bartender]",
    location: "[city, e.g. London]",
    dates: "[start – end, e.g. Jun 2023 – Present]",
  },
  education: {
    title: "[your degree, e.g. BSc Computer Science]",
    dates: "[start – end, e.g. Sep 2021 – Jun 2025]",
  },
} as const;

const detailsFix = (content: IResumeContent): CodeFix | null => {
  const edits: IFixEdit[] = [];
  for (const section of content.sections) {
    if (!hasRoleAndPlace(section.heading) || FILLER_SECTION.test(section.heading)) continue;
    const hints: Partial<Record<EntryField, string>> = EDUCATION_SECTION.test(section.heading)
      ? DETAIL_HINTS.education
      : DETAIL_HINTS.job;
    for (const entry of section.entries) {
      if (!entry.title && !entry.subtitle) continue;
      for (const [field, hint] of Object.entries(hints) as [EntryField, string][]) {
        if (entry[field]) continue;
        edits.push({
          target: { kind: "field", entryId: entry.id, field },
          action: "rewrite",
          original: "",
          suggestion: hint,
          applied: false,
        });
      }
    }
  }
  if (!edits.length) return null;
  return {
    title: "Complete your entry details",
    hint: `Recruiters look for a job title, place and dates on every role. ${plural(edits.length, "detail")} ${edits.length === 1 ? "is" : "are"} missing.`,
    edits: edits.slice(0, MAX_DETAIL_EDITS),
    status: "open",
    topic: /\b(missing|add)\b.*\b(job title|title|position|location|city|dates?)\b/i,
  };
};

const AWARD = /award|prize|scholar|medal|distinction|dean/i;

const gradesIn = (text: string) => text.match(GRADE) ?? [];

const gradeCounts = (bullets: IBullet[]) => {
  const counts = new Map<string, number>();
  for (const bullet of bullets) {
    for (const match of bullet.text.matchAll(GRADE)) counts.set(match[1], (counts.get(match[1]) ?? 0) + 1);
  }
  return [...counts]
    .sort(([a], [b]) => GRADE_ORDER.indexOf(a) - GRADE_ORDER.indexOf(b))
    .map(([grade, count]) => `${count}${grade}`)
    .join(", ");
};

const schoolFix = (content: IResumeContent, level: ExperienceLevel): CodeFix | null => {
  const education = content.sections.find((section) => EDUCATION_SECTION.test(section.heading));
  if (!education) return null;
  const school = education.entries.find(isHighSchool);
  const hasDegree = education.entries.some((entry) => !isHighSchool(entry) && (entry.title || entry.subtitle));
  if (!school || !hasDegree) return null;

  if (level !== "student") {
    return {
      title: "Remove high school details",
      hint: "Once you have a degree, recruiters look at that instead of school results.",
      edits: [
        {
          target: { kind: "entry", entryId: school.id },
          action: "remove",
          original: [school.title, school.subtitle].filter(Boolean).join(" · "),
          applied: false,
        },
      ],
      status: "open",
      topic: SCHOOL_TOPIC,
    };
  }

  const gradeLines = school.bullets.filter((bullet) => gradesIn(bullet.text).length > 0);
  const totalGrades = gradeLines.reduce((total, bullet) => total + gradesIn(bullet.text).length, 0);
  if (gradeLines.length < 2 || totalGrades < 2) return null;

  const [first, ...rest] = gradeLines;
  return {
    title: "Shorten your school grades",
    hint: "List grades as counts, such as 2A, 7B, instead of one line per subject. Keep any award.",
    edits: [
      { target: { kind: "bullet", bulletId: first.id }, action: "rewrite", original: first.text, suggestion: `Grades: ${gradeCounts(gradeLines)}`, applied: false },
      ...rest
        .filter((bullet) => !AWARD.test(bullet.text))
        .map((bullet): IFixEdit => ({ target: { kind: "bullet", bulletId: bullet.id }, action: "remove", original: bullet.text, applied: false })),
    ],
    status: "open",
    topic: SCHOOL_TOPIC,
  };
};

const RESPONSIBILITY_HEADING = /positions? of responsibility/i;
const HOBBY_LINE =
  /\b(playing|plays?|reading|cooking|baking|cinema|movies|films?|socialising|socializing|travel(l?ing)?|watching|music|guitar|piano|singing|dancing|gaming|video games|hiking|swimming|cycling|gym|squash|tennis|badminton|photography|drawing|painting|gardening|shopping|novels?|friends)\b/i;
const ACHIEVEMENT_LINE =
  /\b(prefect|captain|president|chair|treasurer|secretary|lead|leader|team|squad|competitive(ly)?|league|xi|award|medal|prize|champion|duke of edinburgh|volunteer(ed|ing)?|society|committee|organis(ed|er)|founded|coach(ed)?|mentor(ed)?|tutor(ed)?|represent(ed)?)\b/i;

const isHobbyLine = (text: string) => HOBBY_LINE.test(text) && !ACHIEVEMENT_LINE.test(text);

const hobbiesFix = (content: IResumeContent): CodeFix | null => {
  const edits: IFixEdit[] = [];
  for (const section of content.sections) {
    if (!FILLER_SECTION.test(section.heading) || !KEEP_SECTION.test(section.heading)) continue;
    for (const entry of section.entries) {
      for (const bullet of entry.bullets) {
        if (!isHobbyLine(bullet.text)) continue;
        edits.push({ target: { kind: "bullet", bulletId: bullet.id }, action: "remove", original: bullet.text, applied: false });
      }
    }
  }
  if (!edits.length) return null;
  return {
    title: "Remove hobbies, keep your achievements",
    hint: "Hobbies take space recruiters skip. Keep the roles, teams and awards, which show responsibility.",
    edits,
    status: "open",
    topic: /\b(hobb|leisure|interests?|personal activit)/i,
  };
};

const renameFix = (content: IResumeContent): CodeFix | null => {
  const section = content.sections.find((item) => FILLER_SECTION.test(item.heading) && KEEP_SECTION.test(item.heading));
  if (!section) return null;
  const heading = RESPONSIBILITY_HEADING.test(section.heading) ? "Positions of Responsibility" : "Activities and Leadership";
  if (heading === section.heading) return null;
  return {
    title: "Rename this section",
    hint: "Once the hobbies are gone, this heading tells recruiters these are achievements.",
    edits: [
      { target: { kind: "heading", sectionId: section.id }, action: "rewrite", original: section.heading, suggestion: heading, applied: false },
    ],
    status: "open",
    topic: /\b(rename|heading)\b/i,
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

export const cleanReviewFixes = (
  value: unknown,
  ids: ContentIds,
  content: IResumeContent,
  level: ExperienceLevel = "mid",
  locked: Set<string> = new Set(),
  results: unknown = [],
) => {
  const options = readResultOptions(results, ids, content);
  const usedTargets = new Set<string>();
  const bulletCount = content.sections.reduce(
    (total, section) => total + section.entries.reduce((sum, entry) => sum + entry.bullets.length, 0),
    0,
  );
  const state: CleanState = {
    adds: new Map(),
    locked,
    removalsLeft: Math.max(MIN_REMOVALS, Math.floor(bulletCount * REMOVAL_SHARE)),
  };
  const fixes: Omit<IFix, "id">[] = [];
  const codeFixes: CodeFix[] = [];
  const phones = phoneFix(content);
  const found = [
    addressFix(content),
    phones,
    labelFix(content, phones),
    emailFix(content),
    refereeFix(content, level),
    detailsFix(content),
    schoolFix(content, level),
    hobbiesFix(content),
    renameFix(content),
  ];
  for (const fix of found) {
    if (!fix) continue;
    codeFixes.push(fix);
    for (const edit of fix.edits) usedTargets.add(targetKey(edit.target));
  }

  for (const fix of objects(value)) {
    if (fixes.length + codeFixes.length >= MAX_REVIEW_FIXES) break;
    const title = shown(fix.title, MAX_TITLE_LENGTH);
    const hint = shown(fix.hint, MAX_NOTE_LENGTH);
    if (!title || !hint) continue;

    const rawEdits = objects(fix.edits).slice(0, MAX_EDITS_PER_FIX);
    const edits: IFixEdit[] = [];
    const keys: string[] = [];
    for (const raw of rawEdits) {
      const edit = cleanEdit(raw, ids, content, state);
      if (!edit) continue;
      if (edit.action === "add") {
        edits.push(edit);
        continue;
      }
      const key = targetKey(edit.target);
      if (usedTargets.has(key) || keys.includes(key)) continue;
      keys.push(key);
      edits.push(edit);
    }

    const onlyRewrites = edits.every((edit) => edit.action === "rewrite" && edit.target.kind === "bullet");
    if (RESULTS_TOPIC.test(title) && edits.length && onlyRewrites) {
      foldIntoOptions(edits, options);
      continue;
    }
    if (rawEdits.length && !edits.length) continue;
    if (!edits.length && codeFixes.some((code) => code.topic.test(title))) continue;
    if (!edits.length && REFEREE_SECTION.test(title)) continue;
    if (!edits.length && SCHOOL_TOPIC.test(title)) continue;
    for (const key of keys) usedTargets.add(key);
    fixes.push({ title, hint, edits, status: "open" });
  }

  const resultsRows = resultsFix(content, fixes, options);
  if (resultsRows && fixes.length + codeFixes.length < MAX_REVIEW_FIXES) codeFixes.push(resultsRows);
  for (const { topic, ...fix } of codeFixes) fixes.push(fix);
  return fixes.map((fix, index) => ({ id: `f${index + 1}`, ...fix }));
};
