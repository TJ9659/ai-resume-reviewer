import { Request, Response } from "express";
import { HydratedDocument, isValidObjectId, Types } from "mongoose";
import { IResume, IResumeContent, ISection, ResumeModel } from "../models/resume.model";
import { ReviewModel } from "../models/review.model";
import {
  DEFAULT_TEMPLATE_ID,
  STARTER_HEADINGS,
  TEMPLATE_IDS,
  TemplateId,
} from "../constants/templates";
import { badRequest, HttpError, notFound } from "../utils/http-error";
import { ACCURATE_GEMINI_MODELS } from "../constants/gemini";
import { buildImportPrompt } from "../prompts/review.prompts";
import { importSchema } from "../prompts/review.schemas";
import { generateJson } from "../services/gemini.service";
import { readResumeFile } from "../services/resume-text.service";
import { cleanContent, hasBullets, sameContent } from "../services/resume-content.service";
import { markAiCalled } from "../middleware/rate-limits";
import { HiddenText, hideDetails, restoreDetails } from "../services/privacy.service";
import { cleanResume, findUnmatchedBullets, removeBullets } from "../services/resume-copy.service";

const RESUME_NOT_FOUND = "Resume not found";
const CHANGED_ELSEWHERE =
  "This resume was changed somewhere else, like by a fix or another tab. Reload to get the latest version.";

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

  res.status(201).json({ success: true, data: toSummary(resume) });
};

const toSummary = (resume: HydratedDocument<IResume>) => ({
  _id: resume._id,
  title: resume.title,
  templateId: resume.templateId,
  contentUpdatedAt: resume.contentUpdatedAt,
  latestReview: resume.latestReview,
});

interface ResumeChanges {
  templateId?: TemplateId;
  title?: string;
  content?: IResumeContent;
  contentUpdatedAt?: Date;
}

const readLoadedAt = (value: unknown) => {
  const date = typeof value === "string" ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) throw badRequest("Reload the page to keep editing.");
  return date;
};

const readResumeChanges = (body: Record<string, unknown> | undefined) => {
  const changes: ResumeChanges = {};

  if (body?.templateId !== undefined) changes.templateId = readTemplateId(body.templateId);
  if (body?.title !== undefined) changes.title = readTitle(body.title);
  if (body?.content !== undefined) {
    changes.content = cleanContent(body.content);
    changes.contentUpdatedAt = readLoadedAt(body.contentUpdatedAt);
  }

  if (!Object.keys(changes).length) throw badRequest("Nothing to change.");
  return changes;
};

export const updateResume = async (req: Request, res: Response) => {
  if (!isValidObjectId(req.params.id)) throw notFound(RESUME_NOT_FOUND);
  const changes = readResumeChanges(req.body);

  const resume = await ResumeModel.findOne({ _id: req.params.id, userId: req.userId });
  if (!resume) throw notFound(RESUME_NOT_FOUND);

  if (changes.title) resume.title = changes.title;
  if (changes.templateId) resume.templateId = changes.templateId;

  const current = resume.toObject().content as IResumeContent;
  if (changes.content && changes.contentUpdatedAt && !sameContent(current, changes.content)) {
    const now = new Date();
    const result = await ResumeModel.updateOne(
      { _id: resume._id, userId: resume.userId, contentUpdatedAt: changes.contentUpdatedAt },
      { $set: { title: resume.title, templateId: resume.templateId, content: changes.content, contentUpdatedAt: now } },
    );
    if (!result.matchedCount) throw new HttpError(409, CHANGED_ELSEWHERE);
    resume.contentUpdatedAt = now;
  } else {
    await resume.save();
  }

  res.status(200).json({ success: true, data: toSummary(resume) });
};

const readContentFromText = async (
  resumeText: string,
  hidden: HiddenText,
  models?: readonly string[],
) => {
  const aiOutput = restoreDetails(
    await generateJson(buildImportPrompt(hidden.text), importSchema, models),
    hidden.restore,
  );
  const { resume: content, ids } = cleanResume(aiOutput.resume);
  const unmatched = findUnmatchedBullets(content, resumeText);
  return { content, ids, unmatched };
};

export const importResume = async (req: Request, res: Response) => {
  if (!isValidObjectId(req.params.id)) throw notFound(RESUME_NOT_FOUND);

  const resume = await ResumeModel.findOne({ _id: req.params.id, userId: req.userId });
  if (!resume) throw notFound(RESUME_NOT_FOUND);

  if (hasBullets(resume.toObject().content as IResumeContent)) {
    throw new HttpError(409, "This resume already has content. Start a new resume to import a file.");
  }

  const resumeText = await readResumeFile(req.file);
  const hidden = hideDetails(resumeText);

  markAiCalled(res);
  let attempt = await readContentFromText(resumeText, hidden);
  if (attempt.unmatched.length) {
    const retry = await readContentFromText(resumeText, hidden, ACCURATE_GEMINI_MODELS);
    if (retry.unmatched.length < attempt.unmatched.length) attempt = retry;
  }

  const { content } = removeBullets(attempt.content, attempt.ids, attempt.unmatched);
  if (!content.sections.length) {
    throw badRequest("We couldn’t make sense of that resume. Try another PDF or DOCX.");
  }

  resume.content = content;
  resume.contentUpdatedAt = new Date();
  await resume.save();

  res.status(200).json({ success: true, data: { content, contentUpdatedAt: resume.contentUpdatedAt } });
};

export const deleteResume = async (req: Request, res: Response) => {
  if (!isValidObjectId(req.params.id)) throw notFound(RESUME_NOT_FOUND);

  const resume = await ResumeModel.findOneAndDelete({ _id: req.params.id, userId: req.userId });
  if (!resume) throw notFound(RESUME_NOT_FOUND);

  await ReviewModel.deleteMany({ resumeId: resume._id, userId: req.userId });

  res.status(200).json({ success: true, message: "Resume deleted" });
};
