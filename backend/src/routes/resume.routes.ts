import { Router } from 'express';
import {
  createResume,
  deleteResume,
  getResume,
  getResumeStats,
  listResumes,
  updateResume,
} from '../controllers/resume.controller';
import { reviewExistingResume } from '../controllers/review.controller';
import { requireAuth } from '../middleware/require-auth';
import { reviewLimiter } from '../middleware/rate-limits';

const router = Router();

router.use(requireAuth);

router.get('/', listResumes);
router.post('/', createResume);
router.get('/stats', getResumeStats);
router.get('/:id', getResume);
router.patch('/:id', updateResume);
router.delete('/:id', deleteResume);
router.post('/:id/reviews', reviewLimiter, reviewExistingResume);

export default router;
