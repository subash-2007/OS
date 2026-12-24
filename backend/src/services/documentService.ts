import { UnrecoverableError } from 'bullmq';
import crypto from 'crypto';
import fs from 'fs';
import mammoth from 'mammoth';
import os from 'os';
import path from 'path';
import { Types } from 'mongoose';
import * as XLSX from 'xlsx';
import { runDocumentAgent } from '../agents/documentAgent';
import { GeminiError, isGeminiConfigured } from '../config/gemini';
import {
  AcademicDocument,
  DocumentProcessingStage,
  IAcademicDocument,
} from '../models/AcademicDocument';
import { AIProcessingLog } from '../models/AIProcessingLog';
import { DocumentBlob } from '../models/DocumentBlob';
import { orchestrateExtractionToApproval } from '../orchestrator/orchestratorService';
import { enqueueJob, hasActiveQueueWorker } from '../queues/queueManager';
import { runCentralAIWorkflow } from './aiWorkflowService';
import { AppError } from '../utils/errors';

// pdf-parse v2 exports { PDFParse, PasswordException, InvalidPDFException }
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParseModule = require('pdf-parse') as {
  PDFParse: new (opts: { data: Buffer }) => {
    getText: () => Promise<{ text: string; total?: number; pages?: Array<{ num: number; text: string }> }>;
    destroy: () => Promise<void>;
  };
};

export interface DigitalExtractionResult {
  text: string;
  pageCount: number | null;
  isScanned: boolean;
  isEncrypted: boolean;
  isCorrupted: boolean;
}

/**
 * Validates file magic bytes against extension to prevent disguised/unsafe uploads.
 */
