import mongoose from 'mongoose';
import { env } from './env';

export const connectDB = async (): Promise<void> => {
  const conn = await mongoose.connect(env.mongoUri);
  console.log(`MongoDB Connected: ${conn.connection.host}`);
};
