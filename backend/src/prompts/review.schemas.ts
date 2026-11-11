import { ResponseSchema, SchemaType } from "@google/generative-ai";
import { CATEGORY_KEYS } from "../constants/categories";

const categoriesSchema: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: Object.fromEntries(
    CATEGORY_KEYS.map((key) => [key, { type: SchemaType.NUMBER }]),
  ),
  required: [...CATEGORY_KEYS],
};

const categoryFeedbackSchema: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: Object.fromEntries(
    CATEGORY_KEYS.map((key) => [
      key,
      {
        type: SchemaType.OBJECT,
        properties: {
          score: { type: SchemaType.NUMBER },
          comment: { type: SchemaType.STRING },
        },
        required: ["score", "comment"],
      },
    ]),
  ),
  required: [...CATEGORY_KEYS],
};

const stringList: ResponseSchema = {
  type: SchemaType.ARRAY,
  items: { type: SchemaType.STRING },
};

const reviewOutputProperties: Record<string, ResponseSchema> = {
  problems: stringList,
  categories: categoryFeedbackSchema,
  fixes: {
    type: SchemaType.ARRAY,
    items: {
      type: SchemaType.OBJECT,
      properties: {
        title: { type: SchemaType.STRING },
        hint: { type: SchemaType.STRING },
        bulletId: { type: SchemaType.STRING },
        suggestion: { type: SchemaType.STRING },
      },
      required: ["title", "hint"],
    },
  },
};

const resumeSchema: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    name: { type: SchemaType.STRING },
    contact: stringList,
    sections: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          heading: { type: SchemaType.STRING },
          entries: {
            type: SchemaType.ARRAY,
            items: {
              type: SchemaType.OBJECT,
              properties: {
                title: { type: SchemaType.STRING },
                subtitle: { type: SchemaType.STRING },
                location: { type: SchemaType.STRING },
                dates: { type: SchemaType.STRING },
                link: { type: SchemaType.STRING },
                bullets: {
                  type: SchemaType.ARRAY,
                  items: {
                    type: SchemaType.OBJECT,
                    properties: {
                      id: { type: SchemaType.STRING },
                      text: { type: SchemaType.STRING },
                    },
                    required: ["id", "text"],
                  },
                },
              },
              required: ["bullets"],
            },
          },
        },
        required: ["heading", "entries"],
      },
    },
  },
  required: ["name", "contact", "sections"],
};

export const sampleSchema: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    resume: resumeSchema,
    problems: stringList,
    categories: categoriesSchema,
    fixes: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          title: { type: SchemaType.STRING },
          hint: { type: SchemaType.STRING },
        },
        required: ["title", "hint"],
      },
    },
  },
  required: ["resume", "problems", "categories", "fixes"],
};

export const reviewSchema: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    resume: resumeSchema,
    ...reviewOutputProperties,
  },
  required: ["resume", "problems", "categories", "fixes"],
};

export const importSchema: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: { resume: resumeSchema },
  required: ["resume"],
};

export const existingReviewSchema: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: reviewOutputProperties,
  required: ["problems", "categories", "fixes"],
};
