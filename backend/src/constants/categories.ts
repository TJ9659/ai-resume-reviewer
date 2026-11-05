export const CATEGORY_KEYS = [
  "impact",
  "relevance",
  "actionVerbs",
  "structure",
  "brevity",
  "language",
  "contact",
] as const;

export type CategoryKey = (typeof CATEGORY_KEYS)[number];

export const CATEGORY_WEIGHTS: Record<CategoryKey, number> = {
  impact: 20,
  relevance: 20,
  actionVerbs: 15,
  structure: 15,
  brevity: 10,
  language: 10,
  contact: 10,
};
