import { defineConfig } from "vitest/config";

// just for testing btw

export default defineConfig({
  test: {
    env: {
      MONGO_URI: "mongodb://not-used-in-tests",
      GEMINI_API_KEY: "test-key",
      JWT_SECRET: "test-secret-that-is-at-least-32-characters",
      CLIENT_URL: "http://localhost:4200",
      TRUST_PROXY: "0",
    },
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.spec.ts"],
          exclude: ["src/**/*.int.spec.ts"],
        },
      },
      {
        extends: true,
        test: {
          name: "integration",
          include: ["src/**/*.int.spec.ts"],
          setupFiles: ["src/test/setup.ts"],
          fileParallelism: false,
          hookTimeout: 120_000,
        },
      },
    ],
  },
});
