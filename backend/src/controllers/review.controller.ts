import { Request, Response } from 'express';
import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import { ReviewModel } from '../models/review.model';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

export const analyzeResume = async (req: Request, res: Response): Promise<Response> => {
  try {
    const { jobTitle, targetJobDescription, originalResumeText } = req.body;

    if (!jobTitle || !targetJobDescription || !originalResumeText) {
      return res.status(400).json({ 
        success: false, 
        message: 'Missing required payload parameters.' 
      });
    }

    const model = genAI.getGenerativeModel({
      model: 'gemini-3.8-flash',
      generationConfig: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: SchemaType.OBJECT,
          properties: {
            matchScore: { type: SchemaType.NUMBER },
            missingSkills: { 
              type: SchemaType.ARRAY, 
              items: { type: SchemaType.STRING } 
            },
            strengths: { 
              type: SchemaType.ARRAY, 
              items: { type: SchemaType.STRING } 
            },
            actionableFeedback: {
              type: SchemaType.ARRAY,
              items: {
                type: SchemaType.OBJECT,
                properties: {
                  section: { type: SchemaType.STRING },
                  issue: { type: SchemaType.STRING },
                  suggestion: { type: SchemaType.STRING }
                },
                required: ['section', 'issue', 'suggestion']
              }
            }
          },
          required: ['matchScore', 'missingSkills', 'strengths', 'actionableFeedback']
        }
      }
    });

    const prompt = `
      You are an elite ATS recruiter. Analyze this resume against the target job description.

      JOB TITLE: ${jobTitle}
      TARGET JOB DESCRIPTION:
      ${targetJobDescription}

      CANDIDATE RESUME:
      ${originalResumeText}
    `;

    const result = await model.generateContent(prompt);
    const aiOutput = JSON.parse(result.response.text());

    const review = await ReviewModel.create({
      jobTitle,
      targetJobDescription,
      originalResumeText,
      ...aiOutput
    });

    return res.status(201).json({ success: true, data: review });
  } catch (error) {
    console.error('AI Error:', error);
    return res.status(500).json({ success: false, message: 'Server error processing request.' });
  }
};

export const getReviewHistory = async (req: Request, res: Response): Promise<Response> => {
  try {
    const reviews = await ReviewModel.find().sort({ createdAt: -1 }).limit(20);
    return res.status(200).json({ success: true, data: reviews });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch history.' });
  }
};