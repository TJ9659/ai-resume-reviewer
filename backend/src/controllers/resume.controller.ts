import { Request, Response } from "express";
import { isValidObjectId, Types } from "mongoose";
import { ResumeModel } from "../models/resume.model";
import { ReviewModel } from "../models/review.model";

const notFound = (res: Response) =>
  res.status(404).json({ success: false, message: "Resume not found" });

const serverError = (res: Response, error: unknown, context: string) => {
  console.error(`${context}:`, error);
  return res.status(500).json({ success: false, message: "Server error processing request." });
};

export const listResumes = async (req: Request, res: Response): Promise<Response> => {
  try {
    const resumes = await ResumeModel.find({ userId: req.userId })
      .sort({ contentUpdatedAt: -1 })
      .select("title templateId contentUpdatedAt latestReview");

    return res.status(200).json({ success: true, data: resumes });
  } catch (error) {
    return serverError(res, error, "List resumes error");
  }
};

interface ResumeSummaryStats {
  averageScore: number | null;
  lastUpdated: Date | null;
}

export const getResumeStats = async (req: Request, res: Response): Promise<Response> => {
  try {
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

    return res.status(200).json({
      success: true,
      data: {
        totalResumes,
        averageScore: average == null ? null : Math.round(average),
        reviewsCompleted,
        lastUpdated: summary?.lastUpdated ?? null,
      },
    });
  } catch (error) {
    return serverError(res, error, "Resume stats error");
  }
};

export const getResume = async (req: Request, res: Response): Promise<Response> => {
  if (!isValidObjectId(req.params.id)) return notFound(res);

  try {
    const resume = await ResumeModel.findOne({ _id: req.params.id, userId: req.userId });
    if (!resume) return notFound(res);

    return res.status(200).json({ success: true, data: resume });
  } catch (error) {
    return serverError(res, error, "Get resume error");
  }
};

export const deleteResume = async (req: Request, res: Response): Promise<Response> => {
  if (!isValidObjectId(req.params.id)) return notFound(res);

  try {
    const resume = await ResumeModel.findOneAndDelete({ _id: req.params.id, userId: req.userId });
    if (!resume) return notFound(res);

    await ReviewModel.deleteMany({ resumeId: resume._id, userId: req.userId });

    return res.status(200).json({ success: true, message: "Resume deleted" });
  } catch (error) {
    return serverError(res, error, "Delete resume error");
  }
};
