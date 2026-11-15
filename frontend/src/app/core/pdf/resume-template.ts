import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { ResumeContent, ResumeEntry, ResumeSection } from '../services/resume';
import { SKILLS_HEADING, SUMMARY_HEADING } from '../resume/section-kinds';
import { WEBSITE } from '../resume/personal-details';
import { linkLabel } from '../resume/link-label';

export interface TemplateOptions {
  highlightIds?: string[];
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
const EMAIL_ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LINK_SEPARATOR = '  |  ';

interface LineStyle {
  bold?: boolean;
  italics?: boolean;
  background?: string;
}

const BOLD: LineStyle = { bold: true };
const ITALIC: LineStyle = { italics: true };

const isMarked = (options: TemplateOptions, id: string) => Boolean(options.highlightIds?.includes(id));

const markIf = (marked: boolean): LineStyle => (marked ? { background: HIGHLIGHT } : {});

const toUrl = (text: string) => (/^https?:\/\//i.test(text) ? text : `https://${text}`);

const hasLink = (entry: ResumeEntry) => WEBSITE.test(entry.link?.trim() ?? '');

const entryLink = (entry: ResumeEntry, style: LineStyle = {}): Content => ({
  text: linkLabel(entry.link, entry.linkLabel),
  link: toUrl(entry.link ?? ''),
  decoration: 'underline',
  ...style,
});

const contactPiece = (item: string, style: LineStyle): Content => {
  if (EMAIL_ADDRESS.test(item)) return { text: item, link: `mailto:${item}`, ...style };
  if (WEBSITE.test(item)) return { text: item, link: toUrl(item), ...style };
  return { text: item, ...style };
};

const contactLine = (contact: string[], separator: string, options: TemplateOptions): Content[] => {
  const pieces: Content[] = [];
  contact.forEach((item, index) => {
    if (index > 0) pieces.push({ text: separator });
    pieces.push(contactPiece(item, markIf(isMarked(options, `contact:${index}`))));
  });
  return pieces;
};

const leftAndRight = (
  left: Content,
  right: string | undefined,
  fontSize?: number,
  rightStyle: LineStyle = {},
): Content => {
  if (!right) {
    return { text: left, fontSize };
  }
  return {
    columns: [
      { width: '*', text: left },
      { width: 'auto', text: right, alignment: 'right', ...rightStyle },
    ],
    fontSize,
  };
};

const bulletText = (
  text: string,
  id: string,
  options: TemplateOptions,
  margin?: Margin,
  entryMarked = false,
): Content => {
  const highlighted = entryMarked || isMarked(options, id);
  return { text, margin, background: highlighted ? HIGHLIGHT : undefined };
};

const entryHeader = (entry: ResumeEntry, theme: TemplateTheme, options: TemplateOptions): Content[] => {
  const rows: Content[] = [];
  const small = theme.bodySize - 0.5;
  const mark = markIf(isMarked(options, entry.id));

  if (entry.subtitle && entry.location) {
    const roleStyle = { ...(theme.organisationFirst ? ITALIC : BOLD), ...mark };
    const organisationStyle = { ...(theme.organisationFirst ? BOLD : ITALIC), ...mark };

    const role: Content[] = [{ text: entry.title ?? '', ...roleStyle }];
    if (hasLink(entry)) {
      role.push({ text: LINK_SEPARATOR, ...roleStyle }, entryLink(entry, roleStyle));
    }
    const organisation: Content = { text: entry.subtitle, ...organisationStyle };

    if (theme.organisationFirst) {
      rows.push(leftAndRight(organisation, entry.location, undefined, { ...BOLD, ...mark }));
      rows.push(leftAndRight({ text: role }, entry.dates, small, { ...ITALIC, ...mark }));
    } else {
      rows.push(leftAndRight({ text: role }, entry.dates, undefined, { ...BOLD, ...mark }));
      rows.push(leftAndRight(organisation, entry.location, small, { ...ITALIC, ...mark }));
    }
    return rows;
  }

  const firstLine: Content[] = [];
  if (entry.title) {
    firstLine.push({ text: entry.title, bold: true, ...mark });
  }
  if (entry.title && entry.subtitle) {
    firstLine.push({ text: '  |  ', ...mark });
  }
  if (entry.subtitle) {
    firstLine.push({ text: entry.subtitle, italics: true, ...mark });
  }
  if (hasLink(entry) && firstLine.length) {
    firstLine.push({ text: LINK_SEPARATOR, ...mark });
  }
  if (hasLink(entry)) {
    firstLine.push(entryLink(entry, mark));
  }

  if (firstLine.length || entry.dates) {
    rows.push(leftAndRight({ text: firstLine }, entry.dates, undefined, { ...BOLD, ...mark }));
  }
  return rows;
};

const skillsLine = (entry: ResumeEntry, theme: TemplateTheme, options: TemplateOptions): Content => {
  const pieces: Content[] = [];
  const entryMarked = isMarked(options, entry.id);
  if (entry.title) {
    pieces.push({ text: `${entry.title}: `, bold: true, ...markIf(entryMarked) });
  }
  entry.bullets.forEach((bullet, index) => {
    if (index > 0) {
      pieces.push({ text: ', ' });
    }
    pieces.push(bulletText(bullet.text, bullet.id, options, undefined, entryMarked));
  });
  return { text: pieces, margin: [0, 0, 0, theme.bulletGap] };
};

const workEntry = (entry: ResumeEntry, theme: TemplateTheme, options: TemplateOptions): Content => {
  const parts: Content[] = entryHeader(entry, theme, options);
  const entryMarked = isMarked(options, entry.id);

  if (entry.bullets.length) {
    parts.push({
      ul: entry.bullets.map((bullet) =>
        bulletText(bullet.text, bullet.id, options, [0, 0, 0, theme.bulletGap], entryMarked),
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
        rendered.push(bulletText(bullet.text, bullet.id, options, [0, 0, 0, 3], isMarked(options, entry.id)));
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
      ...markIf(isMarked(options, item.id)),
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
    { text: content.name || 'Your name', style: 'name', ...markIf(isMarked(options, 'name')) },
    { text: contactLine(content.contact, theme.contactSeparator, options), style: 'contact' },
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
