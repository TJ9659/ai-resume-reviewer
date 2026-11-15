import { CategoryKey } from "../constants/categories";
import { ExperienceLevel } from "../constants/targets";
import { ICategoryFeedback } from "../models/review.model";
import { IResumeContent } from "../models/resume.model";
import { EMAIL, LINK_URL, PHONE, STREET_ADDRESS } from "../constants/contact-patterns";
import { LABEL_OPENER, WEAK_OPENER } from "../constants/bullet-patterns";

interface RuleCap {
  score: number;
  reason: string;
}

type RuleCaps = Partial<Record<CategoryKey, RuleCap>>;

const SKILLS_HEADING = /skill|technolog|tools|languages|interests|hobbies|references|certific/i;
const SUMMARY_HEADING = /summary|profile|objective|about/i;
const REFEREE_HEADING = /\breferees?\b/i;
const EDUCATION_HEADING = /education|academic|qualification/i;
const FILLER_HEADING = /\b(hobby|hobbies|interests?|leisure|other|personal)\b/i;

const PRONOUN = /\b(i|me|my|myself)\b/gi;

const EMAIL_ALL = new RegExp(EMAIL.source, "g");
const LINK_LABEL = /\b(linkedin|github|gitlab|portfolio|website|behance|dribbble)\b/i;

const LONG_BULLET_WORDS = 35;
const WORDS_WORTH_MENTIONING = 50;
const WORD_LIMIT: Record<ExperienceLevel, number> = {
  student: 650,
  junior: 650,
  early: 800,
  mid: 1100,
  senior: 1100,
};

const clamp = (value: number) => Math.min(100, Math.max(0, Math.round(value)));
const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export const workBulletItems = (content: IResumeContent) =>
  content.sections
    .filter((section) => !SKILLS_HEADING.test(section.heading) && !SUMMARY_HEADING.test(section.heading))
    .filter((section) => !REFEREE_HEADING.test(section.heading) && !EDUCATION_HEADING.test(section.heading))
    .filter((section) => !FILLER_HEADING.test(section.heading))
    .flatMap((section) => section.entries.flatMap((entry) => entry.bullets));

const workBullets = (content: IResumeContent) => workBulletItems(content).map((bullet) => bullet.text);

export const HAS_RESULT = /\d|\b(doubled|tripled|halved)\b/i;
export const MIN_BULLETS_FOR_IMPACT = 4;
const IMPACT_FLOOR = 45;

const allBodyText = (content: IResumeContent) =>
  content.sections
    .flatMap((section) => [
      section.heading,
      ...section.entries.flatMap((entry) => [
        entry.title ?? "",
        entry.subtitle ?? "",
        ...entry.bullets.map((bullet) => bullet.text),
      ]),
    ])
    .join("\n");

const impactCap = (bullets: string[]): RuleCap | undefined => {
  if (bullets.length < MIN_BULLETS_FOR_IMPACT) return undefined;
  const withResult = bullets.filter((bullet) => HAS_RESULT.test(bullet)).length;
  return {
    score: clamp(IMPACT_FLOOR + (100 - IMPACT_FLOOR) * (withResult / bullets.length)),
    reason: `${withResult} of ${bullets.length} bullets show a number or result. Add one to each (users, %, time saved, team size) to raise this.`,
  };
};

const actionVerbCap = (bullets: string[]): RuleCap | undefined => {
  const weak = bullets.filter((bullet) => WEAK_OPENER.test(bullet) || LABEL_OPENER.test(bullet));
  if (!weak.length) return undefined;
  return {
    score: clamp(100 - 120 * (weak.length / bullets.length)),
    reason: `${weak.length} of ${bullets.length} bullets open with a weak phrase like "Responsible for" or "Helped", or a label like "Teamwork:". Start them with what you did.`,
  };
};

const brevityCap = (content: IResumeContent, bullets: string[], level: ExperienceLevel): RuleCap | undefined => {
  const words = wordCount(allBodyText(content));
  const overLimit = Math.max(0, words - WORD_LIMIT[level]);
  const tooLong = overLimit >= WORDS_WORTH_MENTIONING;
  const longBullets = bullets.filter((bullet) => wordCount(bullet) > LONG_BULLET_WORDS).length;
  if (!tooLong && !longBullets) return undefined;

  const problems = [];
  if (tooLong) problems.push(`about ${words} words, more than the ${WORD_LIMIT[level]} that fits one page at your level`);
  if (longBullets) problems.push(`${plural(longBullets, "bullet")} over ${LONG_BULLET_WORDS} words`);
  return {
    score: clamp(100 - (tooLong ? Math.min(40, overLimit / 10) : 0) - 5 * longBullets),
    reason: `The resume has ${problems.join(" and ")}. Cut it down so recruiters can scan it quickly.`,
  };
};

const languageCap = (content: IResumeContent): RuleCap | undefined => {
  const pronouns = allBodyText(content).match(PRONOUN)?.length ?? 0;
  if (!pronouns) return undefined;
  return {
    score: clamp(Math.max(40, 100 - 8 * pronouns)),
    reason: `Uses "I", "me" or "my" ${plural(pronouns, "time")}. Resumes leave these out: write "Built…" rather than "I built…".`,
  };
};

const contactCap = (content: IResumeContent): RuleCap | undefined => {
  const contact = content.contact.join(" | ");
  const problems: [number, string][] = [];

  if (!content.name.trim()) problems.push([20, "Add your name at the top."]);
  if (!EMAIL.test(contact)) problems.push([30, "Add an email address."]);
  if (!PHONE.test(contact)) problems.push([20, "Add a phone number."]);
  if (!LINK_URL.test(contact.replace(EMAIL_ALL, ""))) {
    problems.push(
      LINK_LABEL.test(contact)
        ? [10, `Your links show only as words like "LinkedIn". Write the address itself, like linkedin.com/in/yourname, so it shows in ATS and on printed copies.`]
        : [15, "Add a LinkedIn, GitHub or portfolio link."],
    );
  }
  if (STREET_ADDRESS.test(contact)) problems.push([15, "Remove your street address. A city is enough."]);

  if (!problems.length) return undefined;
  return {
    score: clamp(100 - problems.reduce((total, [penalty]) => total + penalty, 0)),
    reason: problems.map(([, message]) => message).join(" "),
  };
};

export const ruleCaps = (content: IResumeContent, level: ExperienceLevel): RuleCaps => {
  const bullets = workBullets(content);
  return {
    impact: impactCap(bullets),
    actionVerbs: actionVerbCap(bullets),
    brevity: brevityCap(content, bullets, level),
    language: languageCap(content),
    contact: contactCap(content),
  };
};

export const applyRuleCap = (
  key: CategoryKey,
  feedback: ICategoryFeedback,
  caps: RuleCaps,
): ICategoryFeedback => {
  const cap = caps[key];
  if (!cap || cap.score >= feedback.score) return feedback;
  return { score: cap.score, comment: cap.reason };
};
