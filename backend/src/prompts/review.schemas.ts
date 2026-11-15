import { ResponseSchema, SchemaType } from "@google/generative-ai";
import { CATEGORY_KEYS } from "../constants/categories";
import { EDIT_ACTIONS, EDIT_KINDS, ENTRY_FIELDS } from "../models/review.model";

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

const enumOf = (values: readonly string[]): ResponseSchema => ({
  type: SchemaType.STRING,
  format: "enum",
  enum: [...values],
});

const editSchema: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    kind: enumOf(EDIT_KINDS),
    action: enumOf(EDIT_ACTIONS),
    bulletId: { type: SchemaType.STRING },
    entryId: { type: SchemaType.STRING },
    sectionId: { type: SchemaType.STRING },
    field: enumOf(ENTRY_FIELDS),
    contactIndex: { type: SchemaType.INTEGER },
    text: { type: SchemaType.STRING },
  },
  required: ["kind", "action"],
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
        edits: { type: SchemaType.ARRAY, items: editSchema },
      },
      required: ["title", "hint"],
    },
  },
  results: {
    type: SchemaType.ARRAY,
    items: {
      type: SchemaType.OBJECT,
      properties: {
        bulletId: { type: SchemaType.STRING },
        options: stringList,
      },
      required: ["bulletId", "options"],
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
          id: { type: SchemaType.STRING },
          heading: { type: SchemaType.STRING },
          entries: {
            type: SchemaType.ARRAY,
            items: {
              type: SchemaType.OBJECT,
              properties: {
                id: { type: SchemaType.STRING },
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
              required: ["id", "bullets"],
            },
          },
        },
        required: ["id", "heading", "entries"],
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
  required: ["resume", "problems", "categories", "fixes", "results"],
};

export const importSchema: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: { resume: resumeSchema },
  required: ["resume"],
};

export const existingReviewSchema: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: reviewOutputProperties,
  required: ["problems", "categories", "fixes", "results"],
};
