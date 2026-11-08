import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { ResumeContent, ResumeEntry, ResumeSection } from '../services/resume';

export interface TemplateOptions {
  highlightBulletId?: string;
}

export interface TemplateTheme {
  font: 'Times' | 'Helvetica';
  bodySize: number;
  bulletSize: number;
  bulletGap: number;
  lineHeight: number;
  nameSize: number;
  align: 'left' | 'center';
  contactSeparator: string;
  headingSize: number;
  headingUppercase: boolean;
  headingAlign: 'left' | 'center';
  headingSpacing: number;
  headingColor: string;
  headingRule: boolean;
  ruleColor: string;
  organisationFirst: boolean;
  sectionGap: number;
  entryGap: number;
}

type Margin = [number, number, number, number];

const PAGE_WIDTH = 595.28;
const MARGIN_X = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
const HIGHLIGHT = '#fde68a';

const SKILLS_HEADING = /skill|technolog|tools|languages|interests/i;
const SUMMARY_HEADING = /summary|profile|objective|about/i;

const leftAndRight = (left: Content, right: string | undefined, fontSize?: number): Content => {
  if (!right) {
    return { text: left, fontSize };
  }
  return {
    columns: [
      { width: '*', text: left },
      { width: 'auto', text: right, alignment: 'right' },
    ],
    fontSize,
  };
};

const bulletText = (text: string, id: string, options: TemplateOptions, margin?: Margin): Content => {
  const highlighted = id === options.highlightBulletId;
  return { text, margin, background: highlighted ? HIGHLIGHT : undefined };
};

const entryHeader = (entry: ResumeEntry, theme: TemplateTheme): Content[] => {
  const rows: Content[] = [];
  const small = theme.bodySize - 0.5;

  if (entry.subtitle && entry.location) {
    const role = { text: entry.title ?? '', italics: theme.organisationFirst, bold: !theme.organisationFirst };
    const organisation = { text: entry.subtitle, italics: !theme.organisationFirst, bold: theme.organisationFirst };

    if (theme.organisationFirst) {
      rows.push(leftAndRight(organisation, entry.location));
      rows.push(leftAndRight(role, entry.dates, small));
    } else {
      rows.push(leftAndRight(role, entry.dates));
      rows.push(leftAndRight(organisation, entry.location, small));
    }
    return rows;
  }

  const firstLine: Content[] = [];
  if (entry.title) {
    firstLine.push({ text: entry.title, bold: true });
  }
  if (entry.title && entry.subtitle) {
    firstLine.push({ text: '  |  ' });
  }
  if (entry.subtitle) {
    firstLine.push({ text: entry.subtitle, italics: true });
  }

  if (firstLine.length || entry.dates) {
    rows.push(leftAndRight({ text: firstLine }, entry.dates));
  }
  return rows;
};

const skillsLine = (entry: ResumeEntry, theme: TemplateTheme, options: TemplateOptions): Content => {
  const pieces: Content[] = [];
  if (entry.title) {
    pieces.push({ text: `${entry.title}: `, bold: true });
  }
  entry.bullets.forEach((bullet, index) => {
    if (index > 0) {
      pieces.push({ text: ', ' });
    }
    pieces.push(bulletText(bullet.text, bullet.id, options));
  });
  return { text: pieces, margin: [0, 0, 0, theme.bulletGap] };
};

const workEntry = (entry: ResumeEntry, theme: TemplateTheme, options: TemplateOptions): Content => {
  const parts: Content[] = entryHeader(entry, theme);

  if (entry.bullets.length) {
    parts.push({
      ul: entry.bullets.map((bullet) =>
        bulletText(bullet.text, bullet.id, options, [0, 0, 0, theme.bulletGap]),
      ),
      margin: [8, 2, 0, 0],
      fontSize: theme.bulletSize,
    });
  }

  return { stack: parts, margin: [0, 0, 0, theme.entryGap] };
};

const sectionEntries = (item: ResumeSection, theme: TemplateTheme, options: TemplateOptions): Content[] => {
  const rendered: Content[] = [];

  for (const entry of item.entries) {
    if (SKILLS_HEADING.test(item.heading) && entry.title) {
      if (entry.bullets.length) {
        rendered.push(skillsLine(entry, theme, options));
      }
    } else if (SUMMARY_HEADING.test(item.heading)) {
      for (const bullet of entry.bullets) {
        rendered.push(bulletText(bullet.text, bullet.id, options, [0, 0, 0, 3]));
      }
    } else {
      rendered.push(workEntry(entry, theme, options));
    }
  }

  return rendered;
};

const section = (item: ResumeSection, theme: TemplateTheme, options: TemplateOptions): Content => {
  const parts: Content[] = [
    {
      text: theme.headingUppercase ? item.heading.toUpperCase() : item.heading,
      style: 'heading',
      margin: [0, 0, 0, theme.headingRule ? 0 : 3],
    },
  ];

  if (theme.headingRule) {
    parts.push({
      canvas: [
        { type: 'line', x1: 0, y1: 0, x2: CONTENT_WIDTH, y2: 0, lineWidth: 0.6, lineColor: theme.ruleColor },
      ],
      margin: [0, 1, 0, 4],
    });
  }

  parts.push(...sectionEntries(item, theme, options));
  return { stack: parts, margin: [0, theme.sectionGap, 0, 0] };
};

export const buildResume = (
  theme: TemplateTheme,
  content: ResumeContent,
  options: TemplateOptions = {},
): TDocumentDefinitions => ({
  pageSize: 'A4',
  pageMargins: [MARGIN_X, 36, MARGIN_X, 36],
  info: { title: content.name ? `${content.name} – Resume` : 'Resume' },
  content: [
    { text: content.name || 'Your name', style: 'name' },
    { text: content.contact.join(theme.contactSeparator), style: 'contact' },
    ...content.sections.map((item) => section(item, theme, options)),
  ],
  defaultStyle: { font: theme.font, fontSize: theme.bodySize, lineHeight: theme.lineHeight },
  styles: {
    name: { fontSize: theme.nameSize, bold: true, alignment: theme.align },
    contact: { fontSize: theme.bodySize - 0.5, alignment: theme.align, margin: [0, 3, 0, 2] },
    heading: {
      fontSize: theme.headingSize,
      bold: true,
      alignment: theme.headingAlign,
      characterSpacing: theme.headingSpacing,
      color: theme.headingColor,
    },
  },
});
