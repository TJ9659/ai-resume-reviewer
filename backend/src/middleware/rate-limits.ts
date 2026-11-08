import rateLimit from 'express-rate-limit';

const HOUR = 60 * 60 * 1000;

export const sampleLimiter = rateLimit({
  windowMs: HOUR,
  limit: 3,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipFailedRequests: true,
  message: { success: false, message: 'You’ve used your free previews for now. Sign in or try again in an hour.' },
});

export const reviewLimiter = rateLimit({
  windowMs: HOUR,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipFailedRequests: true,
  keyGenerator: (req) => req.userId!,
  message: { success: false, message: 'You’ve reached 10 reviews this hour. Please try again later.' },
});

export const importLimiter = rateLimit({
  windowMs: HOUR,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipFailedRequests: true,
  keyGenerator: (req) => req.userId!,
  message: { success: false, message: 'You’ve imported 10 files this hour. Please try again later.' },
});
