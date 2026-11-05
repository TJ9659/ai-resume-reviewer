import { Router } from 'express';
import { deleteResume, getResume, listResumes } from '../controllers/resume.controller';
import { requireAuth } from '../middleware/require-auth';

const router = Router();

router.use(requireAuth);

router.get('/', listResumes);
router.get('/:id', getResume);
router.delete('/:id', deleteResume);

export default router;
