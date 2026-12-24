import mongoose, { Document, Schema, Types } from 'mongoose';

export type DocumentProcessingStage =
  | 'UPLOADED'
  | 'VALIDATING'
  | 'EXTRACTING'
  | 'OCR_PROCESSING'
  | 'PREPARING_CONTEXT'
  | 'AI_ANALYZING'
  | 'VALIDATING_RESULT'
  | 'SAVING_ANALYSIS'
  | 'COMPLETED'
  | 'FAILED'
  | 'RETRYING';

export interface IDocumentQAEntry {
  question: string;
  answer: string;
  pageReferences: string[];
  createdAt: Date;
}

export interface IAcademicDocument extends Document {
  name: string;
  originalName: string;
  uploadedBy: Types.ObjectId;
  departmentId: Types.ObjectId;
  filePath: string;
  fileType: string;
  mimeType?: string;
  fileSize: number;
  fileHash: string;
  pageCount?: number | null;
  extractedText?: string;
  aiSummary?: string;
  processingStatus: 'PENDING' | 'PROCESSING' | 'PROCESSED' | 'FAILED';
  processingStage: DocumentProcessingStage;
  progressPercentage: number;
  jobId?: string | null;
  processingTimeMs?: number | null;
  isPartial: boolean;
  isDeleted: boolean;
  deletedAt?: Date | null;
  errorMessage?: string;
  extractedInformation?: Record<string, unknown> | null;
  qaHistory: IDocumentQAEntry[];
  relatedTaskIds: Types.ObjectId[];
  relatedCalendarEntryIds: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const documentQASchema = new Schema<IDocumentQAEntry>(
  {
    question: { type: String, required: true },
    answer: { type: String, required: true },
    pageReferences: { type: [String], default: [] },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const academicDocumentSchema = new Schema<IAcademicDocument>(
  {
    name: { type: String, required: true, trim: true },
    originalName: { type: String, required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    filePath: { type: String, required: true },
    fileType: { type: String, required: true },
    mimeType: { type: String },
    fileSize: { type: Number, required: true },
    fileHash: { type: String, required: true, index: true },
    pageCount: { type: Number, default: null },
    extractedText: { type: String },
    aiSummary: { type: String },
    processingStatus: {
      type: String,
      enum: ['PENDING', 'PROCESSING', 'PROCESSED', 'FAILED'],
      default: 'PENDING',
      index: true,
    },
    processingStage: {
      type: String,
      enum: [
        'UPLOADED',
        'VALIDATING',
        'EXTRACTING',
        'OCR_PROCESSING',
        'PREPARING_CONTEXT',
        'AI_ANALYZING',
        'VALIDATING_RESULT',
        'SAVING_ANALYSIS',
        'COMPLETED',
        'FAILED',
        'RETRYING',
      ],
      default: 'UPLOADED',
    },
    progressPercentage: { type: Number, min: 0, max: 100, default: 0 },
    jobId: { type: String, default: null },
    processingTimeMs: { type: Number, default: null },
    isPartial: { type: Boolean, default: false },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    errorMessage: { type: String },
    extractedInformation: { type: Schema.Types.Mixed, default: null },
    qaHistory: { type: [documentQASchema], default: [] },
    relatedTaskIds: [{ type: Schema.Types.ObjectId, ref: 'Task' }],
    relatedCalendarEntryIds: [{ type: Schema.Types.ObjectId, ref: 'CalendarEntry' }],
  },
  { collection: 'documents', timestamps: true }
);

academicDocumentSchema.index({ uploadedBy: 1, fileHash: 1 });
academicDocumentSchema.index({ uploadedBy: 1, isDeleted: 1, createdAt: -1 });

export const AcademicDocument =
  mongoose.models.AcademicDocument ||
  mongoose.model<IAcademicDocument>('AcademicDocument', academicDocumentSchema);
