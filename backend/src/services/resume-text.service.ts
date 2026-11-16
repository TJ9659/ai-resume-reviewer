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

const MARKDOWN_LINK = /\[((?:[^[\]]|\[[^\]]*\])*)\]\(([^()]+)\)/g;
const WEB_ADDRESS = /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i;

const bareAddress = (value: string) =>
  value.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "").toLowerCase();

const showLink = (text: string, url: string) => {
  if (url.startsWith("mailto:") || !WEB_ADDRESS.test(url)) return text;
  if (bareAddress(text) === bareAddress(url)) return url;
  return text.trim() ? `${text} ${url}` : url;
};

export const linkText = (text: string) => {
  const parts: string[] = [];
  let open: { label: string; url: string } | null = null;
  let last = 0;

  for (const match of text.matchAll(MARKDOWN_LINK)) {
    const [whole, label, url] = match;
    if (open && open.url === url && match.index === last) {
      open.label += label;
    } else {
      if (open) parts.push(showLink(open.label, open.url));
      parts.push(text.slice(last, match.index));
      open = { label, url };
    }
    last = match.index + whole.length;
  }

  if (open) parts.push(showLink(open.label, open.url));
  parts.push(text.slice(last));
  return parts.join("");
};

const HTML_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

const decodeEntities = (text: string) =>
  text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (entity, code: string) => {
    if (code[0] === "#") {
      const value = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
      return Number.isFinite(value) ? String.fromCodePoint(value) : entity;
    }
    return HTML_ENTITIES[code.toLowerCase()] ?? entity;
  });

const htmlToText = (html: string) =>
  decodeEntities(
    html
      .replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_match, url: string, label: string) =>
        `[${label.replace(/<[^>]+>/g, "")}](${url})`,
      )
      .replace(/<br\s*\/?>|<\/(p|h[1-6]|li|tr)>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  );

export interface PageLink {
  text: string;
  url: string;
}

export const addLinks = (pageText: string, links: PageLink[]) => {
  let text = pageText;
  let from = 0;
  for (const { text: shown, url } of links) {
    if (url.startsWith("mailto:") || !WEB_ADDRESS.test(url)) continue;
    if (text.toLowerCase().includes(bareAddress(url))) continue;
    const label = shown.replace(/[[\]]/g, "").trim();
    if (!label) continue;

    const start = text.indexOf(label, from);
    if (start === -1) continue;
    let end = start + label.length;
    if (text[end] === "]") end++;
    text = `${text.slice(0, end)} ${url}${text.slice(end)}`;
    from = end + url.length + 1;
  }
  return text;
};

const readPdf = async (buffer: Buffer) => {
  const parser = new PDFParse({ data: buffer });
  try {
    const { pages } = await parser.getText({ first: MAX_PDF_PAGES });
    const info = await parser.getInfo({ first: MAX_PDF_PAGES, parsePageInfo: true });
    return pages
      .map((page) => {
        const links = info.pages.find((linked) => linked.pageNumber === page.num)?.links ?? [];
        return addLinks(page.text, links);
      })
      .join("\n");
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

  const { value } = await mammoth.convertToHtml({ buffer });
  return linkText(htmlToText(value));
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
