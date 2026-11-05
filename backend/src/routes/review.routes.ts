import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { analyzeSampleResume, createReview, deleteReview, getReview, listReviews } from '../controllers/review.controller';
import { uploadResume } from '../middleware/upload';
import { requireAuth } from '../middleware/require-auth';

const router = Router();

const sampleLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'You’ve used your free previews for now. Sign in or try again in an hour.' },
});

const reviewLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => req.userId!,
  message: { success: false, message: 'You’ve reached 10 reviews this hour. Please try again later.' },
});

router.post('/sample', sampleLimiter, uploadResume, analyzeSampleResume);
router.post('/', requireAuth, reviewLimiter, uploadResume, createReview);
router.get('/', requireAuth, listReviews);
router.get('/:id', requireAuth, getReview);
router.delete('/:id', requireAuth, deleteReview);


export default router;