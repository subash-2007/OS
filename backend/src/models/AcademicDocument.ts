import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IAcademicDocument extends Document {
  name: string;
  originalName: string;
  uploadedBy: Types.ObjectId;
  departmentId: Types.ObjectId;
  filePath: string;
  fileType: string;
  fileSize: number;
  fileHash: string;
  extractedText?: string;
  aiSummary?: string;
  processingStatus: 'PENDING' | 'PROCESSING' | 'PROCESSED' | 'FAILED';
  errorMessage?: string;
  extractedInformation?: Record<string, unknown> | null;
  relatedTaskIds: Types.ObjectId[];
  relatedCalendarEntryIds: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const academicDocumentSchema = new Schema<IAcademicDocument>(
  {
    name: { type: String, required: true, trim: true },
    originalName: { type: String, required: true },
    uploadedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    filePath: { type: String, required: true },
    fileType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    fileHash: { type: String, required: true, index: true },
    extractedText: { type: String },
    aiSummary: { type: String },
    processingStatus: {
      type: String,
      enum: ['PENDING', 'PROCESSING', 'PROCESSED', 'FAILED'],
      default: 'PENDING',
      index: true,
    },
    errorMessage: { type: String },
    extractedInformation: { type: Schema.Types.Mixed, default: null },
    relatedTaskIds: [{ type: Schema.Types.ObjectId, ref: 'Task' }],
    relatedCalendarEntryIds: [{ type: Schema.Types.ObjectId, ref: 'CalendarEntry' }],
  },
  { collection: 'documents', timestamps: true }
);

academicDocumentSchema.index({ uploadedBy: 1, fileHash: 1 });

export const AcademicDocument = mongoose.model<IAcademicDocument>(
  'AcademicDocument',
  academicDocumentSchema
);
