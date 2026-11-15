import { Request, Response } from "express";
import crypto from "node:crypto";
import argon2 from "argon2";
import { env } from "../config/env";
import { UserModel } from "../models/auth.model";
import { ResumeModel } from "../models/resume.model";
import { ReviewModel } from "../models/review.model";
import { sendVerificationEmail } from "../services/email.service";
import { endSession, startSession } from "../services/session.service";
import { badRequest, HttpError } from "../utils/http-error";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const VERIFICATION_TOKEN_LIFETIME = 24 * 60 * 60 * 1000;

const CHECK_EMAIL_MESSAGE = "Check your email for a confirmation link";
const WRONG_LOGIN_MESSAGE = "Invalid email or password";

let dummyHash: Promise<string> | undefined;
const getDummyHash = () => {
  if (!dummyHash) dummyHash = argon2.hash("not-a-real-password");
  return dummyHash;
};

const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");

const createVerificationToken = () => {
  const rawToken = crypto.randomBytes(32).toString("hex");

  return {
    link: `${env.appUrl}/verify-email?token=${rawToken}`,
    verificationTokenHash: hashToken(rawToken),
    verificationTokenExpiresAt: new Date(Date.now() + VERIFICATION_TOKEN_LIFETIME),
  };
};

const normalizeEmail = (email: unknown) => (typeof email === "string" ? email.trim().toLowerCase() : "");

const readNewPassword = (password: unknown) => {
  if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
    throw badRequest(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`);
  }
  if (password.length > MAX_PASSWORD_LENGTH) {
    throw badRequest(`Password must be at most ${MAX_PASSWORD_LENGTH} characters`);
  }
  return password;
};

export const registerUser = async (req: Request, res: Response) => {
  const email = normalizeEmail(req.body?.email);
  if (!EMAIL_PATTERN.test(email)) throw badRequest("Enter a valid email address");
  const password = readNewPassword(req.body?.password);

  const passwordHash = await argon2.hash(password);
  const existingUser = await UserModel.findOne({ email });

  if (existingUser?.emailVerified) {
    res.status(201).json({ success: true, message: CHECK_EMAIL_MESSAGE });
    return;
  }

  const { link, verificationTokenHash, verificationTokenExpiresAt } = createVerificationToken();

  if (existingUser) {
    existingUser.passwordHash = passwordHash;
    existingUser.verificationTokenHash = verificationTokenHash;
    existingUser.verificationTokenExpiresAt = verificationTokenExpiresAt;
    await existingUser.save();
  } else {
    await UserModel.create({ email, passwordHash, verificationTokenHash, verificationTokenExpiresAt });
  }

  await sendVerificationEmail(email, link);
  res.status(201).json({ success: true, message: CHECK_EMAIL_MESSAGE });
};

export const verifyEmail = async (req: Request, res: Response) => {
  const token = req.body?.token;
  if (typeof token !== "string" || !token) throw badRequest("Invalid or expired link");

  const user = await UserModel.findOne({
    verificationTokenHash: hashToken(token),
    verificationTokenExpiresAt: { $gt: new Date() },
  });
  if (!user) throw badRequest("Invalid or expired link");

  user.emailVerified = true;
  user.verificationTokenHash = undefined;
  user.verificationTokenExpiresAt = undefined;
  await user.save();

  endSession(res);
  res.status(200).json({ success: true, message: "Email confirmed" });
};

export const resendVerification = async (req: Request, res: Response) => {
  const email = normalizeEmail(req.body?.email);
  const user = email ? await UserModel.findOne({ email }) : null;

  if (user && !user.emailVerified) {
    const { link, verificationTokenHash, verificationTokenExpiresAt } = createVerificationToken();
    user.verificationTokenHash = verificationTokenHash;
    user.verificationTokenExpiresAt = verificationTokenExpiresAt;
    await user.save();
    await sendVerificationEmail(email, link);
  }

  res.status(200).json({ success: true, message: CHECK_EMAIL_MESSAGE });
};

export const loginUser = async (req: Request, res: Response) => {
  const email = normalizeEmail(req.body?.email);
  const password = req.body?.password;

  if (!email || typeof password !== "string" || !password || password.length > MAX_PASSWORD_LENGTH) {
    throw badRequest("Email and password are required");
  }

  const user = await UserModel.findOne({ email });

  if (!user || !user.passwordHash) {
    await argon2.verify(await getDummyHash(), password);
    throw new HttpError(401, WRONG_LOGIN_MESSAGE);
  }

  if (!(await argon2.verify(user.passwordHash, password))) {
    throw new HttpError(401, WRONG_LOGIN_MESSAGE);
  }

  if (!user.emailVerified) {
    res.status(403).json({
      success: false,
      message: "Please confirm your email before signing in",
      code: "EMAIL_NOT_VERIFIED",
    });
    return;
  }

  startSession(res, user._id.toString());
  res.status(200).json({ success: true, user: { id: user._id, email: user.email } });
};

export const logoutUser = (_req: Request, res: Response) => {
  endSession(res);
  res.status(200).json({ success: true, message: "Signed out" });
};

export const getCurrentUser = async (req: Request, res: Response) => {
  const user = await UserModel.findById(req.userId);
  if (!user) {
    endSession(res);
    throw new HttpError(401, "Not signed in");
  }

  res.status(200).json({ success: true, user: { id: user._id, email: user.email } });
};

export const deleteAccount = async (req: Request, res: Response) => {
  const userId = req.userId;

  await ReviewModel.deleteMany({ userId });
  await ResumeModel.deleteMany({ userId });
  await UserModel.deleteOne({ _id: userId });

  endSession(res);
  res.status(200).json({ success: true, message: "Your account and all your resumes were deleted." });
};
