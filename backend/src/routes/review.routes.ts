import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { analyzeResume, analyzeSampleResume } from '../controllers/review.controller';
import { uploadResume } from '../middleware/upload';

const router = Router();

const sampleLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { success: false, message: 'You’ve used your free previews for now. Sign in or try again in an hour.' },
});

router.post('/sample', sampleLimiter, uploadResume, analyzeSampleResume);
router.post('/analyze', analyzeResume);

export default router;