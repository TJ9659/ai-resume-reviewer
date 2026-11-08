import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import { badRequest } from "../utils/http-error";

export const extractResumeText = async(file: Express.Multer.File): Promise<string> => {
    if(file.mimetype == 'application/pdf'){
        const parser = new PDFParse({data: file.buffer});
        try{
            const {text} = await parser.getText();
            return text;
        }finally{
            parser.destroy();
        }
    }

    const {value} = await mammoth.extractRawText({buffer: file.buffer});
    return value;
}

const MAX_RESUME_LENGTH = 20000;

export const readResumeFile = async (file?: Express.Multer.File) => {
    if (!file) throw badRequest("Please upload your resume.");

    let resumeText: string;
    try {
        resumeText = (await extractResumeText(file)).trim();
    } catch {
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
