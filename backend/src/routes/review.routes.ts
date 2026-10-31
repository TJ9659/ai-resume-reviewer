import { Router } from 'express';
import { analyzeResume, getReviewHistory } from '../controllers/review.controller';

const router = Router();

router.post('/analyze', analyzeResume);

export default router;