import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";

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