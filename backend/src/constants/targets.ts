export const JOB_TYPES = {
  frontend: "Frontend developer",
  backend: "Backend developer",
  fullstack: "Full-stack developer",
  mobile: "Mobile developer",
  data: "Data analyst",
  design: "UI/UX designer",
  other: "Other",
} as const;

export const EXPERIENCE_LEVELS = {
  student: "Student or internship",
  junior: "Less than 1 year",
  early: "1–3 years",
  mid: "3–5 years",
  senior: "5+ years",
} as const;

export type JobType = keyof typeof JOB_TYPES;
export type ExperienceLevel = keyof typeof EXPERIENCE_LEVELS;

export const JOB_TYPE_KEYS = Object.keys(JOB_TYPES) as JobType[];
export const EXPERIENCE_LEVEL_KEYS = Object.keys(EXPERIENCE_LEVELS) as ExperienceLevel[];

export const MAX_JOB_DESCRIPTION_LENGTH = 5000;
