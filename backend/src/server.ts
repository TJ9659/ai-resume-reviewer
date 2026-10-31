import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import { connectDB } from './config/db';
import reviewRoutes from './routes/review.routes';

const app = express();
const PORT = process.env.PORT || 5001;

connectDB();

app.use(cors({ origin: 'http://localhost:4200' }));
app.use(express.json());

app.use('/api/reviews', reviewRoutes);

app.listen(PORT, () => {
  console.log(`Express API server running on http://localhost:${PORT}`);
});