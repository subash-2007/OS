import crypto from 'crypto';
import fs from 'fs';
import mammoth from 'mammoth';
import path from 'path';
import { Types } from 'mongoose';
import * as XLSX from 'xlsx';
import { runDocumentAgent } from '../agents/documentAgent';
import { isGeminiConfigured } from '../config/gemini';
import { isRedisConfigured } from '../config/redis';
import { AcademicDocument } from '../models/AcademicDocument';
import { orchestrateExtractionToApproval } from '../orchestrator/orchestratorService';
import { enqueueJob } from '../queues/queueManager';
import { runCentralAIWorkflow } from './aiWorkflowService';

// pdf-parse v1 exports a default/callable function
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = require('pdf-parse') as (buffer: Buffer) => Promise<{ text: string }>;

export async function extractTextFromFile(filePath: string, ext: string): Promise<string> {
  const buffer = await fs.promises.readFile(filePath);
  const lowerExt = ext.toLowerCase();

  if (lowerExt === '.pdf') {
    try {
      const parsed = await pdfParse(buffer);
      const text = parsed.text?.trim() || '';
      return text || '[Scanned or image-only PDF detected — OCR queue required for full text]';
    } catch {
      return '[Unable to parse PDF text — file may be encrypted or scanned]';
    }
  }

  if (lowerExt === '.docx' || lowerExt === '.doc') {
    try {
      const result = await mammoth.extractRawText({ buffer });
      return result.value?.trim() || '';
    } catch {
      return '[Unable to extract text from Word document]';
    }
  }

  if (lowerExt === '.xlsx' || lowerExt === '.xls') {
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const sheets = workbook.SheetNames.map((name) => {
      const sheet = workbook.Sheets[name];
      return `Sheet: ${name}\n${XLSX.utils.sheet_to_csv(sheet)}`;
    });
    return sheets.join('\n\n').trim();
  }

  if (['.jpg', '.jpeg', '.png'].includes(lowerExt)) {
    return `[Image document (${path.basename(filePath)}) uploaded — OCR text extraction queued]`;
  }

  if (lowerExt === '.txt') {
    return buffer.toString('utf8').trim();
  }

  return '';
}

export async function processUploadedDocument(params: {
  file: Express.Multer.File;
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
}) {
  const buffer = await fs.promises.readFile(params.file.path);
  const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');

  const duplicate = await AcademicDocument.findOne({
    uploadedBy: params.teacherId,
    fileHash,
  });

  if (duplicate) {
    // Clean up redundant uploaded file on disk
    await fs.promises.unlink(params.file.path).catch(() => undefined);
    return { document: duplicate, duplicateDetected: true };
  }

  const ext = path.extname(params.file.originalname);
  const doc = await AcademicDocument.create({
    name: path.basename(params.file.originalname, ext),
    originalName: params.file.originalname,
    uploadedBy: params.teacherId,
    departmentId: params.departmentId,
    filePath: params.file.path,
    fileType: ext.replace('.', '').toUpperCase() || 'FILE',
    fileSize: params.file.size,
    fileHash,
    processingStatus: 'PROCESSING',
  });

  try {
    if (isRedisConfigured()) {
      await enqueueJob({
        queueName: 'document-intelligence',
        jobName: 'process-document',
        data: {
          documentId: doc._id.toString(),
          teacherId: params.teacherId.toString(),
          departmentId: params.departmentId.toString(),
        },
        idempotencyKey: `doc:${doc._id.toString()}`,
      });
      return { document: doc, duplicateDetected: false };
    }

    if (isGeminiConfigured()) {
      const { extractedText, result } = await runDocumentAgent({
        filePath: params.file.path,
        originalName: params.file.originalname,
      });
      doc.extractedText = extractedText.slice(0, 20000);
      doc.aiSummary = result.summary;
      doc.extractedInformation = result as unknown as Record<string, unknown>;
      doc.processingStatus = 'PROCESSED';
      await doc.save();

      if (result.documentCategory !== 'Unrelated') {
        await orchestrateExtractionToApproval({
          triggerType: 'DOCUMENT',
          sourceType: 'DOCUMENT',
          sourceId: doc._id,
          teacherId: params.teacherId,
          departmentId: params.departmentId,
          documentCategory: result.documentCategory,
          title: result.title || doc.name,
          summary: result.summary,
          responsiblePerson: result.responsiblePerson ?? null,
          venue: result.venue ?? null,
          targetAudience: result.targetAudience ?? null,
          importantInstructions: result.importantInstructions ?? null,
          tasks: result.tasks,
          confidence: result.confidence,
          rawModelOutput: result as unknown as Record<string, unknown>,
        });
      }
      return { document: doc, duplicateDetected: false };
    }

    const extractedText = await extractTextFromFile(params.file.path, ext);
    doc.extractedText = extractedText.slice(0, 20000);

    const aiResult = await runCentralAIWorkflow({
      sourceType: 'DOCUMENT',
      sourceId: doc._id,
      teacherId: params.teacherId,
      departmentId: params.departmentId,
      subjectOrTitle: doc.name,
      bodyText: extractedText || doc.name,
      attachments: [doc.originalName],
    });

    if (!aiResult.configured || !aiResult.extracted) {
      doc.processingStatus = 'FAILED';
      doc.errorMessage = aiResult.errorMessage || 'AI integration is not configured.';
      await doc.save();
      return { document: doc, duplicateDetected: false };
    }

    doc.aiSummary = aiResult.extracted.summary;
    doc.extractedInformation = aiResult.extracted;
    if (aiResult.linkedTaskId) doc.relatedTaskIds.push(aiResult.linkedTaskId);
    if (aiResult.linkedCalendarEntryId) {
      doc.relatedCalendarEntryIds.push(aiResult.linkedCalendarEntryId);
    }
    doc.processingStatus = 'PROCESSED';
    await doc.save();
  } catch (err) {
    doc.processingStatus = 'FAILED';
    doc.errorMessage = err instanceof Error ? err.message : 'Document processing failed';
    await doc.save();
  }

  return { document: doc, duplicateDetected: false };
}
