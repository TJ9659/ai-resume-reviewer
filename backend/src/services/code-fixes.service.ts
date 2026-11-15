import { EntryField, IEditTarget, IFix, IFixEdit } from "../models/review.model";
import { IBullet, IEntry, IResumeContent, ISection } from "../models/resume.model";
import { ExperienceLevel } from "../constants/targets";
import {
  hasRoleAndPlace,
  isEducationSection,
  isFillerSection,
  isProjectSection,
  isRefereeSection,
  KEEP_HEADING,
  REFEREE_HEADING,
} from "../constants/section-headings";
import { HAS_RESULT, MIN_BULLETS_FOR_IMPACT, workBulletItems } from "./rule-scores";
import { EMAIL, cityOnly, isAddress, isLabel, phoneNumbers } from "../constants/contact-patterns";
import { objects, plural, text, wordCountOf } from "./ai-values";
import { ContentIds } from "./resume-copy.service";
import { MAX_CHOICES, bulletOptions } from "./edit-guards";

const UNPROFESSIONAL_EMAIL = /hot|sexy|babe|baby|cutie|princess|angel|lover|killer|gangsta|(^|\D)(69|420)(\D|$)/;

const EARLY_CAREER: ExperienceLevel[] = ["student", "junior"];

const HIGH_SCHOOL = /\b(a-?levels?|as-?levels?|gcses?|gcse’s|igcse|o-?levels?|spm|stpm|uec|high school|secondary|sixth form|ib diploma)\b/i;
export const SCHOOL_TOPIC = /high school|a-?levels?|gcse|secondary|spm|stpm|school (grades|results|details)/i;
const GRADE = /\(\s*(A\*|[A-F][+-]?)\s*\)/g;
const GRADE_ORDER = ["A*", "A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D", "E", "F"];

const isHighSchool = (entry: IEntry) => HIGH_SCHOOL.test(`${entry.title ?? ""} ${entry.subtitle ?? ""}`);

export const isSchoolTarget = (section: ISection, target: IEditTarget) => {
  if (!isEducationSection(section.heading)) return false;
  return section.entries.some(
    (entry) =>
      isHighSchool(entry) &&
      (entry.id === target.entryId || entry.bullets.some((bullet) => bullet.id === target.bulletId)),
  );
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

export type CodeFix = Omit<IFix, "id"> & { topic?: RegExp };

const contactEdit = (content: IResumeContent, index: number, suggestion?: string): IFixEdit => {
  const original = content.contact[index];
  if (suggestion) return { target: { kind: "contact", index }, action: "rewrite", original, suggestion, applied: false };
  return { target: { kind: "contact", index }, action: "remove", original, applied: false };
};

export const phoneFix = (content: IResumeContent): CodeFix | null => {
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

export const addressFix = (content: IResumeContent): CodeFix | null => {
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

export const labelFix = (content: IResumeContent, skip: CodeFix | null): CodeFix | null => {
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

export const refereeFix = (content: IResumeContent, level: ExperienceLevel): CodeFix | null => {
  const section = content.sections.find((item) => isRefereeSection(item.heading));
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
  const topic = REFEREE_HEADING;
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

const PROJECT_RESULT = "[add a result: how many it handles, how fast it is, or test coverage]";
const JOB_RESULT = "[add a result: how many people used it, or time or money saved]";
const MAX_RESULT_EDITS = 10;

const withResultPlaceholder = (text: string, isProject: boolean) =>
  `${text.replace(/[\s.;,]+$/, "")}, ${isProject ? PROJECT_RESULT : JOB_RESULT}`;

const projectBulletIds = (content: IResumeContent) => {
  const ids = new Set<string>();
  for (const section of content.sections) {
    if (!isProjectSection(section.heading)) continue;
    for (const entry of section.entries) entry.bullets.forEach((bullet) => ids.add(bullet.id));
  }
  return ids;
};

type ResultOptions = Map<string, string[]>;

export const RESULTS_TOPIC = /\b(add|show)\b.*\bresults?\b/i;

export const readResultOptions = (value: unknown, ids: ContentIds, content: IResumeContent): ResultOptions => {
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

export const foldIntoOptions = (edits: IFixEdit[], options: ResultOptions) => {
  for (const edit of edits) {
    const bulletId = edit.target.bulletId;
    if (edit.action !== "rewrite" || edit.target.kind !== "bullet" || !bulletId || !edit.suggestion) continue;
    const current = options.get(bulletId) ?? [];
    if (!current.includes(edit.suggestion)) options.set(bulletId, [edit.suggestion, ...current].slice(0, MAX_CHOICES));
  }
};

export const resultsFix = (content: IResumeContent, fixes: Omit<IFix, "id">[], options: ResultOptions): CodeFix | null => {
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
  };
};

const MAX_DETAIL_EDITS = 10;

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

export const detailsFix = (content: IResumeContent): CodeFix | null => {
  const edits: IFixEdit[] = [];
  for (const section of content.sections) {
    if (!hasRoleAndPlace(section.heading) || isFillerSection(section.heading)) continue;
    const hints: Partial<Record<EntryField, string>> = isEducationSection(section.heading)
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

export const schoolFix = (content: IResumeContent, level: ExperienceLevel): CodeFix | null => {
  const education = content.sections.find((section) => isEducationSection(section.heading));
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

export const hobbiesFix = (content: IResumeContent): CodeFix | null => {
  const edits: IFixEdit[] = [];
  for (const section of content.sections) {
    if (!isFillerSection(section.heading) || !KEEP_HEADING.test(section.heading)) continue;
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

export const renameFix = (content: IResumeContent): CodeFix | null => {
  const section = content.sections.find((item) => isFillerSection(item.heading) && KEEP_HEADING.test(item.heading));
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

export const emailFix = (content: IResumeContent): CodeFix | null => {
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
