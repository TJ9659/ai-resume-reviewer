import { Request, Response } from "express";
import { isValidObjectId, Types } from "mongoose";
import { IResumeContent, ISection, ResumeModel } from "../models/resume.model";
import { ReviewModel } from "../models/review.model";
import {
  DEFAULT_TEMPLATE_ID,
  STARTER_HEADINGS,
  TEMPLATE_IDS,
  TemplateId,
} from "../constants/templates";
import { badRequest, notFound } from "../utils/http-error";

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

const MAX_TITLE_LENGTH = 100;

const readTitle = (value: unknown) => {
  const title = typeof value === "string" ? value.trim() : "";
  if (!title) throw badRequest("Give your resume a name.");
  if (title.length > MAX_TITLE_LENGTH) throw badRequest("That name is too long.");
  return title;
};

const readTemplateId = (value: unknown) => {
  if (!TEMPLATE_IDS.includes(value as TemplateId)) throw badRequest("Unknown template.");
  return value as TemplateId;
};

const blankContent = (): IResumeContent => {
  const sections: ISection[] = [];
  for (let index = 0; index < STARTER_HEADINGS.length; index++) {
    sections.push({ id: `s${index + 1}`, heading: STARTER_HEADINGS[index], entries: [] });
  }
  return { name: "", contact: [], sections };
};

export const createResume = async (req: Request, res: Response) => {
  const title = readTitle(req.body?.title);
  let templateId = DEFAULT_TEMPLATE_ID;
  if (req.body?.templateId !== undefined) templateId = readTemplateId(req.body.templateId);

  const resume = await ResumeModel.create({
    userId: req.userId,
    title,
    templateId,
    content: blankContent(),
  });

  res.status(201).json({
    success: true,
    data: {
      _id: resume._id,
      title: resume.title,
      templateId: resume.templateId,
      contentUpdatedAt: resume.contentUpdatedAt,
    },
  });
};

const readResumeChanges = (body: Record<string, unknown> | undefined) => {
  const changes: { templateId?: TemplateId; title?: string } = {};

  if (body?.templateId !== undefined) changes.templateId = readTemplateId(body.templateId);
  if (body?.title !== undefined) changes.title = readTitle(body.title);

  if (!Object.keys(changes).length) throw badRequest("Nothing to change.");
  return changes;
};

export const updateResume = async (req: Request, res: Response) => {
  if (!isValidObjectId(req.params.id)) throw notFound(RESUME_NOT_FOUND);
  const changes = readResumeChanges(req.body);

  const resume = await ResumeModel.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId },
    { $set: changes },
    { returnDocument: "after" },
  ).select("title templateId contentUpdatedAt latestReview");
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
