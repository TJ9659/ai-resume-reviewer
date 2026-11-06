import { Request, Response } from "express";
import { ReviewModel } from "../models/review.model";
import { ResumeModel } from "../models/resume.model";
import {
  buildExistingReviewPrompt,
  buildReviewPrompt,
  buildSamplePrompt,
  existingReviewSchema,
  reviewSchema,
  sampleSchema,
} from "../prompts/review.prompts";
import { AiBusyError, generateJson } from "../services/gemini.service";
import { extractResumeText } from "../services/resume-text.service";
import {
  bulletMap,
  cleanCategories,
  cleanCategoryFeedback,
  cleanResume,
  cleanReviewFixes,
  cleanSampleFixes,
  scoreLabel,
  scoresOf,
  weightedScore,
} from "../services/review-output.service";
import { IReviewTarget } from "../models/review.model";
import { IBullet, IResumeContent } from "../models/resume.model";
import {
  EXPERIENCE_LEVEL_KEYS,
  EXPERIENCE_LEVELS,
  ExperienceLevel,
  JOB_TYPE_KEYS,
  JOB_TYPES,
  JobType,
  MAX_JOB_DESCRIPTION_LENGTH,
} from "../constants/targets";
import { isValidObjectId, Types } from "mongoose";

const MAX_RESUME_LENGTH = 20000;

const titleFromFileName = (fileName: string) =>
  fileName.replace(/\.(pdf|docx)$/i, "").trim().slice(0, 100) || "Untitled resume";

class ResumeInputError extends Error {}

const readResume = async (file?: Express.Multer.File) => {
  if (!file) {
    throw new ResumeInputError("Please upload your resume.");
  }

  let resumeText: string;
  try {
    resumeText = (await extractResumeText(file)).trim();
  } catch {
    throw new ResumeInputError(
      "We couldn’t read that file. Try another PDF or DOCX.",
    );
  }

  if (!resumeText) {
    throw new ResumeInputError(
      "We couldn’t find any text in that file. If it’s a scan or an image, upload a text-based PDF or DOCX.",
    );
  }

  if (resumeText.length > MAX_RESUME_LENGTH) {
    throw new ResumeInputError("Your resume is too long to review.");
  }

  return resumeText;
};

const readTarget = (body: Record<string, unknown> | undefined): IReviewTarget => {
  const jobType = body?.jobType;
  const experienceLevel = body?.experienceLevel;
  const jobDescription =
    typeof body?.jobDescription === "string" ? body.jobDescription.trim() : "";

  if (typeof jobType !== "string" || !JOB_TYPE_KEYS.includes(jobType as JobType)) {
    throw new ResumeInputError("Please choose a job type.");
  }

  if (
    typeof experienceLevel !== "string" ||
    !EXPERIENCE_LEVEL_KEYS.includes(experienceLevel as ExperienceLevel)
  ) {
    throw new ResumeInputError("Please choose your years of experience.");
  }

  if (jobDescription.length > MAX_JOB_DESCRIPTION_LENGTH) {
    throw new ResumeInputError("That job description is too long. Paste the main part only.");
  }

  return {
    jobType: jobType as JobType,
    experienceLevel: experienceLevel as ExperienceLevel,
    jobDescription: jobDescription || undefined,
  };
};

const scoreReview = (aiOutput: Record<string, unknown>, bulletIds: Map<string, IBullet>) => {
  const categories = cleanCategoryFeedback(aiOutput.categories);
  const score = weightedScore(scoresOf(categories));
  return {
    categories,
    score,
    label: scoreLabel(score),
    fixes: cleanReviewFixes(aiOutput.fixes, bulletIds),
  };
};

const toOptions = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

const sendError = (res: Response, error: unknown, context: string) => {
  if (error instanceof ResumeInputError) {
    return res.status(400).json({ success: false, message: error.message });
  }

  if (error instanceof AiBusyError) {
    return res.status(503).json({
      success: false,
      message: "The AI is busy right now. Please try again in a minute.",
    });
  }

  console.error(`${context}:`, error);
  return res
    .status(500)
    .json({ success: false, message: "Server error processing request." });
};

