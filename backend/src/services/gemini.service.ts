import { GoogleGenerativeAI, ResponseSchema } from "@google/generative-ai";
import { env } from "../config/env";
import { FAST_GEMINI_MODELS } from "../constants/gemini";

const genAI = new GoogleGenerativeAI(env.geminiApiKey);

const RETRYABLE_STATUSES = [429, 500, 503];
const REQUEST_TIMEOUT_MS = 60_000;
const MAX_OUTPUT_TOKENS = 16_384;

export class AiBusyError extends Error {}

const isRetryable = (error: unknown) => {
  const { status, name, message } = error as { status?: number; name?: string; message?: string };
  if (status && RETRYABLE_STATUSES.includes(status)) return true;
  if (name === "AbortError" || name === "TimeoutError") return true;
  if (error instanceof SyntaxError) return true;
  return typeof message === "string" && /timed? ?out|aborted|blocked/i.test(message);
};

export const generateJson = async (
  prompt: string,
  schema: ResponseSchema,
  models: readonly string[] = FAST_GEMINI_MODELS,
): Promise<Record<string, unknown>> => {
  for (const modelName of models) {
    try {
      const model = genAI.getGenerativeModel(
        {
          model: modelName,
          generationConfig: {
            responseMimeType: "application/json",
            responseSchema: schema,
            maxOutputTokens: MAX_OUTPUT_TOKENS,
          },
        },
        { timeout: REQUEST_TIMEOUT_MS },
      );

      const result = await model.generateContent(prompt);
      return JSON.parse(result.response.text());
    } catch (error) {
      if (isRetryable(error)) {
        console.warn(`Gemini ${modelName} failed (${(error as Error).name}), trying next model`);
        continue;
      }

      throw error;
    }
  }

  throw new AiBusyError("All Gemini models are busy");
};
