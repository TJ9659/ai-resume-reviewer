import { buildResume } from './resume-template';
import { TEMPLATE_THEMES } from './templates';
import type { ResumeContent } from '../services/resume';

const linksIn = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(linksIn);
  if (!value || typeof value !== 'object') return [];
  const node = value as Record<string, unknown>;
  const own = typeof node['link'] === 'string' ? [node['link'] as string] : [];
  return [...own, ...Object.values(node).flatMap(linksIn)];
};

describe('buildResume', () => {
  it('prints a project link only when it is a real address', () => {
    const content: ResumeContent = {
      name: 'Daniel Wong',
      contact: [],
      sections: [
        {
          id: 's1',
          heading: 'Projects',
          entries: [
            { id: 'e1', title: 'Lost and Found System', link: 'github.com/danielwong/lost-and-found', bullets: [] },
            { id: 'e2', title: 'Stock Market Application', link: '[GitHub Link]', bullets: [] },
          ],
        },
      ],
    };

    const links = linksIn(buildResume(TEMPLATE_THEMES.classic, content).content);

    expect(links).toEqual(['https://github.com/danielwong/lost-and-found']);
  });
});
