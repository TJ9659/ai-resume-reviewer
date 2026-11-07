import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { ResumeContent, ResumeEntry, ResumeSection } from '../services/resume';

export interface TemplateOptions {
  highlightBulletId?: string;
}

const PAGE_WIDTH = 595.28;
const MARGIN_X = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN_X * 2;
const HIGHLIGHT = '#fde68a';

const SKILLS_HEADING = /skill|technolog|tools|languages|interests|certific/i;
const SUMMARY_HEADING = /summary|profile|objective|about/i;

const rule = (): Content => ({
  canvas: [{ type: 'line', x1: 0, y1: 0, x2: CONTENT_WIDTH, y2: 0, lineWidth: 0.6, lineColor: '#000000' }],
  margin: [0, 1, 0, 4],
});

const spread = (left: Content, right?: string, fontSize?: number): Content =>
  right
    ? {
        columns: [
          { width: '*', text: left },
          { width: 'auto', text: right, alignment: 'right' },
        ],
        fontSize,
      }
    : { text: left, fontSize };

const entryHeader = (entry: ResumeEntry): Content[] => {
  const rows: Content[] = [];
  const inlineSubtitle = entry.subtitle && !entry.location;

  if (entry.title || inlineSubtitle) {
    const first: Content[] = [];
    if (entry.title) first.push({ text: entry.title, bold: true });
    if (entry.title && inlineSubtitle) first.push({ text: '  |  ' });
    if (inlineSubtitle) first.push({ text: entry.subtitle!, italics: true });
    rows.push(spread({ text: first }, entry.dates));
  } else if (entry.dates) {
    rows.push(spread({ text: '' }, entry.dates));
  }

  if (entry.subtitle && entry.location) {
    rows.push(spread({ text: entry.subtitle, italics: true }, entry.location, 9.5));
  }

  return rows;
};

const bulletText = (
  text: string,
  id: string,
  options: TemplateOptions,
  margin?: [number, number, number, number],
): Content => ({
  text,
  margin,
  background: id === options.highlightBulletId ? HIGHLIGHT : undefined,
});

const skillsEntry = (entry: ResumeEntry, options: TemplateOptions): Content => ({
  text: [
    ...(entry.title ? [{ text: `${entry.title}: `, bold: true }] : []),
    ...entry.bullets.flatMap((bullet, index) => [
      ...(index ? [{ text: ', ' }] : []),
      bulletText(bullet.text, bullet.id, options),
    ]),
  ],
  margin: [0, 0, 0, 2],
});

const summaryEntry = (entry: ResumeEntry, options: TemplateOptions): Content[] =>
  entry.bullets.map((bullet) => bulletText(bullet.text, bullet.id, options, [0, 0, 0, 3]));

const workEntry = (entry: ResumeEntry, options: TemplateOptions): Content => ({
  stack: [
    ...entryHeader(entry),
    ...(entry.bullets.length
      ? [
          {
            ul: entry.bullets.map((bullet) => bulletText(bullet.text, bullet.id, options)),
            margin: [8, 2, 0, 0],
            fontSize: 9.5,
          } as Content,
        ]
      : []),
  ],
  margin: [0, 0, 0, 6],
});

const section = (item: ResumeSection, options: TemplateOptions): Content => {
  const render = SKILLS_HEADING.test(item.heading)
    ? (entry: ResumeEntry) => (entry.bullets.length ? [skillsEntry(entry, options)] : [])
    : SUMMARY_HEADING.test(item.heading)
      ? (entry: ResumeEntry) => summaryEntry(entry, options)
      : (entry: ResumeEntry) => [workEntry(entry, options)];

  return {
    stack: [
      { text: item.heading.toUpperCase(), style: 'heading' },
      rule(),
      ...item.entries.flatMap(render),
    ],
    margin: [0, 8, 0, 0],
  };
};

export const classicTemplate = (
  content: ResumeContent,
  options: TemplateOptions = {},
): TDocumentDefinitions => ({
  pageSize: 'A4',
  pageMargins: [MARGIN_X, 36, MARGIN_X, 36],
  info: { title: content.name ? `${content.name} – Resume` : 'Resume' },
  content: [
    { text: content.name || 'Your name', style: 'name' },
    { text: content.contact.join('   |   '), style: 'contact' },
    ...content.sections.map((item) => section(item, options)),
  ],
  defaultStyle: { font: 'Times', fontSize: 10, lineHeight: 1.15 },
  styles: {
    name: { fontSize: 22, bold: true, alignment: 'center', characterSpacing: 0.5 },
    contact: { fontSize: 9.5, alignment: 'center', margin: [0, 3, 0, 2] },
    heading: { fontSize: 11, bold: true, characterSpacing: 1 },
  },
});
