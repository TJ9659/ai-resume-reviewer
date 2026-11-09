import { Request, Response } from 'express';
import rateLimit from 'express-rate-limit';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const countedIfAiWasUsed = (_req: Request, res: Response) =>
  res.statusCode < 400 || res.locals.aiCalled === true;

const userKey = (req: Request) => req.userId!;

export const markAiCalled = (res: Response) => {
  res.locals.aiCalled = true;
};

export const sampleLimiter = rateLimit({
  windowMs: HOUR,
  limit: 3,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipFailedRequests: true,
  requestWasSuccessful: countedIfAiWasUsed,
  message: { success: false, message: 'You’ve used your free previews for now. Sign in or try again in an hour.' },
});

export const reviewLimiter = rateLimit({
  windowMs: HOUR,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipFailedRequests: true,
  requestWasSuccessful: countedIfAiWasUsed,
  keyGenerator: userKey,
  message: { success: false, message: 'You’ve reached 10 reviews this hour. Please try again later.' },
});

export const importLimiter = rateLimit({
  windowMs: HOUR,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipFailedRequests: true,
  requestWasSuccessful: countedIfAiWasUsed,
  keyGenerator: userKey,
  message: { success: false, message: 'You’ve imported 10 files this hour. Please try again later.' },
});

export const dailyAiLimiter = rateLimit({
  windowMs: DAY,
  limit: 30,
  standardHeaders: false,
  legacyHeaders: false,
  skipFailedRequests: true,
  requestWasSuccessful: countedIfAiWasUsed,
  keyGenerator: userKey,
  message: { success: false, message: 'You’ve reached today’s limit of 30 AI requests. Please try again tomorrow.' },
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts. Please try again later.' },
});
