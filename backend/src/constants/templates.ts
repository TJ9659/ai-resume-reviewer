export const TEMPLATE_IDS = ["classic", "modern", "traditional"] as const;

export type TemplateId = (typeof TEMPLATE_IDS)[number];

export const DEFAULT_TEMPLATE_ID: TemplateId = "classic";

export const STARTER_HEADINGS = ["Education", "Experience", "Projects", "Skills"];
