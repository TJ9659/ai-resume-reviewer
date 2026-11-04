import { CookieOptions, Request, Response } from "express";
import { UserModel } from "../models/auth.model";
import crypto from "node:crypto";
import argon2 from "argon2";
import jwt from "jsonwebtoken";
import { sendVerificationEmail } from "../services/email.service";

const JWT_SECRET = process.env.JWT_SECRET;
const CLIENT_URL = process.env.CLIENT_URL || "http://localhost:4200";

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is not set");
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;
const VERIFICATION_TOKEN_LIFETIME = 24 * 60 * 60 * 1000;
const SESSION_LIFETIME = 7 * 24 * 60 * 60 * 1000;

const CHECK_EMAIL_MESSAGE = "Check your email for a confirmation link";

const cookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
};

const hashToken = (token: string) =>
  crypto.createHash("sha256").update(token).digest("hex");

const createVerificationToken = () => {
  const rawToken = crypto.randomBytes(32).toString("hex");

  return {
    link: `${CLIENT_URL}/verify-email?token=${rawToken}`,
    verificationTokenHash: hashToken(rawToken),
    verificationTokenExpiresAt: new Date(Date.now() + VERIFICATION_TOKEN_LIFETIME),
  };
};

const normalizeEmail = (email: unknown) =>
  typeof email === "string" ? email.trim().toLowerCase() : "";

export const registerUser = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;

    if (!EMAIL_PATTERN.test(email)) {
      return res.status(400).json({ message: "Enter a valid email address" });
    }

    if (typeof password !== "string" || password.length < MIN_PASSWORD_LENGTH) {
      return res
        .status(400)
        .json({ message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` });
    }

    const existingUser = await UserModel.findOne({ email });

    if (existingUser) {
      return res.status(201).json({ message: CHECK_EMAIL_MESSAGE });
    }

    const passwordHash = await argon2.hash(password);
    const { link, verificationTokenHash, verificationTokenExpiresAt } =
      createVerificationToken();

    const newUser = new UserModel({
      email,
      passwordHash,
      verificationTokenHash,
      verificationTokenExpiresAt,
    });

    await newUser.save();

    await sendVerificationEmail(email, link);

    return res.status(201).json({ message: CHECK_EMAIL_MESSAGE });
  } catch (error) {
    console.error("Register error:", error);
    return res.status(500).json({ message: "Error registering user" });
  }
};

export const verifyEmail = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  try {
    const token = req.body?.token;

    if (typeof token !== "string" || !token) {
      return res.status(400).json({ message: "Invalid or expired link" });
    }

    const user = await UserModel.findOne({
      verificationTokenHash: hashToken(token),
      verificationTokenExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      return res.status(400).json({ message: "Invalid or expired link" });
    }

    user.emailVerified = true;
    user.verificationTokenHash = undefined;
    user.verificationTokenExpiresAt = undefined;

    await user.save();

    return res.status(200).json({ message: "Email confirmed" });
  } catch (error) {
    console.error("Verify email error:", error);
    return res.status(500).json({ message: "Error confirming email" });
  }
};

export const resendVerification = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  try {
    const email = normalizeEmail(req.body?.email);
    const user = await UserModel.findOne({ email });

    if (user && !user.emailVerified) {
      const { link, verificationTokenHash, verificationTokenExpiresAt } =
        createVerificationToken();

      user.verificationTokenHash = verificationTokenHash;
      user.verificationTokenExpiresAt = verificationTokenExpiresAt;

      await user.save();

      await sendVerificationEmail(email, link);
    }

    return res.status(200).json({ message: CHECK_EMAIL_MESSAGE });
  } catch (error) {
    console.error("Resend verification error:", error);
    return res.status(500).json({ message: "Error sending email" });
  }
};

export const loginUser = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  try {
    const email = normalizeEmail(req.body?.email);
    const password = req.body?.password;

    if (!email || typeof password !== "string" || !password) {
      return res
        .status(400)
        .json({ message: "Email and password are required" });
    }

    const user = await UserModel.findOne({ email });

    if (!user || !user.passwordHash) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const isPasswordValid = await argon2.verify(user.passwordHash, password);

    if (!isPasswordValid) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (!user.emailVerified) {
      return res.status(403).json({
        message: "Please confirm your email before signing in",
        code: "EMAIL_NOT_VERIFIED",
      });
    }

    const token = jwt.sign({ userId: user._id }, JWT_SECRET, {
      expiresIn: "7d",
    });

    res.cookie("token", token, { ...cookieOptions, maxAge: SESSION_LIFETIME });

    return res.status(200).json({ user: { id: user._id, email: user.email } });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ message: "Error logging in" });
  }
};

export const logoutUser = (_req: Request, res: Response): Response => {
  res.clearCookie("token", cookieOptions);

  return res.status(200).json({ message: "Signed out" });
};

export const getCurrentUser = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  try {
    const token = req.cookies?.token;

    if (typeof token !== "string" || !token) {
      return res.status(401).json({ message: "Not signed in" });
    }

    const { userId } = jwt.verify(token, JWT_SECRET) as { userId: string };
    const user = await UserModel.findById(userId);

    if (!user) {
      return res.status(401).json({ message: "Not signed in" });
    }

    return res.status(200).json({ user: { id: user._id, email: user.email } });
  } catch (error) {
    return res.status(401).json({ message: "Not signed in" });
  }
};
