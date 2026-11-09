import { ErrorRequestHandler } from "express";
import { env } from "../config/env";
import { AiBusyError } from "../services/gemini.service";
import { HttpError } from "../utils/http-error";

const BODY_ERRORS: Record<string, string> = {
  "entity.parse.failed": "Invalid request body.",
  "entity.too.large": "That request is too large.",
};

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  if (error instanceof HttpError) {
    res.status(error.status).json({ success: false, message: error.message });
    return;
  }

  if (error instanceof AiBusyError) {
    res.status(503).json({
      success: false,
      message: "The AI is busy right now. Please try again in a minute.",
    });
    return;
  }

  if (error?.expose && typeof error.status === "number") {
    const message = BODY_ERRORS[error.type] ?? "Invalid request.";
    res.status(error.status).json({ success: false, message });
    return;
  }

  console.error(`${req.method} ${req.originalUrl} failed: ${error?.name}: ${error?.message}`);
  if (!env.isProduction && error?.stack) console.error(error.stack);
  res.status(500).json({ success: false, message: "Server error processing request." });
};
