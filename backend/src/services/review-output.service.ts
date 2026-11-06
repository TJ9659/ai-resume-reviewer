import { CATEGORY_KEYS, CATEGORY_WEIGHTS, CategoryKey } from "../constants/categories";
import { ICategoryFeedback, IFix } from "../models/review.model";
import { IBullet, IEntry, IResumeContent, ISection } from "../models/resume.model";

type AiObject = Record<string, unknown>;

const MAX_SAMPLE_FIXES = 5;
const MAX_REVIEW_FIXES = 8;

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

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
      return [key, { score: clampScore(item.score), comment: text(item.comment) }];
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
    .map((fix) => ({ title: text(fix.title), hint: text(fix.hint) }))
    .filter((fix) => fix.title && fix.hint)
    .slice(0, MAX_SAMPLE_FIXES);

export const cleanResume = (value: unknown) => {
  const resume = (typeof value === "object" && value !== null ? value : {}) as AiObject;
  const bulletIds = new Map<string, IBullet>();
  let bulletCount = 0;

  const sections: ISection[] = objects(resume.sections)
    .map((section, sectionIndex) => {
      const sectionId = `s${sectionIndex + 1}`;

      const entries: IEntry[] = objects(section.entries)
        .map((entry, entryIndex) => {
          const bullets: IBullet[] = objects(entry.bullets)
            .filter((bullet) => text(bullet.text))
            .map((bullet) => {
              bulletCount += 1;
              const cleaned = { id: `b${bulletCount}`, text: text(bullet.text) };
              const aiId = text(bullet.id);
              if (aiId && !bulletIds.has(aiId)) bulletIds.set(aiId, cleaned);
              return cleaned;
            });

          return {
            id: `${sectionId}e${entryIndex + 1}`,
            title: text(entry.title) || undefined,
            subtitle: text(entry.subtitle) || undefined,
            location: text(entry.location) || undefined,
            dates: text(entry.dates) || undefined,
            bullets,
          };
        })
        .filter((entry) => entry.title || entry.subtitle || entry.bullets.length);

      return { id: sectionId, heading: text(section.heading), entries };
    })
    .filter((section) => section.heading);

  const cleaned: IResumeContent = {
    name: text(resume.name),
    contact: (Array.isArray(resume.contact) ? resume.contact : []).map(text).filter(Boolean),
    sections,
  };

  return { resume: cleaned, bulletIds };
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
  bulletIds: Map<string, IBullet>,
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

  const keptIds = new Map(
    [...bulletIds].filter(([, bullet]) => !removeIds.has(bullet.id)),
  );

  return { content: { ...content, sections }, bulletIds: keptIds };
};

export const bulletMap =(content: IResumeContent) =>
  new Map(
    content.sections
      .flatMap((section) => section.entries.flatMap((entry) => entry.bullets))
      .map((bullet): [string, IBullet] => [bullet.id, bullet]),
  );

export const cleanReviewFixes =(value: unknown, bulletIds: Map<string, IBullet>) => {
  const usedBullets = new Set<string>();
  const fixes: IFix[] = [];

  for (const fix of objects(value)) {
    const title = text(fix.title);
    const hint = text(fix.hint);
    if (!title || !hint) continue;

    const bullet = bulletIds.get(text(fix.bulletId));
    const suggestion = text(fix.suggestion);

    if (bullet && suggestion && suggestion !== bullet.text) {
      if (usedBullets.has(bullet.id)) continue;
      usedBullets.add(bullet.id);
      fixes.push({
        id: `f${fixes.length + 1}`,
        title,
        hint,
        bulletId: bullet.id,
        original: bullet.text,
        suggestion,
        status: "open",
      });
    } else {
      fixes.push({ id: `f${fixes.length + 1}`, title, hint, status: "open" });
    }

    if (fixes.length === MAX_REVIEW_FIXES) break;
  }

  return fixes;
};