export const analyzeSampleResume = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  try {
    const resumeText = await readResume(req.file);
    const aiOutput = await generateJson(
      buildSamplePrompt(resumeText),
      sampleSchema,
    );

    const categories = cleanCategories(aiOutput.categories);
    const score = weightedScore(categories);
    const fixes = cleanSampleFixes(aiOutput.fixes);

    return res.status(200).json({
      success: true,
      data: {
        score,
        label: scoreLabel(score),
        categories,
        fixes,
        fixCount: fixes.length,
      },
    });
  } catch (error) {
    return sendError(res, error, "Sample review error");
  }
};

export const createReview = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  try {
    const target = readTarget(req.body);
    const resumeText = await readResume(req.file);
    const aiOutput = await generateJson(
      buildReviewPrompt(resumeText, target),
      reviewSchema,
    );

    const { resume: content, bulletIds } = cleanResume(aiOutput.resume);
    if (!content.sections.length) {
      throw new ResumeInputError(
        "We couldn’t make sense of that resume. Try another PDF or DOCX.",
      );
    }

    const { categories, score, label, fixes } = scoreReview(aiOutput, bulletIds);
    const reviewId = new Types.ObjectId();
    const now = new Date();

    const resume = await ResumeModel.create({
      userId: req.userId,
      title: titleFromFileName(req.file!.originalname),
      content,
      contentUpdatedAt: now,
      latestReview: { reviewId, score, label, reviewedAt: now },
    });

    try {
      await ReviewModel.create({
        _id: reviewId,
        userId: req.userId,
        resumeId: resume._id,
        target,
        score,
        label,
        categories,
        snapshot: content,
        fixes,
      });
    } catch (error) {
      await ResumeModel.deleteOne({ _id: resume._id });
      throw error;
    }

    return res.status(201).json({
      success: true,
      data: { resumeId: resume._id, reviewId },
    });
  } catch (error) {
    return sendError(res, error, "Review error");
  }
};

export const reviewExistingResume = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(404).json({ success: false, message: "Resume not found" });
  }

  try {
    const target = readTarget(req.body);

    const resume = await ResumeModel.findOne({ _id: req.params.id, userId: req.userId });
    if (!resume) {
      return res.status(404).json({ success: false, message: "Resume not found" });
    }

    const content = resume.toObject().content as IResumeContent;
    if (!content.sections.length) {
      throw new ResumeInputError("Add some content to this resume before reviewing it.");
    }

    const aiOutput = await generateJson(
      buildExistingReviewPrompt(content, target),
      existingReviewSchema,
    );
    const { categories, score, label, fixes } = scoreReview(aiOutput, bulletMap(content));

    const review = await ReviewModel.create({
      userId: req.userId,
      resumeId: resume._id,
      target,
      score,
      label,
      categories,
      snapshot: content,
      fixes,
    });

    await ResumeModel.updateOne(
      { _id: resume._id },
      { $set: { latestReview: { reviewId: review._id, score, label, reviewedAt: review.createdAt } } },
    );

    return res.status(201).json({
      success: true,
      data: { resumeId: resume._id, reviewId: review._id },
    });
  } catch (error) {
    return sendError(res, error, "Review existing resume error");
  }
};

export const getReviewOptions = (_req: Request, res: Response): Response =>
  res.status(200).json({
    success: true,
    data: {
      jobTypes: toOptions(JOB_TYPES),
      experienceLevels: toOptions(EXPERIENCE_LEVELS),
    },
  });

export const getReview = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  if (!isValidObjectId(req.params.id)) {
    return res
      .status(404)
      .json({ success: false, message: "Review not found" });
  }

  try {
    const review = await ReviewModel.findOne({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!review) {
      return res
        .status(404)
        .json({ success: false, message: "Review not found" });
    }

    return res.status(200).json({ success: true, data: review });
  } catch (error) {
    return sendError(res, error, "Get review error");
  }
};
