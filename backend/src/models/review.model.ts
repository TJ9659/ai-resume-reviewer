import { Schema, model, Document } from 'mongoose';

export interface IActionableFeedback {
  section: string;
  issue: string;
  suggestion: string;
}

export interface IReview extends Document {
  userId: Schema;
  jobTitle: string;
  targetJobDescription: string;
  originalResumeText: string;
  matchScore: number;
  missingSkills: string[];
  strengths: string[];
  actionableFeedback: IActionableFeedback[];
  createdAt: Date;
}

const reviewSchema = new Schema<IReview>({
  userId: {type: Schema.Types.ObjectId, ref: 'User', required: true, index: true},
  jobTitle: { type: String, required: true },
  targetJobDescription: { type: String, required: true },
  originalResumeText: { type: String, required: true },
  matchScore: { type: Number, required: true },
  missingSkills: [{ type: String }],
  strengths: [{ type: String }],
  actionableFeedback: [{
    section: { type: String, required: true },
    issue: { type: String, required: true },
    suggestion: { type: String, required: true }
  }],
  createdAt: { type: Date, default: Date.now }
});

export const ReviewModel = model<IReview>('Review', reviewSchema);