export function validateFileMagicBytes(buffer: Buffer, ext: string): boolean {
  const lower = ext.toLowerCase();
  if (buffer.length === 0) return false;

  if (lower === '.pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (lower === '.png') {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (lower === '.jpg' || lower === '.jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (lower === '.docx' || lower === '.xlsx') {
    // ZIP container (PK\x03\x04)
    return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
  }
  if (lower === '.doc' || lower === '.xls') {
    // Legacy OLE2 or ZIP
    const isOle =
      buffer.length >= 4 &&
      buffer[0] === 0xd0 &&
      buffer[1] === 0xcf &&
      buffer[2] === 0x11 &&
      buffer[3] === 0xe0;
    const isZip = buffer.length >= 2 && buffer[0] === 0x50 && buffer[1] === 0x4b;
    return isOle || isZip;
  }
  if (lower === '.txt') {
    // Reject binary null bytes in plain text
    return !buffer.subarray(0, Math.min(1024, buffer.length)).includes(0x00);
  }
  return false;
}

export async function extractDigitalDocument(
  filePath: string,
  ext: string
): Promise<DigitalExtractionResult> {
  const buffer = await fs.promises.readFile(filePath);
  const lowerExt = ext.toLowerCase();

  if (lowerExt === '.pdf') {
    const parser = new pdfParseModule.PDFParse({ data: buffer });
    try {
      const parsed = await parser.getText();
      const pageCount = parsed.total ?? parsed.pages?.length ?? null;

      let formattedText = '';
      if (Array.isArray(parsed.pages) && parsed.pages.length > 0) {
        formattedText = parsed.pages
          .map((p) => `[Page ${p.num}]\n${(p.text || '').trim()}`)
          .filter((s) => s.length > 10)
          .join('\n\n')
          .trim();
      } else {
        formattedText = (parsed.text || '').trim();
      }

      const nonSpaceLen = formattedText.replace(/\s+/g, '').length;
      return {
        text: formattedText,
        pageCount,
        isScanned: nonSpaceLen < 40,
        isEncrypted: false,
        isCorrupted: false,
      };
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (name === 'PasswordException' || msg.includes('password') || msg.includes('encrypted')) {
        return { text: '', pageCount: null, isScanned: false, isEncrypted: true, isCorrupted: false };
      }
      if (name === 'InvalidPDFException' || msg.includes('invalid pdf')) {
        return { text: '', pageCount: null, isScanned: false, isEncrypted: false, isCorrupted: true };
      }
      // Fallback: treat unreadable PDF page stream as potentially scanned
      return { text: '', pageCount: null, isScanned: true, isEncrypted: false, isCorrupted: false };
    } finally {
      await parser.destroy().catch(() => undefined);
    }
  }

  if (lowerExt === '.docx' || lowerExt === '.doc') {
    try {
      const result = await mammoth.extractRawText({ buffer });
      return {
        text: result.value?.trim() || '',
        pageCount: null,
        isScanned: false,
        isEncrypted: false,
        isCorrupted: false,
      };
    } catch {
      return { text: '', pageCount: null, isScanned: false, isEncrypted: false, isCorrupted: true };
    }
  }

  if (lowerExt === '.xlsx' || lowerExt === '.xls') {
    try {
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const sheets = workbook.SheetNames.map((name) => {
        const sheet = workbook.Sheets[name];
        return `Sheet: ${name}\n${XLSX.utils.sheet_to_csv(sheet)}`;
      });
      return {
        text: sheets.join('\n\n').trim(),
        pageCount: workbook.SheetNames.length,
        isScanned: false,
        isEncrypted: false,
        isCorrupted: false,
      };
    } catch {
      return { text: '', pageCount: null, isScanned: false, isEncrypted: false, isCorrupted: true };
    }
  }

  if (['.jpg', '.jpeg', '.png'].includes(lowerExt)) {
    return {
      text: '',
      pageCount: 1,
      isScanned: true,
      isEncrypted: false,
      isCorrupted: false,
    };
  }

  if (lowerExt === '.txt') {
    return {
      text: buffer.toString('utf8').trim(),
      pageCount: 1,
      isScanned: false,
      isEncrypted: false,
      isCorrupted: false,
    };
  }

  return { text: '', pageCount: null, isScanned: false, isEncrypted: false, isCorrupted: false };
}

/**
 * Backwards-compatible text extractor used by TimetableAgent and CalendarPdfService.
 */
export async function extractTextFromFile(filePath: string, ext: string): Promise<string> {
  const res = await extractDigitalDocument(filePath, ext);
  if (res.isEncrypted) return '[Unable to parse PDF text — file is password-protected]';
  if (res.isCorrupted) return '[Unable to parse document — file appears corrupted]';
  if (res.isScanned && !res.text) {
    return `[Scanned or image-only document (${path.basename(filePath)}) detected — OCR required]`;
  }
  return res.text;
}

export async function updateDocumentStage(
  docId: Types.ObjectId | string,
  stage: DocumentProcessingStage,
  progressPercentage: number,
  extra?: Partial<{
    processingStatus: 'PENDING' | 'PROCESSING' | 'PROCESSED' | 'FAILED';
    errorMessage: string | null;
    processingTimeMs: number | null;
  }>,
  jobId?: string | null
) {
  console.log(
    `[DocumentPipeline] docId=${String(docId)} jobId=${jobId ?? 'inline'} stage=${stage} progress=${progressPercentage}%`
  );
  await AcademicDocument.findByIdAndUpdate(docId, {
    processingStage: stage,
    progressPercentage,
    ...(extra ?? {}),
  });
}

async function resolveReadableFilePath(
  doc: IAcademicDocument
): Promise<{ pathToRead: string; cleanupTemp: boolean }> {
  if (doc.filePath && fs.existsSync(doc.filePath)) {
    return { pathToRead: doc.filePath, cleanupTemp: false };
  }

  const blob = await DocumentBlob.findOne({ documentId: doc._id });
  if (!blob) {
    throw new Error(
      'PERMANENT: Uploaded file is unavailable on disk and blob storage. Please re-upload.'
    );
  }

  const safeExt = path.extname(doc.originalName) || '.bin';
  const tempPath = path.join(os.tmpdir(), `facultyos-${doc._id.toString()}${safeExt}`);
  await fs.promises.writeFile(tempPath, blob.data);
  return { pathToRead: tempPath, cleanupTemp: true };
}

export async function executeDocumentProcessingPipeline(
  docId: string | Types.ObjectId,
  jobId?: string | null
) {
  const doc = await AcademicDocument.findById(docId);
  if (!doc || doc.isDeleted) return null;

  const startedAt = Date.now();
  let tempPathToClean: string | null = null;

  try {
    await updateDocumentStage(
      doc._id,
      'VALIDATING',
      10,
      { processingStatus: 'PROCESSING', errorMessage: null },
      jobId
    );

    const { pathToRead, cleanupTemp } = await resolveReadableFilePath(doc);
    if (cleanupTemp) tempPathToClean = pathToRead;

    if (isGeminiConfigured()) {
      const agentRes = await runDocumentAgent({
        filePath: pathToRead,
        originalName: doc.originalName,
        preExtractedText: doc.isPartial && doc.extractedText ? doc.extractedText : undefined,
        preExtractedPageCount: doc.pageCount ?? null,
        onStage: async (stage, progress) => {
          await updateDocumentStage(doc._id, stage, progress, undefined, jobId);
        },
        onExtracted: async (extractedText, pageCount) => {
          await AcademicDocument.findByIdAndUpdate(doc._id, {
            extractedText: extractedText.slice(0, 60000),
            pageCount,
            isPartial: true,
          });
        },
      });

      await updateDocumentStage(doc._id, 'SAVING_ANALYSIS', 90, undefined, jobId);

      doc.extractedText = agentRes.extractedText.slice(0, 60000);
      doc.pageCount = agentRes.pageCount;
      doc.aiSummary = agentRes.result.summary;
      doc.extractedInformation = agentRes.result as unknown as Record<string, unknown>;
      doc.processingStatus = 'PROCESSED';
      doc.processingStage = 'COMPLETED';
      doc.progressPercentage = 100;
      doc.processingTimeMs = Date.now() - startedAt;
      doc.isPartial = false;
      await doc.save();

      await AIProcessingLog.create({
        sourceType: 'DOCUMENT',
        sourceId: doc._id,
        teacherId: doc.uploadedBy,
        departmentId: doc.departmentId,
        modelProvider: agentRes.model,
        processingStatus: 'PROCESSED',
        confidenceScore: agentRes.result.confidence,
        processingDurationMs: doc.processingTimeMs,
      });

      if (agentRes.result.documentCategory !== 'Unrelated') {
        await orchestrateExtractionToApproval({
          triggerType: 'DOCUMENT',
          sourceType: 'DOCUMENT',
          sourceId: doc._id,
          teacherId: doc.uploadedBy,
          departmentId: doc.departmentId,
          documentCategory: agentRes.result.documentCategory,
          title: agentRes.result.title || doc.name,
          summary: agentRes.result.summary,
          responsiblePerson: agentRes.result.responsiblePerson ?? null,
          venue: agentRes.result.venue ?? null,
          targetAudience: agentRes.result.targetAudience ?? null,
          importantInstructions: agentRes.result.importantInstructions ?? null,
          tasks: agentRes.result.tasks,
          confidence: agentRes.result.confidence,
          rawModelOutput: agentRes.result as unknown as Record<string, unknown>,
        });
      }

      console.log(
        `[DocumentPipeline] docId=${doc._id.toString()} jobId=${jobId ?? 'inline'} stage=COMPLETED progress=100% durationMs=${doc.processingTimeMs}`
      );
      return doc;
    }

    // Fallback when Gemini key is not configured
    const ext = path.extname(doc.originalName);
    const extractedText = await extractTextFromFile(pathToRead, ext);
    doc.extractedText = extractedText.slice(0, 20000);
    const aiResult = await runCentralAIWorkflow({
      sourceType: 'DOCUMENT',
      sourceId: doc._id,
      teacherId: doc.uploadedBy,
      departmentId: doc.departmentId,
      subjectOrTitle: doc.name,
      bodyText: extractedText || doc.name,
      attachments: [doc.originalName],
    });
    if (!aiResult.configured || !aiResult.extracted) {
      doc.processingStatus = 'FAILED';
      doc.processingStage = 'FAILED';
      doc.progressPercentage = 0;
      doc.errorMessage = aiResult.errorMessage || 'AI integration is not configured.';
      await doc.save();
      return doc;
    }
    doc.aiSummary = aiResult.extracted.summary;
    doc.extractedInformation = aiResult.extracted;
    doc.processingStatus = 'PROCESSED';
    doc.processingStage = 'COMPLETED';
    doc.progressPercentage = 100;
    doc.processingTimeMs = Date.now() - startedAt;
    await doc.save();
    return doc;
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Document processing failed';
    const isPermanent =
      rawMsg.startsWith('PERMANENT:') || (err instanceof GeminiError && !err.retryable);
    const cleanMsg = rawMsg.replace(/^PERMANENT:\s*/i, '');
    const durationMs = Date.now() - startedAt;

    console.error(
      `[DocumentPipeline] docId=${doc._id.toString()} jobId=${jobId ?? 'inline'} stage=FAILED permanent=${isPermanent} durationMs=${durationMs} error=${cleanMsg}`
    );

    const latest = await AcademicDocument.findById(doc._id);
    const hasExtracted = Boolean(latest?.extractedText && latest.extractedText.length > 0);

    await AcademicDocument.findByIdAndUpdate(doc._id, {
      processingStatus: 'FAILED',
      processingStage: 'FAILED',
      progressPercentage: 0,
      errorMessage: cleanMsg,
      processingTimeMs: durationMs,
      isPartial: hasExtracted,
    });

    await AIProcessingLog.create({
      sourceType: 'DOCUMENT',
      sourceId: doc._id,
      teacherId: doc.uploadedBy,
      departmentId: doc.departmentId,
      modelProvider: 'gemini',
      processingStatus: 'FAILED',
      confidenceScore: 0,
      errorDetails: cleanMsg,
      processingDurationMs: durationMs,
    });

    if (isPermanent) {
      throw new UnrecoverableError(cleanMsg);
    }
    throw err;
  } finally {
    if (tempPathToClean) {
      await fs.promises.unlink(tempPathToClean).catch(() => undefined);
    }
  }
}

export async function processUploadedDocument(params: {
  file: Express.Multer.File;
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
}) {
  const buffer = await fs.promises.readFile(params.file.path);
  const ext = path.extname(params.file.originalname).toLowerCase();

  if (!validateFileMagicBytes(buffer, ext)) {
    await fs.promises.unlink(params.file.path).catch(() => undefined);
    throw new AppError(
      `File content does not match extension ${ext} or file is empty/unsafe.`,
      400,
      'INVALID_FILE_CONTENT'
    );
  }

  const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');

  const duplicate = await AcademicDocument.findOne({
    uploadedBy: params.teacherId,
    fileHash,
    isDeleted: { $ne: true },
  });

  if (duplicate) {
    await fs.promises.unlink(params.file.path).catch(() => undefined);
    return { document: duplicate, duplicateDetected: true, cacheHit: false };
  }

  // Check cross-cache: if identical fileHash already has a completed analysis, reuse it in <50ms
  const cached = await AcademicDocument.findOne({
    fileHash,
    processingStatus: 'PROCESSED',
    extractedInformation: { $ne: null },
    isDeleted: { $ne: true },
  }).lean<IAcademicDocument | null>();

  const doc = await AcademicDocument.create({
    name: path.basename(params.file.originalname, ext),
    originalName: params.file.originalname,
    uploadedBy: params.teacherId,
    departmentId: params.departmentId,
    filePath: params.file.path,
    fileType: ext.replace('.', '').toUpperCase() || 'FILE',
    mimeType: params.file.mimetype,
    fileSize: params.file.size,
    fileHash,
    processingStatus: cached ? 'PROCESSED' : 'PROCESSING',
    processingStage: cached ? 'COMPLETED' : 'UPLOADED',
    progressPercentage: cached ? 100 : 0,
    ...(cached
      ? {
          pageCount: cached.pageCount ?? null,
          extractedText: cached.extractedText,
          aiSummary: cached.aiSummary,
          extractedInformation: cached.extractedInformation,
          processingTimeMs: 25,
        }
      : {}),
  });

  // Persist file bytes in MongoDB DocumentBlob so separate Render worker containers can access it
  await DocumentBlob.findOneAndUpdate(
    { documentId: doc._id },
    { documentId: doc._id, mimeType: params.file.mimetype, data: buffer },
    { upsert: true }
  );

  if (cached) {
    return { document: doc, duplicateDetected: false, cacheHit: true };
  }

  const workerOnline = await hasActiveQueueWorker('document-intelligence');
  if (workerOnline) {
    const job = await enqueueJob({
      queueName: 'document-intelligence',
      jobName: 'process-document',
      data: {
        documentId: doc._id.toString(),
        teacherId: params.teacherId.toString(),
        departmentId: params.departmentId.toString(),
      },
      idempotencyKey: `doc-${doc._id.toString()}`,
    });
    doc.jobId = job.id ?? null;
    await doc.save();
    return { document: doc, duplicateDetected: false, cacheHit: false };
  }

  // Fallback when no dedicated worker is currently listening: run async in background (never stall at 10%)
  void executeDocumentProcessingPipeline(doc._id, 'inline-async').catch(() => undefined);
  return { document: doc, duplicateDetected: false, cacheHit: false };
}
