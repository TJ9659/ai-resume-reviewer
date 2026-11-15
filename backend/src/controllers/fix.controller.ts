import { Request, Response } from "express";
import { HydratedDocument, isValidObjectId } from "mongoose";
import { IResume, IResumeContent, ResumeModel } from "../models/resume.model";
import { IFixEdit, ReviewModel } from "../models/review.model";
import { applyEdits, fixEdits, undoEdits } from "../services/fix-edits.service";
import { badRequest, HttpError, notFound } from "../utils/http-error";
import { hasPlaceholder } from "../services/edit-guards";

const FIX_ACTIONS = ["apply", "dismiss", "done", "reopen"] as const;
type FixAction = (typeof FIX_ACTIONS)[number];

const MAX_TEXT_LENGTH = 500;

const readAction = (value: unknown): FixAction => {
  if (typeof value === "string" && (FIX_ACTIONS as readonly string[]).includes(value)) {
    return value as FixAction;
  }
  throw badRequest("Unknown action.");
};

const readText = (value: unknown) => {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) throw badRequest("A change can’t be empty.");
  if (text.length > MAX_TEXT_LENGTH) throw badRequest("That change is too long. Keep it under two lines.");
  return text;
};

const readSelection = (value: unknown, count: number) => {
  if (value === undefined) return Array.from({ length: count }, (_, index) => index);
  if (!Array.isArray(value)) throw badRequest("Choose which changes to apply.");

  const selected: number[] = [];
  for (const item of value) {
    if (!Number.isInteger(item) || item < 0 || item >= count) throw badRequest("Choose which changes to apply.");
    if (!selected.includes(item)) selected.push(item);
  }
  if (!selected.length) throw badRequest("Choose at least one change to apply.");
  return selected;
};

const readTexts = (value: unknown, edits: IFixEdit[], selected: number[]) => {
  const given = Array.isArray(value) ? value : [];
  const texts = new Map<number, string>();
  for (const index of selected) {
    if (edits[index].action === "remove") continue;
    const text = readText(given[index] ?? edits[index].suggestion);
    if (hasPlaceholder(text)) {
      throw badRequest("Fill in the parts in [brackets] with your real details first.");
    }
    texts.set(index, text);
  }
  return texts;
};

const loadResume = async (resumeId: unknown, userId: string | undefined) => {
  const resume = await ResumeModel.findOne({ _id: resumeId, userId });
  if (!resume) throw notFound("Resume not found");
  return resume;
};

const editableContent = (resume: HydratedDocument<IResume>) =>
  structuredClone(resume.toObject().content) as IResumeContent;

const saveContent = async (resume: HydratedDocument<IResume>, content: IResumeContent) => {
  const result = await ResumeModel.updateOne(
    { _id: resume._id, userId: resume.userId, contentUpdatedAt: resume.contentUpdatedAt },
    { $set: { content, contentUpdatedAt: new Date() } },
  );
  if (!result.matchedCount) {
    throw new HttpError(409, "Your resume changed while this fix was being applied. Try again.");
  }
};

export const updateFix = async (req: Request, res: Response) => {
  if (!isValidObjectId(req.params.id)) throw notFound("Review not found");
  const action = readAction(req.body?.action);

  const review = await ReviewModel.findOne({ _id: req.params.id, userId: req.userId });
  if (!review) throw notFound("Review not found");

  const fix = review.fixes.find((item) => item.id === req.params.fixId);
  if (!fix) throw notFound("Fix not found");

  const saved = review.toObject().fixes.find((item) => item.id === fix.id)!;
  const edits = fixEdits(saved);
  let contentChanged = false;

  if (action === "apply") {
    if (!edits.length) throw badRequest("This fix has nothing to apply. Mark it as done instead.");
    const selected = readSelection(req.body?.selected, edits.length);
    const texts = readTexts(req.body?.texts, edits, selected);

    const resume = await loadResume(review.resumeId, req.userId);
    const content = editableContent(resume);
    const applied = applyEdits(content, edits, selected, texts);
    await saveContent(resume, content);

    fix.edits = applied;
    fix.status = "applied";
    contentChanged = true;
  }

  if (action === "dismiss") fix.status = "dismissed";

  if (action === "done") fix.status = "applied";

  if (action === "reopen") {
    if (edits.some((edit) => edit.applied)) {
      const resume = await loadResume(review.resumeId, req.userId);
      const content = editableContent(resume);
      const undone = undoEdits(content, edits);
      if (undone.changed) await saveContent(resume, content);
      fix.edits = undone.edits;
      contentChanged = undone.changed;
    } else {
      fix.edits = edits;
    }
    fix.status = "open";
  }

  if (!fix.edits.length) fix.edits = edits;
  fix.bulletId = undefined;
  fix.original = undefined;
  fix.suggestion = undefined;
  fix.appliedText = undefined;
  await review.save();

  res.status(200).json({ success: true, data: { fix, contentChanged } });
};
