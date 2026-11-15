import { IBullet, IEntry, IResumeContent, ISection } from "../models/resume.model";
import { CONTENT_LIMITS } from "./resume-content.service";
import { hasRoleAndPlace } from "../constants/section-headings";
import { AiObject, limited, objects, text } from "./ai-values";
import { LINK_URL } from "../constants/contact-patterns";
import { hasPlaceholder } from "./edit-guards";

export interface ContentIds {
  bullets: Map<string, IBullet>;
  entries: Map<string, string>;
  sections: Map<string, string>;
  contacts: Map<number, number>;
}

const remember = <K, V>(map: Map<K, V>, key: K | "", value: V) => {
  if (key !== "" && !map.has(key)) map.set(key, value);
};

const ORGANISATION =
  /\b(university|universiti|college|school|institute|academy|polytechnic|ltd|limited|sdn bhd|bhd|inc|llc|plc|corp|company|group|bank|council|forum|union|club|society|charity|foundation|hospital|agency)\b/i;
const ROLE_OR_DEGREE =
  /\b(bachelor|masters?|diploma|degree|bsc|msc|mba|phd|a-levels?|gcse|engineer|developer|intern|analyst|assistant|manager|officer|executive|lead|head|consultant|designer|technician|specialist|administrator|coordinator|tutor|webmaster|web-master|bartender|cashier|volunteer)\b|\band\b.*\b(science|management|engineering|studies)\b|\b(computer|information|business) (science|technology|systems|management)\b/i;

const isPlace = (value?: string) => Boolean(value && ORGANISATION.test(value) && !ROLE_OR_DEGREE.test(value));
const isRole = (value?: string) => Boolean(value && ROLE_OR_DEGREE.test(value) && !ORGANISATION.test(value));

const putRoleFirst = (entry: IEntry): IEntry => {
  if (isRole(entry.subtitle) && !isRole(entry.title)) return { ...entry, title: entry.subtitle, subtitle: entry.title };
  if (isPlace(entry.title) && !entry.subtitle) return { ...entry, title: undefined, subtitle: entry.title };
  return entry;
};

const webLink = (value: string) => (LINK_URL.test(value) && !hasPlaceholder(value) ? value : undefined);

export const cleanResume = (value: unknown) => {
  const resume = (typeof value === "object" && value !== null ? value : {}) as AiObject;
  const ids: ContentIds = { bullets: new Map(), entries: new Map(), sections: new Map(), contacts: new Map() };
  let bulletCount = 0;

  const sections: ISection[] = objects(resume.sections)
    .slice(0, CONTENT_LIMITS.sections)
    .map((section, sectionIndex) => {
      const sectionId = `s${sectionIndex + 1}`;
      remember(ids.sections, text(section.id), sectionId);

      const entries: IEntry[] = objects(section.entries)
        .slice(0, CONTENT_LIMITS.entriesPerSection)
        .map((entry, entryIndex) => {
          const entryId = `${sectionId}e${entryIndex + 1}`;
          remember(ids.entries, text(entry.id), entryId);

          const bullets: IBullet[] = objects(entry.bullets)
            .slice(0, CONTENT_LIMITS.bulletsPerEntry)
            .filter((bullet) => text(bullet.text))
            .map((bullet) => {
              bulletCount += 1;
              const cleaned = { id: `b${bulletCount}`, text: limited(bullet.text, CONTENT_LIMITS.bulletLength) };
              remember(ids.bullets, text(bullet.id), cleaned);
              return cleaned;
            });

          return {
            id: entryId,
            title: limited(entry.title, CONTENT_LIMITS.fieldLength) || undefined,
            subtitle: limited(entry.subtitle, CONTENT_LIMITS.fieldLength) || undefined,
            location: limited(entry.location, CONTENT_LIMITS.fieldLength) || undefined,
            dates: limited(entry.dates, CONTENT_LIMITS.fieldLength) || undefined,
            link: webLink(limited(entry.link, CONTENT_LIMITS.fieldLength)),
            bullets,
          };
        })
        .filter((entry) => entry.title || entry.subtitle || entry.bullets.length);

      const heading = limited(section.heading, CONTENT_LIMITS.headingLength);
      return { id: sectionId, heading, entries: hasRoleAndPlace(heading) ? entries.map(putRoleFirst) : entries };
    })
    .filter((section) => section.heading);

  const contact: string[] = [];
  const rawContact = Array.isArray(resume.contact) ? resume.contact : [];
  for (let index = 0; index < rawContact.length && contact.length < CONTENT_LIMITS.contactItems; index++) {
    const item = limited(rawContact[index], CONTENT_LIMITS.contactLength);
    if (!item) continue;
    ids.contacts.set(index, contact.length);
    contact.push(item);
  }

  const cleaned: IResumeContent = {
    name: limited(resume.name, CONTENT_LIMITS.nameLength),
    contact,
    sections,
  };

  return { resume: cleaned, ids };
};

const normalize = (value: string) => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

export const findUnmatchedBullets = (content: IResumeContent, sourceText: string) => {
  const source = normalize(sourceText);
  return content.sections
    .flatMap((section) => section.entries.flatMap((entry) => entry.bullets))
    .filter((bullet) => !source.includes(normalize(bullet.text)));
};

export const removeBullets = (
  content: IResumeContent,
  ids: ContentIds,
  remove: IBullet[],
) => {
  const removeIds = new Set(remove.map((bullet) => bullet.id));

  const sections = content.sections.map((section) => ({
    ...section,
    entries: section.entries
      .map((entry) => ({
        ...entry,
        bullets: entry.bullets.filter((bullet) => !removeIds.has(bullet.id)),
      }))
      .filter((entry) => entry.title || entry.subtitle || entry.bullets.length),
  }));

  const bullets = new Map([...ids.bullets].filter(([, bullet]) => !removeIds.has(bullet.id)));

  return { content: { ...content, sections }, ids: { ...ids, bullets } };
};

export const contentIds = (content: IResumeContent): ContentIds => {
  const ids: ContentIds = { bullets: new Map(), entries: new Map(), sections: new Map(), contacts: new Map() };
  for (const section of content.sections) {
    ids.sections.set(section.id, section.id);
    for (const entry of section.entries) {
      ids.entries.set(entry.id, entry.id);
      for (const bullet of entry.bullets) ids.bullets.set(bullet.id, bullet);
    }
  }
  content.contact.forEach((_, index) => ids.contacts.set(index, index));
  return ids;
};
