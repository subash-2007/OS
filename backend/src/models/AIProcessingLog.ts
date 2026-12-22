import mongoose, { Document, Schema, Types } from 'mongoose';

export type AIProcessingStatus =
  | 'PROCESSED'
  | 'PROVISIONAL_REVIEW'
  | 'AWAITING_CLARIFICATION'
  | 'FAILED';

export interface IAIProcessingLog extends Document {
  sourceType: string;
  sourceId: Types.ObjectId;
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  modelProvider: string;
  processingStatus: AIProcessingStatus;
  extractedData?: Record<string, unknown> | null;
  confidenceScore: number;
  errorDetails?: string;
  processingDurationMs: number;
  createdAt: Date;
}

const aiProcessingLogSchema = new Schema<IAIProcessingLog>(
  {
    sourceType: { type: String, required: true, index: true },
    sourceId: { type: Schema.Types.ObjectId, required: true, index: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    modelProvider: { type: String, required: true },
    processingStatus: {
      type: String,
      enum: ['PROCESSED', 'PROVISIONAL_REVIEW', 'AWAITING_CLARIFICATION', 'FAILED'],
      required: true,
      index: true,
    },
    extractedData: { type: Schema.Types.Mixed, default: null },
    confidenceScore: { type: Number, required: true },
    errorDetails: { type: String },
    processingDurationMs: { type: Number, required: true },
  },
  { collection: 'ai_processing_logs', timestamps: { createdAt: true, updatedAt: false } }
);

export const AIProcessingLog = mongoose.model<IAIProcessingLog>(
  'AIProcessingLog',
  aiProcessingLogSchema
);
