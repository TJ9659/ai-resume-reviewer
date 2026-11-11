const SITE_LABELS: [RegExp, string][] = [
  [/(^|\.)github\.com$/i, 'GitHub'],
  [/(^|\.)gitlab\.com$/i, 'GitLab'],
  [/(^|\.)behance\.net$/i, 'Behance'],
  [/(^|\.)figma\.com$/i, 'Figma'],
  [/(^|\.)(youtube\.com|youtu\.be)$/i, 'Video'],
];

const siteOf = (link: string) =>
  link.trim().replace(/^https?:\/\//i, '').replace(/^www\./i, '').split('/')[0];

export const linkLabel = (link?: string, label?: string) => {
  if (label?.trim()) return label.trim();

  const site = siteOf(link ?? '');
  for (const [pattern, name] of SITE_LABELS) {
    if (pattern.test(site)) return name;
  }
  return 'Website';
};
