import { Schema, Types, model } from "mongoose";
import { DEFAULT_TEMPLATE_ID, TEMPLATE_IDS, TemplateId } from "../constants/templates";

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
  link?: string;
  linkLabel?: string;
  bullets: IBullet[];
}

export interface ISection {
  id: string;
  heading: string;
  entries: IEntry[];
}

export interface IResumeContent {
  name: string;
  contact: string[];
  sections: ISection[];
}

export interface ILatestReview {
  reviewId: Types.ObjectId;
  score: number;
  label: string;
  reviewedAt: Date;
}

export interface IResume {
  userId: Types.ObjectId;
  title: string;
  templateId: TemplateId;
  content: IResumeContent;
  contentUpdatedAt: Date;
  latestReview?: ILatestReview;
  createdAt: Date;
  updatedAt: Date;
}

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
    link: String,
    linkLabel: String,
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

export const resumeContentSchema = new Schema<IResumeContent>(
  {
    name: { type: String, default: "" },
    contact: { type: [String], default: [] },
    sections: { type: [sectionSchema], default: [] },
  },
  { _id: false },
);

const latestReviewSchema = new Schema<ILatestReview>(
  {
    reviewId: { type: Schema.Types.ObjectId, ref: "Review", required: true },
    score: { type: Number, required: true, min: 0, max: 100 },
    label: { type: String, required: true },
    reviewedAt: { type: Date, required: true },
  },
  { _id: false },
);

const resumeSchema = new Schema<IResume>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    templateId: { type: String, enum: TEMPLATE_IDS, default: DEFAULT_TEMPLATE_ID },
    content: { type: resumeContentSchema, default: () => ({}) },
    contentUpdatedAt: { type: Date, default: Date.now },
    latestReview: latestReviewSchema,
  },
  { timestamps: true },
);

resumeSchema.index({ userId: 1, contentUpdatedAt: -1 });

export const ResumeModel = model<IResume>("Resume", resumeSchema);
