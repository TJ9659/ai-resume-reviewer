import { Router } from 'express';
import {
  createResume,
  deleteResume,
  getResume,
  getResumeStats,
  importResume,
  listResumes,
  updateResume,
} from '../controllers/resume.controller';
import { reviewExistingResume } from '../controllers/review.controller';
import { requireAuth } from '../middleware/require-auth';
import { dailyAiLimiter, importLimiter, reviewLimiter } from '../middleware/rate-limits';
import { uploadResume } from '../middleware/upload';

const router = Router();

router.use(requireAuth);

router.get('/', listResumes);
router.post('/', createResume);
router.get('/stats', getResumeStats);
router.get('/:id', getResume);
router.patch('/:id', updateResume);
router.delete('/:id', deleteResume);
router.post('/:id/import', importLimiter, dailyAiLimiter, uploadResume, importResume);
router.post('/:id/reviews', reviewLimiter, dailyAiLimiter, reviewExistingResume);

export default router;
