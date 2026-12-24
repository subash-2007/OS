import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { Response } from 'express';
import { AcademicDocument } from '../models/AcademicDocument';
import { Circular, CircularCategory, CircularStatus } from '../models/Circular';
import {
  getCircularDashboardData,
  ingestOrUpdateCircular,
} from '../services/circularService';
import { answerDocumentQuestion } from '../agents/documentAgent';
import { DocumentBlob } from '../models/DocumentBlob';
import { enqueueJob, hasActiveQueueWorker } from '../queues/queueManager';
import {
  executeDocumentProcessingPipeline,
  processUploadedDocument,
} from '../services/documentService';
import { AuthenticatedRequest } from '../types';
import { recordAuditLog } from '../utils/audit';
import { AppError, asyncHandler } from '../utils/errors';

const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.jpg',
  '.jpeg',
  '.png',
  '.txt',
]);

export const uploadMiddleware = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
      const safeName = `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      cb(null, safeName);
    },
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new AppError(`Unsupported file type: ${ext}`, 400, 'UNSUPPORTED_FILE_TYPE'));
      return;
    }
    cb(null, true);
  },
});

// --- Circulars ---
export const listCirculars = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const departmentId = req.user!.departmentId;
  if (!departmentId) {
    res.json({
      success: true,
      data: {
        items: [],
        counts: {
          total: 0,
          newCount: 0,
          actionRequired: 0,
          withDeadlines: 0,
          completed: 0,
          awaitingClarification: 0,
        },
      },
    });
    return;
  }

  const status = req.query.status as CircularStatus | undefined;
  const data = await getCircularDashboardData(departmentId, status);
  res.json({ success: true, data });
});

export const createOrUpdateCircular = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const {
      title,
      circularNumber,
      issuingAuthority,
      category,
      instructions,
      responsibleAudience,
      deadline,
      venue,
    } = req.body as {
      title: string;
      circularNumber?: string;
      issuingAuthority: string;
      category?: CircularCategory;
      instructions: string;
      responsibleAudience?: string;
      deadline?: string | null;
      venue?: string;
    };

    const result = await ingestOrUpdateCircular({
      title,
      circularNumber,
      issuingAuthority,
      category,
      instructions,
      departmentId: req.user!.departmentId!,
      createdBy: req.user!._id,
      responsibleAudience,
      deadline,
      venue,
    });

    await recordAuditLog({
      userId: req.user!._id,
      action: result.isUpdate ? 'CIRCULAR_UPDATED' : 'CIRCULAR_CREATED',
      entityType: 'Circular',
      entityId: result.circular._id,
      departmentId: req.user!.departmentId!,
      newValue: { title: result.circular.title, version: result.circular.version },
      req,
    });

    res.status(result.isUpdate ? 200 : 201).json({ success: true, data: result });
  }
);

export const updateCircularStatus = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const { status } = req.body as { status: CircularStatus };
    const circular = await Circular.findOneAndUpdate(
      { _id: req.params.id, departmentId: req.user!.departmentId! },
      { status },
      { new: true }
    );
    if (!circular) {
      throw new AppError('Circular not found', 404, 'NOT_FOUND');
    }
    res.json({ success: true, data: circular });
  }
);

// --- Documents ---
export const listMyDocuments = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const docs = await AcademicDocument.find({
    uploadedBy: req.user!._id,
    isDeleted: { $ne: true },
  })
    .populate('relatedTaskIds', 'title deadline priority overallStatus')
    .sort({ createdAt: -1 })
    .lean();

  res.json({ success: true, data: docs });
});

export const uploadDocuments = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const files = (req.files as Express.Multer.File[]) || [];
  if (files.length === 0) {
    throw new AppError('No files uploaded', 400, 'NO_FILES');
  }

  const results = await Promise.all(
    files.map(async (file) => {
      const processed = await processUploadedDocument({
        file,
        teacherId: req.user!._id,
        departmentId: req.user!.departmentId!,
      });

      await recordAuditLog({
        userId: req.user!._id,
        action: processed.duplicateDetected ? 'DOCUMENT_DUPLICATE_DETECTED' : 'DOCUMENT_UPLOADED',
        entityType: 'AcademicDocument',
        entityId: processed.document._id,
        departmentId: req.user!.departmentId!,
        newValue: {
          name: processed.document.originalName,
          status: processed.document.processingStatus,
        },
        req,
      });
      return processed;
    })
  );

  res.status(201).json({ success: true, data: results });
});

export const getDocumentStatus = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const doc = await AcademicDocument.findOne({
      _id: req.params.id,
      uploadedBy: req.user!._id,
      isDeleted: { $ne: true },
    })
      .select(
        '_id originalName processingStatus processingStage progressPercentage processingTimeMs pageCount isPartial errorMessage jobId'
      )
      .lean();
    if (!doc) {
      throw new AppError('Document not found', 404, 'NOT_FOUND');
    }
    res.json({ success: true, data: doc });
  }
);

export const getDocumentAnalysis = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const doc = await AcademicDocument.findOne({
      _id: req.params.id,
      uploadedBy: req.user!._id,
      isDeleted: { $ne: true },
    })
      .populate('relatedTaskIds', 'title deadline priority overallStatus')
      .lean();
    if (!doc) {
      throw new AppError('Document not found', 404, 'NOT_FOUND');
    }
    res.json({ success: true, data: doc });
  }
);

export const processOrRetryDocument = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const doc = await AcademicDocument.findOne({
      _id: req.params.id,
      uploadedBy: req.user!._id,
      isDeleted: { $ne: true },
    });
    if (!doc) {
      throw new AppError('Document not found', 404, 'NOT_FOUND');
    }

    // Prevent duplicate jobs if already actively processing within the last 60s
    if (
      doc.processingStatus === 'PROCESSING' &&
      doc.processingStage !== 'RETRYING' &&
      Date.now() - new Date(doc.updatedAt).getTime() < 60_000
    ) {
      res.json({ success: true, data: { queued: false, alreadyProcessing: true, document: doc } });
      return;
    }

    doc.processingStatus = 'PROCESSING';
    doc.processingStage = 'RETRYING';
    doc.progressPercentage = 10;
    doc.errorMessage = undefined;
    await doc.save();

    const workerOnline = await hasActiveQueueWorker('document-intelligence');
    if (workerOnline) {
      const job = await enqueueJob({
        queueName: 'document-intelligence',
        jobName: 'process-document',
        data: {
          documentId: doc._id.toString(),
          teacherId: req.user!._id.toString(),
          departmentId: req.user!.departmentId!.toString(),
        },
        idempotencyKey: `doc-retry-${doc._id.toString()}-${Date.now()}`,
      });
      doc.jobId = job.id ?? null;
      await doc.save();
      res.json({ success: true, data: { queued: true, document: doc } });
      return;
    }

    void executeDocumentProcessingPipeline(doc._id, 'inline-retry').catch(() => undefined);
    res.json({ success: true, data: { queued: true, document: doc } });
  }
);

export const askDocumentQuestionHandler = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const { question } = req.body as { question?: string };
    if (!question?.trim()) {
      throw new AppError('Question is required', 400, 'EMPTY_QUESTION');
    }

    const doc = await AcademicDocument.findOne({
      _id: req.params.id,
      uploadedBy: req.user!._id,
      isDeleted: { $ne: true },
    });
    if (!doc) {
      throw new AppError('Document not found', 404, 'NOT_FOUND');
    }

    if (!doc.extractedText && !doc.extractedInformation) {
      throw new AppError(
        'Document has not been extracted yet. Please wait for processing to finish.',
        400,
        'DOCUMENT_NOT_READY'
      );
    }

    const qa = await answerDocumentQuestion({
      documentName: doc.originalName,
      extractedText: doc.extractedText || doc.aiSummary || '',
      extractedInformation: doc.extractedInformation,
      question: question.trim(),
    });

    doc.qaHistory.push({
      question: question.trim(),
      answer: qa.answer,
      pageReferences: qa.pageReferences,
      createdAt: new Date(),
    });
    await doc.save();

    res.json({
      success: true,
      data: {
        answer: qa.answer,
        pageReferences: qa.pageReferences,
        groundedInDocument: qa.groundedInDocument,
        qaHistory: doc.qaHistory,
      },
    });
  }
);

export const deleteMyDocument = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const doc = await AcademicDocument.findOneAndUpdate(
      { _id: req.params.id, uploadedBy: req.user!._id, isDeleted: { $ne: true } },
      { isDeleted: true, deletedAt: new Date() },
      { new: true }
    );
    if (!doc) {
      throw new AppError('Document not found', 404, 'NOT_FOUND');
    }
    if (doc.filePath && fs.existsSync(doc.filePath)) {
      await fs.promises.unlink(doc.filePath).catch(() => undefined);
    }
    await DocumentBlob.deleteOne({ documentId: doc._id });
    await recordAuditLog({
      userId: req.user!._id,
      action: 'DOCUMENT_DELETED',
      entityType: 'AcademicDocument',
      entityId: doc._id,
      departmentId: req.user!.departmentId!,
      req,
    });
    res.json({ success: true, message: 'Document deleted' });
  }
);

export const downloadMyDocument = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const doc = await AcademicDocument.findOne({
      _id: req.params.id,
      uploadedBy: req.user!._id,
      isDeleted: { $ne: true },
    });
    if (!doc || !fs.existsSync(doc.filePath)) {
      throw new AppError('Document not found', 404, 'NOT_FOUND');
    }
    res.download(doc.filePath, doc.originalName);
  }
);
