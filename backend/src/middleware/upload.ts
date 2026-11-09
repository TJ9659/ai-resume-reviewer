import { NextFunction, Request, Response } from "express";
import multer from "multer";

const ALLOWED_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 5,
    fieldSize: 10_000,
    parts: 6,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_TYPES.includes(file.mimetype)) cb(null, true);
    else cb(new Error("Please upload a PDF or DOCX file."));
  },
});

export const uploadResume = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  upload.single("resume")(req, res, (error) => {
    if (
      error instanceof multer.MulterError &&
      error.code === "LIMIT_FILE_SIZE"
    ) {
      return res
        .status(400)
        .json({ success: false, message: "File must be 5 MB or smaller." });
    }
    if (error) {
      return res.status(400).json({ success: false, message: error.message });
    }
    next();
  });
};
