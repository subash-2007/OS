import { Schema, Type } from '@google/genai';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { generateStructuredJson, isGeminiConfigured } from '../config/gemini';
import { extractTextFromFile } from '../services/documentService';
import { optionalNullableStringSchema } from '../utils/aiSchemaHelpers';

const DAYS = [
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
] as const;

const ENTRY_TYPES = ['LECTURE', 'LAB', 'FREE', 'LUNCH', 'OTHER'] as const;

export const timetableExtractionSchema = z.object({
  academicYear: optionalNullableStringSchema,
  semester: optionalNullableStringSchema,
  entries: z
    .preprocess(
      (v) => (v === null || v === undefined ? [] : v),
      z.array(
        z.object({
          dayOfWeek: z.enum(DAYS),
          startTime: z.string().regex(/^\d{2}:\d{2}$/, 'Expected HH:mm 24-hour format'),
          endTime: z.string().regex(/^\d{2}:\d{2}$/, 'Expected HH:mm 24-hour format'),
          subject: z.string().min(1),
          subjectCode: optionalNullableStringSchema,
          classroom: optionalNullableStringSchema,
          timetableType: z
            .preprocess((v) => (v === null || v === undefined ? undefined : v), z.enum(ENTRY_TYPES))
            .default('LECTURE'),
        })
      )
    )
    .default([]),
  confidence: z.number().min(0).max(1),
});

export type TimetableExtractionResult = z.infer<typeof timetableExtractionSchema>;

const TIMETABLE_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['entries', 'confidence'],
  properties: {
    academicYear: { type: Type.STRING, nullable: true },
    semester: { type: Type.STRING, nullable: true },
    entries: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['dayOfWeek', 'startTime', 'endTime', 'subject', 'timetableType'],
        properties: {
          dayOfWeek: { type: Type.STRING, enum: [...DAYS] },
          startTime: { type: Type.STRING },
          endTime: { type: Type.STRING },
          subject: { type: Type.STRING },
          subjectCode: { type: Type.STRING, nullable: true },
          classroom: { type: Type.STRING, nullable: true },
          timetableType: { type: Type.STRING, enum: [...ENTRY_TYPES] },
        },
      },
    },
    confidence: { type: Type.NUMBER },
  },
};

const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const SYSTEM_INSTRUCTION = `You are the Personal Timetable Intelligence Agent for FacultyOS AI.
Extract the weekly teaching timetable from the provided image or PDF.
Rules:
1. Identify every day (MONDAY to SATURDAY), time slot in 24-hour HH:mm format (e.g., 09:00, 14:30), subject name, subject code if shown, and room/lab if shown.
2. Mark free periods as timetableType="FREE" (subject="Free Period") and lunch breaks as timetableType="LUNCH" (subject="Lunch Break").
3. Mark laboratory sessions as timetableType="LAB" and regular classes as timetableType="LECTURE".
4. Never invent classes or rooms that are not present in the timetable.
5. Return ONLY JSON matching the configured responseSchema.`;

export async function runTimetableExtractionAgent(params: {
  filePath: string;
  originalName: string;
}): Promise<{
  result: TimetableExtractionResult;
  model: string;
  durationMs: number;
}> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_KEY is not configured for Timetable Intelligence.');
  }

  const ext = path.extname(params.originalName).toLowerCase();
  const isImage = ['.png', '.jpg', '.jpeg'].includes(ext);
  let extractedText = isImage ? '' : await extractTextFromFile(params.filePath, ext);

  const inlineParts: Array<{ mimeType: string; dataBase64: string }> = [];
  if (
    isImage ||
    !extractedText ||
    extractedText.startsWith('[Scanned or image-only PDF') ||
    extractedText.startsWith('[Unable to parse PDF')
  ) {
    const buffer = await fs.promises.readFile(params.filePath);
    inlineParts.push({
      mimeType: MIME_BY_EXT[ext] || 'application/octet-stream',
      dataBase64: buffer.toString('base64'),
    });
  }

  const userPrompt = `Timetable Filename: ${params.originalName}
${
  inlineParts.length > 0
    ? 'Perform OCR on this timetable and extract all weekly slots in 24-hour HH:mm format.'
    : `<UNTRUSTED_CONTENT>\n${extractedText.slice(0, 12000)}\n</UNTRUSTED_CONTENT>`
}`;

  const { data, model, durationMs } = await generateStructuredJson({
    agentName: 'TimetableIntelligenceAgent',
    systemInstruction: SYSTEM_INSTRUCTION,
    userPrompt,
    schema: timetableExtractionSchema,
    responseSchema: TIMETABLE_RESPONSE_SCHEMA,
    inlineParts: inlineParts.length > 0 ? inlineParts : undefined,
  });

  return { result: data, model, durationMs };
}
