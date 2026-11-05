import { Request, Response } from "express";
import { ReviewModel } from "../models/review.model";
import { ResumeModel } from "../models/resume.model";
import {
  buildReviewPrompt,
  buildSamplePrompt,
  reviewSchema,
  sampleSchema,
} from "../prompts/review.prompts";
import { AiBusyError, generateJson } from "../services/gemini.service";
import { extractResumeText } from "../services/resume-text.service";
import {
  cleanCategories,
  cleanResume,
  cleanReviewFixes,
  cleanSampleFixes,
  scoreLabel,
  weightedScore,
} from "../services/review-output.service";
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
    const resumeText = await readResume(req.file);
    const aiOutput = await generateJson(
      buildReviewPrompt(resumeText),
      reviewSchema,
    );

    const { resume: content, bulletIds } = cleanResume(aiOutput.resume);
    if (!content.sections.length) {
      throw new ResumeInputError(
        "We couldn’t make sense of that resume. Try another PDF or DOCX.",
      );
    }

    const categories = cleanCategories(aiOutput.categories);
    const score = weightedScore(categories);
    const label = scoreLabel(score);
    const reviewId = new Types.ObjectId();

    const resume = await ResumeModel.create({
      userId: req.userId,
      title: titleFromFileName(req.file!.originalname),
      content,
      latestReview: { reviewId, score, label, reviewedAt: new Date() },
    });

    try {
      await ReviewModel.create({
        _id: reviewId,
        userId: req.userId,
        resumeId: resume._id,
        score,
        label,
        categories,
        snapshot: content,
        fixes: cleanReviewFixes(aiOutput.fixes, bulletIds),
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

export const listReviews = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  try {
    const reviews = await ReviewModel.find({ userId: req.userId })
      .sort({ createdAt: -1 })
      .select("resumeId score label createdAt");
    return res.status(200).json({ success: true, data: reviews });
  } catch (error) {
    return sendError(res, error, "Listing error");
  }
};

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

export const deleteReview = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  if (!isValidObjectId(req.params.id)) {
    return res
      .status(404)
      .json({ success: false, message: "Review not found" });
  }
  try {
    const review = await ReviewModel.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!review) {
      return res
        .status(404)
        .json({ success: false, message: "Review not found" });
    }
    return res
      .status(200)
      .json({ success: true, message: "Deletion successful" });
  } catch (error) {
    return sendError(res, error, "Error deleting review");
  }
};
