import { Schema, Types, model } from "mongoose";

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
  content: IResumeContent;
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
    content: { type: resumeContentSchema, default: () => ({}) },
    latestReview: latestReviewSchema,
  },
  { timestamps: true },
);

resumeSchema.index({ userId: 1, updatedAt: -1 });

export const ResumeModel = model<IResume>("Resume", resumeSchema);
