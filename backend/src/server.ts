import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import { connectDB } from './config/db';
import authRoutes from './routes/auth.routes';
import reviewRoutes from './routes/review.routes';
import resumeRoutes from './routes/resume.routes';
import cookieParser from 'cookie-parser';
import { errorHandler } from './middleware/error-handler';

const app = express();
const PORT = process.env.PORT || 5001;

app.use(cookieParser());
connectDB();

app.use(cors({ origin: 'http://localhost:4200', credentials: true }));
app.use(express.json());

app.use('/api/auth', authRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/resumes', resumeRoutes);

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Express API server running on http://localhost:${PORT}`);
});