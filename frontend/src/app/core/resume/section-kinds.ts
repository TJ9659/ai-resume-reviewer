export type SectionKind = 'summary' | 'education' | 'experience' | 'projects' | 'skills' | 'other';

export type BulletMode = 'list' | 'paragraph' | 'single';

export interface FieldConfig {
  label: string;
  placeholder: string;
}

export interface SectionKindConfig {
  intro: string;
  addLabel: string;
  title: FieldConfig | null;
  subtitle: FieldConfig | null;
  location: boolean;
  dates: boolean;
  link: FieldConfig | null;
  bulletMode: BulletMode;
  bulletLabel: string;
  bulletPlaceholder: string;
}

export const SECTION_KINDS: Record<SectionKind, SectionKindConfig> = {
  summary: {
    intro: 'Two or three lines on who you are and the role you want.',
    addLabel: 'Add a summary',
    title: null,
    subtitle: null,
    location: false,
    dates: false,
    link: null,
    bulletMode: 'paragraph',
    bulletLabel: 'Summary',
    bulletPlaceholder: 'Software engineer with 2 years of experience building payment systems...',
  },
  education: {
    intro: 'Your degrees, diplomas or schools, newest first.',
    addLabel: 'Add education',
    title: { label: 'Degree', placeholder: 'Bachelor of Computer Science' },
    subtitle: { label: 'School', placeholder: 'Universiti Malaya' },
    location: true,
    dates: true,
    link: null,
    bulletMode: 'list',
    bulletLabel: 'Details (optional)',
    bulletPlaceholder: 'CGPA 3.7, Dean’s List',
  },
  experience: {
    intro: 'Jobs and internships, newest first. Start each bullet with an action verb and add a number where you can.',
    addLabel: 'Add a job',
    title: { label: 'Job title', placeholder: 'Software Engineer' },
    subtitle: { label: 'Company', placeholder: 'Grab' },
    location: true,
    dates: true,
    link: null,
    bulletMode: 'list',
    bulletLabel: 'What you did',
    bulletPlaceholder: 'Built a retry service that cut failed checkouts by 18%',
  },
  projects: {
    intro: 'Things you built. Say what it does and what came of it.',
    addLabel: 'Add a project',
    title: { label: 'Project name', placeholder: 'Kopi Finder' },
    subtitle: { label: 'Tech stack', placeholder: 'Angular, Express, MongoDB' },
    location: false,
    dates: true,
    link: { label: 'Link (optional)', placeholder: 'github.com/alextan/kopi-finder' },
    bulletMode: 'list',
    bulletLabel: 'What you did',
    bulletPlaceholder: 'Built a map of 500 coffee shops with reviews and opening hours',
  },
  skills: {
    intro: 'Group your skills, for example Languages, Frameworks and Tools.',
    addLabel: 'Add a skill group',
    title: { label: 'Group', placeholder: 'Languages' },
    subtitle: null,
    location: false,
    dates: false,
    link: null,
    bulletMode: 'single',
    bulletLabel: 'Skills',
    bulletPlaceholder: 'TypeScript, Go, Python, SQL',
  },
  other: {
    intro: 'Add anything that belongs in this section.',
    addLabel: 'Add an item',
    title: { label: 'Title', placeholder: 'AWS Certified Developer' },
    subtitle: { label: 'Organisation', placeholder: 'Amazon Web Services' },
    location: true,
    dates: true,
    link: { label: 'Link (optional)', placeholder: 'Credential or project URL' },
    bulletMode: 'list',
    bulletLabel: 'Details',
    bulletPlaceholder: 'What it is and why it matters',
  },
};

export const SUMMARY_HEADING = /summary|profile|objective|about/i;
export const SKILLS_HEADING = /skill|technolog|tools|languages|interests/i;

const KIND_PATTERNS: [RegExp, SectionKind][] = [
  [SUMMARY_HEADING, 'summary'],
  [/education|academic|qualification/i, 'education'],
  [/experience|employment|work|internship|career/i, 'experience'],
  [/project/i, 'projects'],
  [SKILLS_HEADING, 'skills'],
];

export const sectionKind = (heading: string): SectionKind => {
  for (const [pattern, kind] of KIND_PATTERNS) {
    if (pattern.test(heading)) return kind;
  }
  return 'other';
};

export const sectionConfig = (heading: string) => SECTION_KINDS[sectionKind(heading)];

export const NEW_SECTION_HEADINGS = [
  'Summary',
  'Education',
  'Experience',
  'Projects',
  'Skills',
  'Certifications',
  'Awards',
  'Volunteering',
  'Leadership',
];
