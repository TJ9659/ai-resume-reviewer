import { NextFunction, Request, Response } from "express";
import { isValidObjectId } from "mongoose";
import { readSession } from "../services/session.service";

export const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  const userId = readSession(req.cookies?.token);

  if (!userId || !isValidObjectId(userId)) {
    return res.status(401).json({ success: false, message: "Not signed in" });
  }

  req.userId = userId;
  next();
};
