import { CookieOptions, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";

const COOKIE_NAME = "token";
const SESSION_LIFETIME = 7 * 24 * 60 * 60 * 1000;

const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: env.isProduction,
  path: "/",
};

export const startSession = (res: Response, userId: string) => {
  const token = jwt.sign({ userId }, env.jwtSecret, { algorithm: "HS256", expiresIn: "7d" });
  res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: SESSION_LIFETIME });
};

export const endSession = (res: Response) => {
  res.clearCookie(COOKIE_NAME, cookieOptions);
};

export const readSession = (token: unknown): string | null => {
  if (typeof token !== "string" || !token) return null;

  try {
    const payload = jwt.verify(token, env.jwtSecret, { algorithms: ["HS256"] });
    if (typeof payload === "object" && typeof payload.userId === "string") return payload.userId;
    return null;
  } catch {
    return null;
  }
};
