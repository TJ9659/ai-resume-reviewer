import type { ResumeContent } from '../services/resume';

const SUPPORTED = /^[\u0000-ÿŒœŠšŸŽžƒ–—‘-„†-•…‰‹›€™]$/u;

const SCRIPT_NAMES: [RegExp, string][] = [
  [/\p{Script=Arabic}/u, 'Arabic'],
  [/\p{Script=Han}/u, 'Chinese'],
  [/[\p{Script=Hiragana}\p{Script=Katakana}]/u, 'Japanese'],
  [/\p{Script=Hangul}/u, 'Korean'],
  [/\p{Script=Tamil}/u, 'Tamil'],
  [/\p{Script=Devanagari}/u, 'Hindi'],
  [/\p{Script=Thai}/u, 'Thai'],
  [/\p{Script=Cyrillic}/u, 'Cyrillic'],
  [/\p{Script=Greek}/u, 'Greek'],
  [/\p{Script=Hebrew}/u, 'Hebrew'],
];

const allText = (content: ResumeContent) => {
  const parts = [content.name, ...content.contact];
  for (const section of content.sections) {
    parts.push(section.heading);
    for (const entry of section.entries) {
      parts.push(entry.title ?? '', entry.subtitle ?? '', entry.location ?? '', entry.dates ?? '', entry.link ?? '', entry.linkLabel ?? '');
      for (const bullet of entry.bullets) {
        parts.push(bullet.text);
      }
    }
  }
  return parts.join(' ');
};

const printable = (text: string) => {
  let kept = '';
  for (const character of text) {
    if (SUPPORTED.test(character)) kept += character;
  }
  return kept.replace(/\s{2,}/g, ' ').trim();
};

const printableOptional = (text?: string) => (text ? printable(text) || undefined : undefined);

export const printableContent = (content: ResumeContent): ResumeContent => ({
  name: printable(content.name),
  contact: content.contact.map(printable).filter(Boolean),
  sections: content.sections.map((section) => ({
    ...section,
    heading: printable(section.heading),
    entries: section.entries.map((entry) => ({
      ...entry,
      title: printableOptional(entry.title),
      subtitle: printableOptional(entry.subtitle),
      location: printableOptional(entry.location),
      dates: printableOptional(entry.dates),
      link: printableOptional(entry.link),
      linkLabel: printableOptional(entry.linkLabel),
      bullets: entry.bullets
        .map((bullet) => ({ ...bullet, text: printable(bullet.text) }))
        .filter((bullet) => bullet.text),
    })),
  })),
});

export const unsupportedScripts = (content: ResumeContent): string[] => {
  const found = new Set<string>();

  for (const character of allText(content)) {
    if (SUPPORTED.test(character)) continue;

    const match = SCRIPT_NAMES.find(([pattern]) => pattern.test(character));
    found.add(match ? match[1] : 'some special characters');
  }

  return [...found];
};
