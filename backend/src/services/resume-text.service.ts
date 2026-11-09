import JSZip from "jszip";
import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import { badRequest, HttpError } from "../utils/http-error";

const MAX_RESUME_LENGTH = 20000;
const MAX_PDF_PAGES = 5;
const MAX_DOCX_XML_BYTES = 3 * 1024 * 1024;

type FileKind = "pdf" | "docx" | "unknown";

const PDF_SIGNATURE = Buffer.from("%PDF-");
const ZIP_SIGNATURE = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

const detectKind = (buffer: Buffer): FileKind => {
  if (buffer.subarray(0, PDF_SIGNATURE.length).equals(PDF_SIGNATURE)) return "pdf";
  if (buffer.subarray(0, ZIP_SIGNATURE.length).equals(ZIP_SIGNATURE)) return "docx";
  return "unknown";
};

const readPdf = async (buffer: Buffer) => {
  const parser = new PDFParse({ data: buffer });
  try {
    const { text } = await parser.getText({ first: MAX_PDF_PAGES });
    return text;
  } finally {
    await parser.destroy();
  }
};

const readDocx = async (buffer: Buffer) => {
  const zip = await JSZip.loadAsync(buffer);
  const document = zip.file("word/document.xml") as (JSZip.JSZipObject & { _data?: { uncompressedSize?: number } }) | null;

  if (!document) throw badRequest("That file isn’t a Word document. Upload a PDF or DOCX.");

  const size = document._data?.uncompressedSize;
  if (typeof size !== "number" || size > MAX_DOCX_XML_BYTES) {
    throw badRequest("That Word document is too large to read. Save it as a PDF and try again.");
  }

  const { value } = await mammoth.extractRawText({ buffer });
  return value;
};

export const extractResumeText = async (file: Express.Multer.File): Promise<string> => {
  const kind = detectKind(file.buffer);
  if (kind === "pdf") return readPdf(file.buffer);
  if (kind === "docx") return readDocx(file.buffer);
  throw badRequest("That file isn’t a PDF or Word document. Upload a PDF or DOCX.");
};

export const readResumeFile = async (file?: Express.Multer.File) => {
  if (!file) throw badRequest("Please upload your resume.");

  let resumeText: string;
  try {
    resumeText = (await extractResumeText(file)).trim();
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw badRequest("We couldn’t read that file. Try another PDF or DOCX.");
  }

  if (!resumeText) {
    throw badRequest(
      "We couldn’t find any text in that file. If it’s a scan or an image, upload a text-based PDF or DOCX.",
    );
  }

  if (resumeText.length > MAX_RESUME_LENGTH) {
    throw badRequest("Your resume is too long to read.");
  }

  return resumeText;
};
