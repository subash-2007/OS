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
import { processUploadedDocument } from '../services/documentService';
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
  const docs = await AcademicDocument.find({ uploadedBy: req.user!._id })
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

  const results = [];
  for (const file of files) {
    const processed = await processUploadedDocument({
      file,
      teacherId: req.user!._id,
      departmentId: req.user!.departmentId!,
    });
    results.push(processed);

    await recordAuditLog({
      userId: req.user!._id,
      action: processed.duplicateDetected ? 'DOCUMENT_DUPLICATE_DETECTED' : 'DOCUMENT_UPLOADED',
      entityType: 'AcademicDocument',
      entityId: processed.document._id,
      departmentId: req.user!.departmentId!,
      newValue: { name: processed.document.originalName, status: processed.document.processingStatus },
      req,
    });
  }

  res.status(201).json({ success: true, data: results });
});

export const downloadMyDocument = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const doc = await AcademicDocument.findOne({
      _id: req.params.id,
      uploadedBy: req.user!._id,
    });
    if (!doc || !fs.existsSync(doc.filePath)) {
      throw new AppError('Document not found', 404, 'NOT_FOUND');
    }
    res.download(doc.filePath, doc.originalName);
  }
);
