import type { TemplateId } from '../services/resume';
import type { TemplateTheme } from './resume-template';

export const TEMPLATE_THEMES: Record<TemplateId, TemplateTheme> = {
  classic: {
    font: 'Times',
    bodySize: 11,
    bulletSize: 10.5,
    bulletGap: 2.5,
    lineHeight: 1.2,
    nameSize: 24,
    align: 'center',
    contactSeparator: '   |   ',
    headingSize: 12,
    headingUppercase: true,
    headingAlign: 'left',
    headingSpacing: 1,
    headingColor: '#000000',
    headingRule: true,
    ruleColor: '#000000',
    organisationFirst: false,
    sectionGap: 10,
    entryGap: 7,
  },
  traditional: {
    font: 'Times',
    bodySize: 10.5,
    bulletSize: 10,
    bulletGap: 3,
    lineHeight: 1.2,
    nameSize: 18,
    align: 'center',
    contactSeparator: '  •  ',
    headingSize: 11,
    headingUppercase: true,
    headingAlign: 'center',
    headingSpacing: 0.5,
    headingColor: '#000000',
    headingRule: false,
    ruleColor: '#000000',
    organisationFirst: true,
    sectionGap: 14,
    entryGap: 8,
  },
  modern: {
    font: 'Helvetica',
    bodySize: 9.5,
    bulletSize: 9,
    bulletGap: 2,
    lineHeight: 1.25,
    nameSize: 24,
    align: 'left',
    contactSeparator: '   ·   ',
    headingSize: 10,
    headingUppercase: true,
    headingAlign: 'left',
    headingSpacing: 0.8,
    headingColor: '#1d4ed8',
    headingRule: true,
    ruleColor: '#bfdbfe',
    organisationFirst: false,
    sectionGap: 12,
    entryGap: 7,
  },
};

export const TEMPLATE_OPTIONS: { id: TemplateId; label: string; description: string }[] = [
  { id: 'classic', label: 'Classic', description: 'Dense and clean. Best for tech.' },
  { id: 'traditional', label: 'Traditional', description: 'Conservative and spacious. Best for finance, law and government.' },
  { id: 'modern', label: 'Modern', description: 'Sans-serif with one accent colour. Best for product and design.' },
];

export const templateLabel = (id: TemplateId) =>
  TEMPLATE_OPTIONS.find((option) => option.id === id)?.label ?? 'Classic';
