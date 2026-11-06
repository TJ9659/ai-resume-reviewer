import { ErrorRequestHandler } from "express";
import { AiBusyError } from "../services/gemini.service";
import { HttpError } from "../utils/http-error";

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

  if (error?.type === "entity.parse.failed") {
    res.status(400).json({ success: false, message: "Invalid request body." });
    return;
  }

  console.error(`${req.method} ${req.originalUrl} failed:`, error);
  res.status(500).json({ success: false, message: "Server error processing request." });
};
