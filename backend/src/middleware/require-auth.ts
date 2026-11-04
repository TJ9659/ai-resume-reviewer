import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is not set");
}

export const requireAuth = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const token = req.cookies?.token;

  if (typeof token !== "string" || !token) {
    return res.status(401).json({ success: false, message: "Not signed in" });
  }
    let userId: string;
  try {
    ({userId} = jwt.verify(token, JWT_SECRET) as { userId: string });
  } catch (error) {
    return res.status(401).json({ success: false, message: "Not signed in" });
  }

  req.userId = userId;
  next();
};
