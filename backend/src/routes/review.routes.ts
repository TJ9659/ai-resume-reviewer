import { Router } from 'express';
import {
  analyzeSampleResume,
  createReview,
  getReview,
  getReviewOptions,
} from '../controllers/review.controller';
import { updateFix } from '../controllers/fix.controller';
import { uploadResume } from '../middleware/upload';
import { requireAuth } from '../middleware/require-auth';
import { dailyAiLimiter, reviewLimiter, sampleLimiter } from '../middleware/rate-limits';

const router = Router();

router.get('/options', getReviewOptions);
router.post('/sample', sampleLimiter, uploadResume, analyzeSampleResume);
router.post('/', requireAuth, reviewLimiter, dailyAiLimiter, uploadResume, createReview);
router.get('/:id', requireAuth, getReview);
router.patch('/:id/fixes/:fixId', requireAuth, updateFix);

export default router;
