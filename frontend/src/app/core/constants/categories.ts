export const CATEGORY_LABELS: Record<string, string> = {
  impact: 'Impact',
  relevance: 'Relevance',
  actionVerbs: 'Action verbs',
  structure: 'Structure',
  brevity: 'Brevity',
  language: 'Language',
  contact: 'Contact',
};

export const categoryLabel = (key: string) => CATEGORY_LABELS[key] ?? key;
