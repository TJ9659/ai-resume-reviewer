import { Router } from 'express';
import {
  deleteAccount,
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  resendVerification,
  verifyEmail,
} from '../controllers/auth.controller';
import { authLimiter } from '../middleware/rate-limits';
import { requireAuth } from '../middleware/require-auth';

const router = Router();

router.get('/me', requireAuth, getCurrentUser);
router.delete('/me', requireAuth, deleteAccount);
router.post('/logout', logoutUser);

router.post('/register', authLimiter, registerUser);
router.post('/verify-email', authLimiter, verifyEmail);
router.post('/resend-verification', authLimiter, resendVerification);
router.post('/login', authLimiter, loginUser);

export default router;
