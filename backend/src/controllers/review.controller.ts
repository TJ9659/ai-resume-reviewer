import { Request, Response } from "express";
import { isValidObjectId, Types } from "mongoose";
import {
  EXPERIENCE_LEVEL_KEYS,
  EXPERIENCE_LEVELS,
  ExperienceLevel,
  JOB_TYPE_KEYS,
  JOB_TYPES,
  JobType,
  MAX_JOB_DESCRIPTION_LENGTH,
} from "../constants/targets";
import { IBullet, IResumeContent, ResumeModel } from "../models/resume.model";
import { IReviewTarget, ReviewModel } from "../models/review.model";
import {
  buildExistingReviewPrompt,
  buildReviewPrompt,
  buildSamplePrompt,
} from "../prompts/review.prompts";
import { existingReviewSchema, reviewSchema, sampleSchema } from "../prompts/review.schemas";
import { generateJson } from "../services/gemini.service";
import { extractResumeText } from "../services/resume-text.service";
import {
  bulletMap,
  cleanCategories,
  cleanCategoryFeedback,
  cleanResume,
  cleanReviewFixes,
  cleanSampleFixes,
  findUnmatchedBullets,
  removeBullets,
  scoreLabel,
  scoresOf,
  weightedScore,
} from "../services/review-output.service";
import { badRequest, notFound } from "../utils/http-error";
import { applyRuleCap, ruleCaps } from "../services/rule-scores";
import { CATEGORY_KEYS } from "../constants/categories";
import { ACCURATE_GEMINI_MODELS } from "../constants/gemini";

const MAX_RESUME_LENGTH = 20000;
const RESUME_NOT_FOUND = "Resume not found";
const REVIEW_NOT_FOUND = "Review not found";

const titleFromFileName = (fileName: string) =>
  fileName.replace(/\.(pdf|docx)$/i, "").trim().slice(0, 100) || "Untitled resume";

const readResume = async (file?: Express.Multer.File) => {
  if (!file) throw badRequest("Please upload your resume.");

  let resumeText: string;
  try {
    resumeText = (await extractResumeText(file)).trim();
  } catch {
    throw badRequest("We couldn’t read that file. Try another PDF or DOCX.");
  }

  if (!resumeText) {
    throw badRequest(
      "We couldn’t find any text in that file. If it’s a scan or an image, upload a text-based PDF or DOCX.",
    );
  }

  if (resumeText.length > MAX_RESUME_LENGTH) {
    throw badRequest("Your resume is too long to review.");
  }

  return resumeText;
};

const readTarget = (body: Record<string, unknown> | undefined): IReviewTarget => {
  const jobType = body?.jobType;
  const experienceLevel = body?.experienceLevel;
  const jobDescription =
    typeof body?.jobDescription === "string" ? body.jobDescription.trim() : "";

  if (typeof jobType !== "string" || !JOB_TYPE_KEYS.includes(jobType as JobType)) {
    throw badRequest("Please choose a job type.");
  }

  if (
    typeof experienceLevel !== "string" ||
    !EXPERIENCE_LEVEL_KEYS.includes(experienceLevel as ExperienceLevel)
  ) {
    throw badRequest("Please choose your years of experience.");
  }

  if (jobDescription.length > MAX_JOB_DESCRIPTION_LENGTH) {
    throw badRequest("That job description is too long. Paste the main part only.");
  }

  return {
    jobType: jobType as JobType,
    experienceLevel: experienceLevel as ExperienceLevel,
    jobDescription: jobDescription || undefined,
  };
};

const scoreReview = (
  aiOutput: Record<string, unknown>,
  bulletIds: Map<string, IBullet>,
  content: IResumeContent,
  target: IReviewTarget,
) => {
  const caps = ruleCaps(content, target.experienceLevel);
  const aiCategories = cleanCategoryFeedback(aiOutput.categories);
  const categories = Object.fromEntries(
    CATEGORY_KEYS.map((key) => [key, applyRuleCap(key, aiCategories[key], caps)]),
  ) as typeof aiCategories;
  const score = weightedScore(scoresOf(categories));
  return {
    categories,
    score,
    label: scoreLabel(score),
    fixes: cleanReviewFixes(aiOutput.fixes, bulletIds),
  };
};

