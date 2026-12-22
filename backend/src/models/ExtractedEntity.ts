import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IExtractedTaskItem {
  title: string;
  description?: string;
  taskCategory: string;
  deadline?: Date | null;
  eventDate?: Date | null;
  startTime?: string | null;
  endTime?: string | null;
  urgencyScore: number;
  importanceScore: number;
}

export interface IExtractedEntity extends Document {
  executionId: string;
  sourceType: 'EMAIL' | 'EMAIL_ATTACHMENT' | 'DOCUMENT' | 'CIRCULAR';
  sourceId: Types.ObjectId;
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  documentCategory?: string;
  title: string;
  summary: string;
  responsiblePerson?: string | null;
  venue?: string | null;
  targetAudience?: string | null;
  importantInstructions?: string | null;
  extractedTasks: IExtractedTaskItem[];
  confidence: number;
  rawModelOutput?: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

const extractedTaskItemSchema = new Schema<IExtractedTaskItem>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    taskCategory: { type: String, default: 'OTHER' },
    deadline: { type: Date, default: null },
    eventDate: { type: Date, default: null },
    startTime: { type: String, default: null },
    endTime: { type: String, default: null },
    urgencyScore: { type: Number, min: 0, max: 100, default: 50 },
    importanceScore: { type: Number, min: 0, max: 100, default: 50 },
  },
  { _id: false }
);

const extractedEntitySchema = new Schema<IExtractedEntity>(
  {
    executionId: { type: String, required: true, index: true },
    sourceType: {
      type: String,
      enum: ['EMAIL', 'EMAIL_ATTACHMENT', 'DOCUMENT', 'CIRCULAR'],
      required: true,
    },
    sourceId: { type: Schema.Types.ObjectId, required: true, index: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    documentCategory: { type: String, trim: true },
    title: { type: String, required: true, trim: true },
    summary: { type: String, required: true },
    responsiblePerson: { type: String, default: null },
    venue: { type: String, default: null },
    targetAudience: { type: String, default: null },
    importantInstructions: { type: String, default: null },
    extractedTasks: { type: [extractedTaskItemSchema], default: [] },
    confidence: { type: Number, min: 0, max: 1, required: true },
    rawModelOutput: { type: Schema.Types.Mixed, default: null },
  },
  { collection: 'extracted_entities', timestamps: true }
);

extractedEntitySchema.index({ teacherId: 1, sourceType: 1, sourceId: 1 });

export const ExtractedEntity =
  mongoose.models.ExtractedEntity ||
  mongoose.model<IExtractedEntity>('ExtractedEntity', extractedEntitySchema);
