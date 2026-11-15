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
import { IResumeContent, ResumeModel } from "../models/resume.model";
import { IReviewTarget, ReviewModel } from "../models/review.model";
import {
  buildExistingReviewPrompt,
  buildReviewPrompt,
  buildSamplePrompt,
  formatResumeContent,
} from "../prompts/review.prompts";
import { existingReviewSchema, reviewSchema, sampleSchema } from "../prompts/review.schemas";
import { generateJson } from "../services/gemini.service";
import { readResumeFile } from "../services/resume-text.service";
import { hasBullets } from "../services/resume-content.service";
import { HiddenText, hideDetails, restoreDetails } from "../services/privacy.service";
import { markAiCalled } from "../middleware/rate-limits";
import {
  cleanCategories,
  cleanCategoryFeedback,
  cleanReviewFixes,
  cleanSampleFixes,
  scoreLabel,
  scoresOf,
  weightedScore,
} from "../services/review-output.service";
import {
  cleanResume,
  contentIds,
  ContentIds,
  findUnmatchedBullets,
  removeBullets,
} from "../services/resume-copy.service";
import { badRequest, notFound } from "../utils/http-error";
import { applyRuleCap, HAS_RESULT, ruleCaps, workBulletItems } from "../services/rule-scores";
import { fixEdits } from "../services/fix-edits.service";
import { CATEGORY_KEYS, CATEGORY_WEIGHTS } from "../constants/categories";
import { ACCURATE_GEMINI_MODELS } from "../constants/gemini";

const RESUME_NOT_FOUND = "Resume not found";
const REVIEW_NOT_FOUND = "Review not found";
const SAMPLE_LEVEL: ExperienceLevel = "mid";

const titleFromFileName = (fileName: string) =>
  fileName.replace(/\.(pdf|docx)$/i, "").trim().slice(0, 100) || "Untitled resume";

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
  ids: ContentIds,
  content: IResumeContent,
  target: IReviewTarget,
  accepted: Set<string> = new Set(),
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
    fixes: cleanReviewFixes(aiOutput.fixes, ids, content, target.experienceLevel, accepted, aiOutput.results),
  };
};

const toOptions = (labels: Record<string, string>) =>
  Object.entries(labels).map(([value, label]) => ({ value, label }));

export const analyzeSampleResume = async (req: Request, res: Response) => {
  const resumeText = await readResumeFile(req.file);
  const hidden = hideDetails(resumeText);
  markAiCalled(res);
  const aiOutput = restoreDetails(
    await generateJson(buildSamplePrompt(hidden.text), sampleSchema),
    hidden.restore,
  );

  const parsed = cleanResume(aiOutput.resume);
  const unmatched = findUnmatchedBullets(parsed.resume, resumeText);
  const { content } = removeBullets(parsed.resume, parsed.ids, unmatched);

  const categories = cleanCategories(aiOutput.categories);
  if (content.sections.length) {
    const caps = ruleCaps(content, SAMPLE_LEVEL);
    for (const key of CATEGORY_KEYS) {
      const cap = caps[key];
      if (cap && cap.score < categories[key]) categories[key] = cap.score;
    }
  }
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
  hidden: HiddenText,
  target: IReviewTarget,
  models?: readonly string[],
) => {
  const aiOutput = restoreDetails(
    await generateJson(buildReviewPrompt(hidden.text, target), reviewSchema, models),
    hidden.restore,
  );
  const { resume: content, ids } = cleanResume(aiOutput.resume);
  const unmatched = findUnmatchedBullets(content, resumeText);
  return { aiOutput, content, ids, unmatched };
};

export const createReview = async (req: Request, res: Response) => {
  const target = readTarget(req.body);
  const resumeText = await readResumeFile(req.file);
  const hidden = hideDetails(resumeText);

  markAiCalled(res);
  let attempt = await reviewUploadedText(resumeText, hidden, target);
  if (attempt.unmatched.length) {
    const retry = await reviewUploadedText(resumeText, hidden, target, ACCURATE_GEMINI_MODELS);
    if (retry.unmatched.length < attempt.unmatched.length) attempt = retry;
  }

  if (attempt.unmatched.length) {
    console.warn(`Dropped ${attempt.unmatched.length} bullet(s) not found in the uploaded resume`);
  }

  const { aiOutput } = attempt;
  const { content, ids } = removeBullets(attempt.content, attempt.ids, attempt.unmatched);
  if (!content.sections.length) {
    throw badRequest("We couldn’t make sense of that resume. Try another PDF or DOCX.");
  }

  const { categories, score, label, fixes } = scoreReview(aiOutput, ids, content, target);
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

const acceptedBullets = async (resumeId: Types.ObjectId, userId: string | undefined, content: IResumeContent) => {
  const reviews = await ReviewModel.find({ resumeId, userId }, { fixes: 1 }).lean();
  const texts = new Set<string>();
  for (const review of reviews) {
    for (const fix of review.fixes) {
      for (const edit of fix.edits ?? []) {
        if (edit.applied && edit.action !== "remove" && edit.target.kind === "bullet" && edit.appliedText) {
          texts.add(edit.appliedText);
        }
      }
    }
  }

  const accepted = new Set<string>();
  for (const section of content.sections) {
    for (const entry of section.entries) {
      for (const bullet of entry.bullets) {
        if (texts.has(bullet.text)) accepted.add(bullet.id);
      }
    }
  }
  return accepted;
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

  const accepted = await acceptedBullets(resume._id, req.userId, content);
  const noResult = new Set(
    workBulletItems(content)
      .filter((bullet) => !HAS_RESULT.test(bullet.text))
      .map((bullet) => bullet.id),
  );
  const hidden = hideDetails(formatResumeContent(content, accepted, noResult), content.name);
  markAiCalled(res);
  const aiOutput = restoreDetails(
    await generateJson(buildExistingReviewPrompt(hidden.text, target), existingReviewSchema),
    hidden.restore,
  );
  const { categories, score, label, fixes } = scoreReview(
    aiOutput,
    contentIds(content),
    content,
    target,
    accepted,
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
      categoryWeights: CATEGORY_WEIGHTS,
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

  const data = review.toObject();
  const fixes = [];
  for (const fix of data.fixes) {
    const { bulletId, original, suggestion, appliedText, ...rest } = fix;
    fixes.push({ ...rest, edits: fixEdits(fix) });
  }

  res.status(200).json({ success: true, data: { ...data, fixes } });
};
