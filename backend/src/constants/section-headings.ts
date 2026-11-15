export const SUMMARY_HEADING = /summary|profile|objective|about/i;
export const SKILLS_HEADING = /skill|technolog|tools|languages|stack|certific/i;
export const EDUCATION_HEADING = /education|academic|qualification/i;
export const JOB_HEADING = /experience|employment|work|career history|volunteer|internship/i;
export const PROJECT_HEADING = /project/i;
export const REFEREE_HEADING = /\b(referees?|references?)\b/i;
export const FILLER_HEADING =
  /\b(hobby|hobbies|interests?|leisure|personal (details|information|particulars|data))\b|^\s*others?\s*$/i;
export const KEEP_HEADING = /\b(responsibilit|leadership|award|achievement|activit|volunteer|extracurricular|societ|club)/i;

const EXPERIENCE_LIKE_HEADING = /experience|employment|work|career history|project|volunteer|responsibilit|leadership/i;

export const isFillerSection = (heading: string) => FILLER_HEADING.test(heading);

export const isRefereeSection = (heading: string) => REFEREE_HEADING.test(heading);

export const isEducationSection = (heading: string) => EDUCATION_HEADING.test(heading);

export const isProjectSection = (heading: string) => PROJECT_HEADING.test(heading);

export const isSkillsSection = (heading: string) => SKILLS_HEADING.test(heading);

export const hasRoleAndPlace = (heading: string) =>
  (isEducationSection(heading) || JOB_HEADING.test(heading)) &&
  !isProjectSection(heading) &&
  !isSkillsSection(heading) &&
  !SUMMARY_HEADING.test(heading) &&
  !isRefereeSection(heading);

export const isExperienceSection = (heading: string) =>
  EXPERIENCE_LIKE_HEADING.test(heading) && !isFillerSection(heading);

export const isWorkSection = (heading: string) =>
  !isSkillsSection(heading) &&
  !SUMMARY_HEADING.test(heading) &&
  !isRefereeSection(heading) &&
  !isEducationSection(heading) &&
  !isFillerSection(heading);
