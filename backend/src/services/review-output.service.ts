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
import { IResumeContent } from "../models/resume.model";
import { targetKey, targetText } from "./fix-edits.service";
import { CONTENT_LIMITS } from "./resume-content.service";
import { ExperienceLevel } from "../constants/targets";
import {
  isExperienceSection,
  isFillerSection,
  isRefereeSection,
  isSkillsSection,
  KEEP_HEADING,
  REFEREE_HEADING,
} from "../constants/section-headings";
import { isHandledByCode } from "../constants/contact-patterns";
import { AiObject, limited, objects, shown, text, wordCountOf } from "./ai-values";
import { ContentIds } from "./resume-copy.service";
import { bracketUnknownTools, bulletOptions, keepsFieldNumbers, resumeWords } from "./edit-guards";
import {
  addressFix,
  CodeFix,
  detailsFix,
  emailFix,
  foldIntoOptions,
  hobbiesFix,
  isSchoolTarget,
  labelFix,
  phoneFix,
  readResultOptions,
  refereeFix,
  renameFix,
  RESULTS_TOPIC,
  resultsFix,
  SCHOOL_TOPIC,
  schoolFix,
} from "./code-fixes.service";

const MAX_SAMPLE_FIXES = 5;
const MAX_REVIEW_FIXES = 20;

const MAX_TITLE_LENGTH = 120;
const MAX_NOTE_LENGTH = 400;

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

const MAX_EDITS_PER_FIX = 10;
const REMOVABLE: EditKind[] = ["bullet", "entry", "section", "contact"];
const REWRITABLE: EditKind[] = ["bullet", "field", "heading", "name", "contact"];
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

const MAX_ADDS_PER_ENTRY = 2;
const MAX_FRAGMENT_WORDS = 5;
const MIN_REMOVALS = 3;
const REMOVAL_SHARE = 0.2;

interface CleanState {
  adds: Map<string, number>;
  locked: Set<string>;
  removalsLeft: number;
  keepGrades: boolean;
}

const DEGREE_GRADE = /\b(c?gpa|grade point|cumulative grade|first class|second class|honours)\b/i;
const KEEPS_GRADES: ExperienceLevel[] = ["student", "junior"];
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

const cleanAdd = (raw: AiObject, ids: ContentIds, content: IResumeContent, { adds }: CleanState): IFixEdit | null => {
  if (text(raw.kind) !== "bullet") return null;
  const entryId = ids.entries.get(text(raw.entryId));
  if (!entryId) return null;
  const target: IEditTarget = { kind: "bullet", entryId };

  const section = sectionOf(content, target);
  const entry = section?.entries.find((item) => item.id === entryId);
  if (!section || !entry || isRefereeSection(section.heading)) return null;

  const added = adds.get(entryId) ?? 0;
  if (added >= MAX_ADDS_PER_ENTRY || entry.bullets.length + added >= CONTENT_LIMITS.bulletsPerEntry) return null;

  const given = limited(raw.text, CONTENT_LIMITS.bulletLength);
  const isListItem = isSkillsSection(section.heading);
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

const cleanEdit = (raw: AiObject, ids: ContentIds, content: IResumeContent, state: CleanState): IFixEdit | null => {
  const action = text(raw.action) as EditAction;
  if (action === "add") return cleanAdd(raw, ids, content, state);

  const target = readEditTarget(raw, ids);
  if (!target) return null;
  const section = sectionOf(content, target);
  if (section && isRefereeSection(section.heading)) return null;
  if (section && isSchoolTarget(section, target)) return null;

  if (action === "remove" && !REMOVABLE.includes(target.kind)) return null;
  if (action === "remove" && state.keepGrades && DEGREE_GRADE.test(targetText(content, target) ?? "")) return null;
  if (action === "rewrite" && !REWRITABLE.includes(target.kind)) return null;
  if (action !== "remove" && action !== "rewrite") return null;

  const original = targetText(content, target);
  if (original === null) return null;
  if (target.kind === "contact" && isHandledByCode(original)) return null;
  if (target.kind === "section" && action === "remove") {
    if (!isFillerSection(original) || KEEP_HEADING.test(original)) return null;
  }

  const touched = bulletsIn(content, target);
  if (touched.some((bullet) => state.locked.has(bullet.id))) return null;

  const inExperience = Boolean(section && isExperienceSection(section.heading));
  if (action === "remove" && inExperience) {
    if (target.kind === "entry") return null;
    if (target.kind === "bullet" && wordCountOf(original) > MAX_FRAGMENT_WORDS) return null;
  }

  if (action === "remove") {
    const isFillerLine = target.kind === "bullet" && Boolean(section && isFillerSection(section.heading));
    const cost = target.kind === "contact" || isFillerLine ? 0 : Math.max(1, touched.length);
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
    keepGrades: KEEPS_GRADES.includes(level),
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
    if (!edits.length && codeFixes.some((code) => code.topic?.test(title))) continue;
    if (!edits.length && REFEREE_HEADING.test(title)) continue;
    if (!edits.length && SCHOOL_TOPIC.test(title)) continue;
    if (!edits.length && state.keepGrades && DEGREE_GRADE.test(title)) continue;
    for (const key of keys) usedTargets.add(key);
    fixes.push({ title, hint, edits, status: "open" });
  }

  const resultsRows = resultsFix(content, fixes, options);
  if (resultsRows && fixes.length + codeFixes.length < MAX_REVIEW_FIXES) codeFixes.push(resultsRows);
  for (const { topic, ...fix } of codeFixes) fixes.push(fix);
  return fixes.map((fix, index) => ({ id: `f${index + 1}`, ...fix }));
};
