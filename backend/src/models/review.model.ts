import { Schema, Types, model } from "mongoose";
import { CATEGORY_KEYS, CategoryKey } from "../constants/categories";
import { IResumeContent, resumeContentSchema } from "./resume.model";

export type FixStatus = "open" | "applied" | "dismissed";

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
  resumeId: Types.ObjectId;
  score: number;
  label: string;
  categories: Record<CategoryKey, number>;
  snapshot: IResumeContent;
  fixes: IFix[];
  createdAt: Date;
  updatedAt: Date;
}

const scoreField = { type: Number, required: true, min: 0, max: 100 };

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
    resumeId: { type: Schema.Types.ObjectId, ref: "Resume", required: true },
    score: scoreField,
    label: { type: String, required: true },
    categories: Object.fromEntries(CATEGORY_KEYS.map((key) => [key, scoreField])),
    snapshot: { type: resumeContentSchema, required: true },
    fixes: { type: [fixSchema], default: [] },
  },
  { timestamps: true },
);

reviewSchema.index({ userId: 1, createdAt: -1 });
reviewSchema.index({ resumeId: 1, createdAt: -1 });

export const ReviewModel = model<IReview>("Review", reviewSchema);
