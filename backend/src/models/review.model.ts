import { Schema, Types, model } from "mongoose";
import { CATEGORY_KEYS, CategoryKey } from "../constants/categories";

export type FixStatus = "open" | "applied" | "dismissed";

export interface IBullet {
  id: string;
  text: string;
}

export interface IEntry {
  id: string;
  title?: string;
  subtitle?: string;
  location?: string;
  dates?: string;
  bullets: IBullet[];
}

export interface ISection {
  id: string;
  heading: string;
  entries: IEntry[];
}

export interface IResume {
  name: string;
  contact: string[];
  sections: ISection[];
}

export interface IFix {
  id: string;
  title: string;
  hint: string;
  bulletId?: string;
  original?: string;
  suggestion?: string;
  status: FixStatus;
}

export interface IReview {
  userId: Types.ObjectId;
  fileName: string;
  score: number;
  label: string;
  categories: Record<CategoryKey, number>;
  resume: IResume;
  fixes: IFix[];
  createdAt: Date;
  updatedAt: Date;
}

const scoreField = { type: Number, required: true, min: 0, max: 100 };

const bulletSchema = new Schema<IBullet>(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
  },
  { _id: false },
);

const entrySchema = new Schema<IEntry>(
  {
    id: { type: String, required: true },
    title: String,
    subtitle: String,
    location: String,
    dates: String,
    bullets: { type: [bulletSchema], default: [] },
  },
  { _id: false },
);

const sectionSchema = new Schema<ISection>(
  {
    id: { type: String, required: true },
    heading: { type: String, required: true },
    entries: { type: [entrySchema], default: [] },
  },
  { _id: false },
);

const resumeSchema = new Schema<IResume>(
  {
    name: { type: String, required: true },
    contact: { type: [String], default: [] },
    sections: { type: [sectionSchema], default: [] },
  },
  { _id: false },
);

const fixSchema = new Schema<IFix>(
  {
    id: { type: String, required: true },
    title: { type: String, required: true },
    hint: { type: String, required: true },
    bulletId: String,
    original: String,
    suggestion: String,
    status: {
      type: String,
      enum: ["open", "applied", "dismissed"],
      default: "open",
    },
  },
  { _id: false },
);

const reviewSchema = new Schema<IReview>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    fileName: { type: String, required: true },
    score: scoreField,
    label: { type: String, required: true },
    categories: Object.fromEntries(CATEGORY_KEYS.map((key) => [key, scoreField])),
    resume: { type: resumeSchema, required: true },
    fixes: { type: [fixSchema], default: [] },
  },
  { timestamps: true },
);

reviewSchema.index({ userId: 1, createdAt: -1 });

export const ReviewModel = model<IReview>("Review", reviewSchema);
