import { env } from './config/env';

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import authRoutes from './routes/auth.routes';
import reviewRoutes from './routes/review.routes';
import resumeRoutes from './routes/resume.routes';
import { errorHandler } from './middleware/error-handler';

export const app = express();

app.set('trust proxy', env.trustProxy);
app.use(helmet());
app.use(cors({ origin: env.clientUrls, credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: '200kb' }));

app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

app.get('/api/health', (_req, res) => {
  res.json({ success: true });
});

app.use('/api/auth', authRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/resumes', resumeRoutes);

app.use(errorHandler);
