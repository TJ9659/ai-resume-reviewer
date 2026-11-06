import { Request, Response } from "express";
import { isValidObjectId, Types } from "mongoose";
import { ResumeModel } from "../models/resume.model";
import { ReviewModel } from "../models/review.model";
import { badRequest, HttpError, notFound } from "../utils/http-error";

const FIX_ACTIONS = ["apply", "dismiss", "done", "reopen"] as const;
type FixAction = (typeof FIX_ACTIONS)[number];

const MAX_BULLET_LENGTH = 500;
const BULLET_TEXT = "content.sections.$[].entries.$[].bullets.$[b].text";

interface BulletMatch {
  id: string;
  text?: string;
}

const setBulletText = async (
  resumeId: Types.ObjectId,
  userId: string | undefined,
  bullet: BulletMatch,
  newText: string,
) => {
  const match = bullet.text === undefined ? { id: bullet.id } : { id: bullet.id, text: bullet.text };
  const arrayFilter = Object.fromEntries(Object.entries(match).map(([key, value]) => [`b.${key}`, value]));

  const result = await ResumeModel.updateOne(
    { _id: resumeId, userId, "content.sections.entries.bullets": { $elemMatch: match } },
    { $set: { [BULLET_TEXT]: newText, contentUpdatedAt: new Date() } },
    { arrayFilters: [arrayFilter] },
  );
  return result.matchedCount > 0;
};

const readAction = (value: unknown): FixAction => {
  if (typeof value === "string" && (FIX_ACTIONS as readonly string[]).includes(value)) {
    return value as FixAction;
  }
  throw badRequest("Unknown action.");
};

const readText = (value: unknown, fallback = "") => {
  const text = typeof value === "string" ? value.trim() : fallback;
  if (!text) throw badRequest("The new bullet can’t be empty.");
  if (text.length > MAX_BULLET_LENGTH) throw badRequest("That bullet is too long. Keep it under two lines.");
  return text;
};

export const updateFix = async (req: Request, res: Response) => {
  if (!isValidObjectId(req.params.id)) throw notFound("Review not found");
  const action = readAction(req.body?.action);

  const review = await ReviewModel.findOne({ _id: req.params.id, userId: req.userId });
  if (!review) throw notFound("Review not found");

  const fix = review.fixes.find((item) => item.id === req.params.fixId);
  if (!fix) throw notFound("Fix not found");

  let contentChanged = false;

  if (action === "apply") {
    if (!fix.bulletId) throw badRequest("This fix isn’t about one bullet. Mark it as done instead.");
    const text = readText(req.body?.text, fix.suggestion);

    const updated = await setBulletText(review.resumeId, req.userId, { id: fix.bulletId }, text);
    if (!updated) {
      throw new HttpError(409, "That bullet is no longer in your resume, so this fix can’t be applied.");
    }

    fix.status = "applied";
    fix.appliedText = text;
    contentChanged = true;
  }

  if (action === "dismiss") fix.status = "dismissed";

  if (action === "done") fix.status = "applied";

  if (action === "reopen") {
    if (fix.bulletId && fix.original && fix.appliedText) {
      contentChanged = await setBulletText(
        review.resumeId,
        req.userId,
        { id: fix.bulletId, text: fix.appliedText },
        fix.original,
      );
    }
    fix.status = "open";
    fix.appliedText = undefined;
  }

  await review.save();

  res.status(200).json({ success: true, data: { fix, contentChanged } });
};
