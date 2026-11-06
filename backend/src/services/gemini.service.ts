import { GoogleGenerativeAI, ResponseSchema } from "@google/generative-ai";
import { FAST_GEMINI_MODELS } from "../constants/gemini";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

const RETRYABLE_STATUSES = [429, 500, 503];

export class AiBusyError extends Error {}

export const generateJson = async (
  prompt: string,
  schema: ResponseSchema,
  models: readonly string[] = FAST_GEMINI_MODELS,
): Promise<Record<string, unknown>> => {
  for (const modelName of models) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: schema,
        },
      });

      const result = await model.generateContent(prompt);
      return JSON.parse(result.response.text());
    } catch (error) {
      const status = (error as { status?: number }).status;

      if (status && RETRYABLE_STATUSES.includes(status)) {
        console.warn(`Gemini ${modelName} returned ${status}, trying next model`);
        continue;
      }

      throw error;
    }
  }

  throw new AiBusyError("All Gemini models are busy");
};
