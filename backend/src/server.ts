import { env } from './config/env';

import mongoose from 'mongoose';
import { app } from './app';
import { connectDB } from './config/db';

const start = async () => {
  try {
    await connectDB();
  } catch (error) {
    console.error('MongoDB connection failed:', (error as Error).message);
    process.exit(1);
  }

  const server = app.listen(env.port, () => {
    console.log(`Express API server running on port ${env.port}`);
  });

  const shutDown = () => {
    console.log('Shutting down');
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', shutDown);
  process.on('SIGINT', shutDown);
};

start();
