import { Schema, Types, model } from "mongoose";
import { CATEGORY_KEYS, CategoryKey } from "../constants/categories";
import {
  EXPERIENCE_LEVEL_KEYS,
  ExperienceLevel,
  JOB_TYPE_KEYS,
  JobType,
  MAX_JOB_DESCRIPTION_LENGTH,
} from "../constants/targets";
import { IResumeContent, resumeContentSchema } from "./resume.model";

export type FixStatus = "open" | "applied" | "dismissed";

export interface ICategoryFeedback {
  score: number;
  comment: string;
}

export interface IReviewTarget {
  jobType: JobType;
  experienceLevel: ExperienceLevel;
  jobDescription?: string;
}

export interface IFix {
  id: string;
  title: string;
  hint: string;
  bulletId?: string;
  original?: string;
  suggestion?: string;
  appliedText?: string;
  status: FixStatus;
}

export interface IReview {
  userId: Types.ObjectId;
  resumeId: Types.ObjectId;
  target: IReviewTarget;
  score: number;
  label: string;
  categories: Record<CategoryKey, ICategoryFeedback>;
  snapshot: IResumeContent;
  fixes: IFix[];
  createdAt: Date;
  updatedAt: Date;
}

const scoreField = { type: Number, required: true, min: 0, max: 100 };

const categoryFeedbackSchema = new Schema<ICategoryFeedback>(
  {
    score: scoreField,
    comment: { type: String, default: "" },
  },
  { _id: false },
);

const targetSchema = new Schema<IReviewTarget>(
  {
    jobType: { type: String, enum: JOB_TYPE_KEYS, required: true },
    experienceLevel: { type: String, enum: EXPERIENCE_LEVEL_KEYS, required: true },
    jobDescription: { type: String, maxlength: MAX_JOB_DESCRIPTION_LENGTH },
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
    appliedText: String,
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
    resumeId: { type: Schema.Types.ObjectId, ref: "Resume", required: true },
    target: { type: targetSchema, required: true },
    score: scoreField,
    label: { type: String, required: true },
    categories: Object.fromEntries(
      CATEGORY_KEYS.map((key) => [key, { type: categoryFeedbackSchema, required: true }]),
    ),
    snapshot: { type: resumeContentSchema, required: true },
    fixes: { type: [fixSchema], default: [] },
  },
  { timestamps: true },
);

reviewSchema.index({ userId: 1, createdAt: -1 });
reviewSchema.index({ resumeId: 1, createdAt: -1 });

export const ReviewModel = model<IReview>("Review", reviewSchema);
