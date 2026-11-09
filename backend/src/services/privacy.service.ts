import { EMAIL, PHONE, STREET_ADDRESS } from "../constants/contact-patterns";

export type Restore = Map<string, string>;

const EMAIL_ALL = new RegExp(EMAIL.source, "g");
const PHONE_ALL = new RegExp(PHONE.source, "g");
const ADDRESS_ALL = new RegExp(`${STREET_ADDRESS.source}[^|\\n]*`, "gi");
const LINK_ALL =
  /(?:https?:\/\/)?(?:www\.)?(?:[\w-]+\.)+(?:com|dev|io|me|net|org|app|my|co|ai|sg|tech|site|page|xyz)(?![\w-])(?:\/[^\s|,;()<>\]]*)?/g;
const YEAR_RANGE = /(19|20)\d{2}\s*[-–]\s*(19|20)\d{2}/;
const MIN_PHONE_DIGITS = 9;
const NAME_LINE = /^\p{L}[\p{L}.'-]*(\s+\p{L}[\p{L}.'-]*){1,3}$/u;
const NOT_A_NAME = /\b(resume|résumé|cv|curriculum|vitae)\b/i;
const MAX_NAME_LENGTH = 40;

const countDigits = (text: string) => text.replace(/\D/g, "").length;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const guessName = (text: string) => {
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.length <= MAX_NAME_LENGTH && NAME_LINE.test(trimmed) && !NOT_A_NAME.test(trimmed)) {
      return trimmed;
    }
    return "";
  }
  return "";
};

const linkSite = (link: string) =>
  link.replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0].toLowerCase();

export const hideDetails = (text: string, knownName?: string) => {
  const restore: Restore = new Map();
  const tokens = new Map<string, string>();
  const counts: Record<string, number> = {};

  const tokenFor = (kind: string, value: string, label?: string) => {
    const existing = tokens.get(value);
    if (existing) return existing;

    counts[kind] = (counts[kind] ?? 0) + 1;
    const id = `${kind}_${counts[kind]}`;
    const token = label ? `[${id} ${label}]` : `[${id}]`;
    tokens.set(value, token);
    restore.set(token, value);
    if (label) restore.set(`[${id}]`, value);
    return token;
  };

  let hidden = text.replace(EMAIL_ALL, (email) => tokenFor("EMAIL", email));

  hidden = hidden.replace(LINK_ALL, (match) => {
    const link = match.replace(/[.]+$/, "");
    const ending = match.slice(link.length);
    const isPersonal = /^https?:\/\//.test(link) || /^www\./.test(link) || link.includes("/");
    if (!isPersonal) return match;
    return tokenFor("LINK", link, linkSite(link)) + ending;
  });

  hidden = hidden.replace(ADDRESS_ALL, (address) => tokenFor("STREET_ADDRESS", address));

  hidden = hidden.replace(PHONE_ALL, (match) => {
    if (countDigits(match) < MIN_PHONE_DIGITS || YEAR_RANGE.test(match)) return match;
    return tokenFor("PHONE", match);
  });

  const name = (knownName ?? guessName(hidden)).trim();
  if (name) {
    const nameAlone = new RegExp(`(?<!\\p{L})${escapeRegExp(name)}(?!\\p{L})`, "gu");
    hidden = hidden.replace(nameAlone, () => tokenFor("NAME", name));
  }

  return { text: hidden, restore };
};

export type HiddenText = ReturnType<typeof hideDetails>;

const restoreText = (text: string, restore: Restore) => {
  let result = text;
  for (const [token, value] of restore) {
    result = result.split(token).join(value);
  }
  return result;
};

export const restoreDetails = <T>(value: T, restore: Restore): T => {
  if (typeof value === "string") return restoreText(value, restore) as T;

  if (Array.isArray(value)) {
    const list: unknown[] = [];
    for (const item of value) list.push(restoreDetails(item, restore));
    return list as T;
  }

  if (typeof value === "object" && value !== null) {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) result[key] = restoreDetails(item, restore);
    return result as T;
  }

  return value;
};
