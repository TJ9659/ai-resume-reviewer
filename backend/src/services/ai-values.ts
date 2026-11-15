

export type AiObject = Record<string, unknown>;

export const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export const limited = (value: unknown, maxLength: number) => text(value).slice(0, maxLength).trim();

const ID_AFTER_BULLET = /\b(bullets?)\s*\[?\b[bes]\d+(?:e\d+)?\b\]?/gi;
const BARE_ID = /\s*\[?\b[bs]\d+(?:e\d+)?\b\]?/g;

const withoutIds = (value: string) =>
  value
    .replace(ID_AFTER_BULLET, (_, word: string) => (word[0] === "B" ? "This bullet" : "one bullet"))
    .replace(BARE_ID, "")
    .replace(/\s{2,}/g, " ")
    .trim();

export const shown = (value: unknown, maxLength: number) => withoutIds(limited(value, maxLength));

export const objects = (value: unknown): AiObject[] =>
  Array.isArray(value)
    ? value.filter((item): item is AiObject => typeof item === "object" && item !== null)
    : [];

export const wordCountOf = (value: string) => value.split(/\s+/).filter(Boolean).length;

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
