import type { ResumeContent, ResumeEntry, ResumeSection } from '../services/resume';
import type { EditTarget, EntryField } from '../services/review';
import { sectionConfig } from './section-kinds';

export interface FoundTarget {
  text: string;
  label: string;
  highlightId: string;
  sectionId?: string;
}

const FIELD_NAMES: Record<EntryField, string> = {
  title: 'Title',
  subtitle: 'Subtitle',
  location: 'City',
  dates: 'Dates',
  link: 'Link',
};

const findEntry = (content: ResumeContent, entryId?: string) => {
  for (const section of content.sections) {
    for (const entry of section.entries) {
      if (entry.id === entryId) return { section, entry };
    }
  }
  return null;
};

const entryName = (entry: ResumeEntry, section: ResumeSection) =>
  entry.title || entry.subtitle || section.heading;

const fieldLabel = (section: ResumeSection, field: EntryField) => {
  const config = sectionConfig(section.heading);
  if (field === 'title' && config.title) return config.title.label;
  if (field === 'subtitle' && config.subtitle) return config.subtitle.label;
  return FIELD_NAMES[field];
};

const locateContact = (contact: string[], index: number | undefined, expected?: string) => {
  if (expected === undefined) return index !== undefined && index >= 0 && index < contact.length ? index : -1;
  if (index !== undefined && contact[index] === expected) return index;
  return contact.indexOf(expected);
};

export const findTarget = (
  content: ResumeContent,
  target: EditTarget,
  expected?: string,
): FoundTarget | null => {
  if (target.kind === 'name') return { text: content.name, label: 'Name', highlightId: 'name' };

  if (target.kind === 'contact') {
    const index = locateContact(content.contact, target.index, expected);
    if (index < 0) return null;
    return { text: content.contact[index], label: 'Contact detail', highlightId: `contact:${index}` };
  }

  if (target.kind === 'heading' || target.kind === 'section') {
    for (const section of content.sections) {
      if (section.id !== target.sectionId) continue;
      const label = target.kind === 'heading' ? 'Section heading' : 'Whole section';
      return { text: section.heading, label, highlightId: section.id, sectionId: section.id };
    }
    return null;
  }

  if (target.kind === 'bullet' && !target.bulletId) {
    const found = findEntry(content, target.entryId);
    if (!found) return null;
    return {
      text: '',
      label: `New bullet · ${entryName(found.entry, found.section)}`,
      highlightId: found.entry.id,
      sectionId: found.section.id,
    };
  }

  if (target.kind === 'bullet') {
    for (const section of content.sections) {
      for (const entry of section.entries) {
        for (const bullet of entry.bullets) {
          if (bullet.id !== target.bulletId) continue;
          return {
            text: bullet.text,
            label: `Bullet · ${entryName(entry, section)}`,
            highlightId: bullet.id,
            sectionId: section.id,
          };
        }
      }
    }
    return null;
  }

  const found = findEntry(content, target.entryId);
  if (!found) return null;
  const { section, entry } = found;

  if (target.kind === 'entry') {
    const first = entry.bullets[0]?.text;
    let text = entryName(entry, section);
    if (entry.title && entry.subtitle) text = `${entry.title} · ${entry.subtitle}`;
    else if (entry.title && first) text = `${entry.title}: ${first}`;
    return {
      text,
      label: `Whole item · ${section.heading}`,
      highlightId: entry.id,
      sectionId: section.id,
    };
  }

  const field = target.field ?? 'title';
  return {
    text: entry[field] ?? '',
    label: `${fieldLabel(section, field)} · ${entryName(entry, section)}`,
    highlightId: entry.id,
    sectionId: section.id,
  };
};
