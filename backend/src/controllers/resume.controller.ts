import { Request, Response } from "express";
import { isValidObjectId, Types } from "mongoose";
import { ResumeModel } from "../models/resume.model";
import { ReviewModel } from "../models/review.model";
import { notFound } from "../utils/http-error";

const RESUME_NOT_FOUND = "Resume not found";

interface ResumeSummaryStats {
  averageScore: number | null;
  lastUpdated: Date | null;
}

export const listResumes = async (req: Request, res: Response) => {
  const resumes = await ResumeModel.find({ userId: req.userId })
    .sort({ contentUpdatedAt: -1 })
    .select("title templateId contentUpdatedAt latestReview");

  res.status(200).json({ success: true, data: resumes });
};

export const getResumeStats = async (req: Request, res: Response) => {
  const userId = new Types.ObjectId(req.userId);

  const [totalResumes, reviewsCompleted, [summary]] = await Promise.all([
    ResumeModel.countDocuments({ userId }),
    ReviewModel.countDocuments({ userId }),
    ResumeModel.aggregate<ResumeSummaryStats>([
      { $match: { userId } },
      {
        $group: {
          _id: null,
          averageScore: { $avg: "$latestReview.score" },
          lastUpdated: { $max: "$contentUpdatedAt" },
        },
      },
    ]),
  ]);

  const average = summary?.averageScore;

  res.status(200).json({
    success: true,
    data: {
      totalResumes,
      averageScore: average == null ? null : Math.round(average),
      reviewsCompleted,
      lastUpdated: summary?.lastUpdated ?? null,
    },
  });
};

export const getResume = async (req: Request, res: Response) => {
  if (!isValidObjectId(req.params.id)) throw notFound(RESUME_NOT_FOUND);

  const resume = await ResumeModel.findOne({ _id: req.params.id, userId: req.userId });
  if (!resume) throw notFound(RESUME_NOT_FOUND);

  res.status(200).json({ success: true, data: resume });
};

export const deleteResume = async (req: Request, res: Response) => {
  if (!isValidObjectId(req.params.id)) throw notFound(RESUME_NOT_FOUND);

  const resume = await ResumeModel.findOneAndDelete({ _id: req.params.id, userId: req.userId });
  if (!resume) throw notFound(RESUME_NOT_FOUND);

  await ReviewModel.deleteMany({ resumeId: resume._id, userId: req.userId });

  res.status(200).json({ success: true, message: "Resume deleted" });
};
