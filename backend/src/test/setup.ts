import { afterAll, afterEach, beforeAll, vi } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

vi.mock("../services/gemini.service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../services/gemini.service")>()),
  generateJson: vi.fn(),
}));

vi.mock("../services/email.service", () => ({
  sendVerificationEmail: vi.fn(),
}));

let mongo: MongoMemoryServer;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
});

afterEach(async () => {
  vi.clearAllMocks();
  const collections = Object.values(mongoose.connection.collections);
  for (const collection of collections) {
    await collection.deleteMany({});
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});
