import { EntryField } from "../models/review.model";
import { IResumeContent } from "../models/resume.model";
import { CONTENT_LIMITS } from "./resume-content.service";
import { LABEL_OPENER, WEAK_OPENER } from "../constants/bullet-patterns";
import { limited } from "./ai-values";

const MIN_KEPT_SHARE = 0.4;
const TECH_WORD = /^(?:[A-Za-z]+[.#+][\w.#+]*|[A-Za-z]*[a-z][A-Z]\w*|[A-Z]{2,}s?|[A-Z][a-z]+)$/;

export const resumeWords = (content: IResumeContent) => {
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

export const bracketUnknownTools = (text: string, known: Set<string>, skipFirstWord = true) => {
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

const stems = (value: string) =>
  value
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 4)
    .map((word) => word.slice(0, 4));

const PLACEHOLDER = /\[[^\]]+\]/g;

export const hasPlaceholder = (value: string) => /\[[^\]]+\]/.test(value);
const NUMBER = /\d[\d,.]*(?:[kKmM]\+?|\+|%)?(?:\/\d+)?/g;
const MIN_KEPT_WITH_PLACEHOLDER = 0.7;
const MIN_REST_KEPT = 0.8;

const keepsNumbers = (original: string, suggestion: string) => {
  const visible = suggestion.replace(PLACEHOLDER, " ").toLowerCase();
  return (original.match(NUMBER) ?? []).every((number) => visible.includes(number.toLowerCase()));
};

const YEAR = /\b(19|20)\d{2}\b/g;

export const keepsFieldNumbers = (field: EntryField | undefined, original: string, suggestion: string) => {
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

export const MAX_CHOICES = 3;

const REPEATED_CHARACTER = /(.)\1{7,}/;
const MAX_GROWTH = 1.6;
const MAX_EXTRA_LENGTH = 120;

const isGarbage = (original: string, option: string) =>
  REPEATED_CHARACTER.test(option) || option.length > original.length * MAX_GROWTH + MAX_EXTRA_LENGTH;

export const bulletOptions = (given: unknown[], original: string, content: IResumeContent) => {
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