const hasBullets = (content: IResumeContent) => {
  for (const section of content.sections) {
    for (const entry of section.entries) {
      if (entry.bullets.length) return true;
    }
  }
  return false;
};

const toOptions = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

export const analyzeSampleResume = async (req: Request, res: Response) => {
  const resumeText = await readResume(req.file);
  const aiOutput = await generateJson(buildSamplePrompt(resumeText), sampleSchema);

  const categories = cleanCategories(aiOutput.categories);
  const score = weightedScore(categories);
  const fixes = cleanSampleFixes(aiOutput.fixes);

  res.status(200).json({
    success: true,
    data: {
      score,
      label: scoreLabel(score),
      categories,
      fixes,
      fixCount: fixes.length,
    },
  });
};

const reviewUploadedText = async (
  resumeText: string,
  target: IReviewTarget,
  models?: readonly string[],
) => {
  const aiOutput = await generateJson(buildReviewPrompt(resumeText, target), reviewSchema, models);
  const { resume: content, bulletIds } = cleanResume(aiOutput.resume);
  const unmatched = findUnmatchedBullets(content, resumeText);
  return { aiOutput, content, bulletIds, unmatched };
};

export const createReview = async (req: Request, res: Response) => {
  const target = readTarget(req.body);
  const resumeText = await readResume(req.file);

  let attempt = await reviewUploadedText(resumeText, target);
  if (attempt.unmatched.length) {
    const retry = await reviewUploadedText(resumeText, target, ACCURATE_GEMINI_MODELS);
    if (retry.unmatched.length < attempt.unmatched.length) attempt = retry;
  }

  if (attempt.unmatched.length) {
    console.warn(
      `Dropped ${attempt.unmatched.length} bullet(s) not found in the uploaded resume:`,
      attempt.unmatched.map((bullet) => bullet.text),
    );
  }

  const { aiOutput } = attempt;
  const { content, bulletIds } = removeBullets(attempt.content, attempt.bulletIds, attempt.unmatched);
  if (!content.sections.length) {
    throw badRequest("We couldn’t make sense of that resume. Try another PDF or DOCX.");
  }

  const { categories, score, label, fixes } = scoreReview(aiOutput, bulletIds, content, target);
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

  res.status(201).json({
    success: true,
    data: { resumeId: resume._id, reviewId },
  });
};

export const reviewExistingResume = async (req: Request, res: Response) => {
  if (!isValidObjectId(req.params.id)) throw notFound(RESUME_NOT_FOUND);

  const target = readTarget(req.body);

  const resume = await ResumeModel.findOne({ _id: req.params.id, userId: req.userId });
  if (!resume) throw notFound(RESUME_NOT_FOUND);

  const content = resume.toObject().content as IResumeContent;
  if (!hasBullets(content)) {
    throw badRequest("Add some content to this resume before reviewing it.");
  }

  const aiOutput = await generateJson(
    buildExistingReviewPrompt(content, target),
    existingReviewSchema,
  );
  const { categories, score, label, fixes } = scoreReview(
    aiOutput,
    bulletMap(content),
    content,
    target,
  );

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

  res.status(201).json({
    success: true,
    data: { resumeId: resume._id, reviewId: review._id },
  });
};

export const getReviewOptions = (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    data: {
      jobTypes: toOptions(JOB_TYPES),
      experienceLevels: toOptions(EXPERIENCE_LEVELS),
    },
  });
};

export const getReview = async (req: Request, res: Response) => {
  if (!isValidObjectId(req.params.id)) throw notFound(REVIEW_NOT_FOUND);

  const review = await ReviewModel.findOne({ _id: req.params.id, userId: req.userId }).populate(
    "resumeId",
    "title",
  );
  if (!review) throw notFound(REVIEW_NOT_FOUND);

  res.status(200).json({ success: true, data: review });
};
