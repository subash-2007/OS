import mongoose, { Document, Schema, Types } from 'mongoose';

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'EDITED_AND_APPROVED' | 'REJECTED';

export interface IApprovalRequest extends Document {
  executionId: string;
  extractedEntityId: Types.ObjectId;
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  sourceType: 'EMAIL' | 'EMAIL_ATTACHMENT' | 'DOCUMENT' | 'CIRCULAR';
  sourceId: Types.ObjectId;
  status: ApprovalStatus;
  proposedTask: {
    title: string;
    description?: string;
    category: string;
    deadline?: Date | null;
    priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
    priorityScore: number;
  };
  proposedCalendarEvent?: {
    title: string;
    startDate: Date;
    endDate: Date;
    startTime?: string | null;
    endTime?: string | null;
    venue?: string | null;
    isAllDay: boolean;
  } | null;
  proposedReminders: Array<{
    reminderType: '5_DAY' | '3_DAY' | '1_DAY' | 'DEADLINE_DAY' | 'OVERDUE';
    scheduledAt: Date;
  }>;
  confidence: number;
  reviewedAt?: Date | null;
  rejectionReason?: string | null;
  responsiblePerson?: string | null;
  isDeleted: boolean;
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const approvalRequestSchema = new Schema<IApprovalRequest>(
  {
    executionId: { type: String, required: true, index: true },
    extractedEntityId: {
      type: Schema.Types.ObjectId,
      ref: 'ExtractedEntity',
      required: true,
    },
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    sourceType: {
      type: String,
      enum: ['EMAIL', 'EMAIL_ATTACHMENT', 'DOCUMENT', 'CIRCULAR'],
      required: true,
    },
    sourceId: { type: Schema.Types.ObjectId, required: true },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'EDITED_AND_APPROVED', 'REJECTED'],
      default: 'PENDING',
      index: true,
    },
    proposedTask: {
      title: { type: String, required: true, trim: true },
      description: { type: String, trim: true },
      category: { type: String, default: 'OTHER' },
      deadline: { type: Date, default: null },
      priority: {
        type: String,
        enum: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'],
        default: 'MEDIUM',
      },
      priorityScore: { type: Number, min: 0, max: 100, default: 50 },
    },
    proposedCalendarEvent: {
      type: {
        title: { type: String, required: true },
        startDate: { type: Date, required: true },
        endDate: { type: Date, required: true },
        startTime: { type: String, default: null },
        endTime: { type: String, default: null },
        venue: { type: String, default: null },
        isAllDay: { type: Boolean, default: false },
      },
      default: null,
    },
    proposedReminders: [
      {
        reminderType: {
          type: String,
          enum: ['5_DAY', '3_DAY', '1_DAY', 'DEADLINE_DAY', 'OVERDUE'],
          required: true,
        },
        scheduledAt: { type: Date, required: true },
      },
    ],
    confidence: { type: Number, min: 0, max: 1, required: true },
    reviewedAt: { type: Date, default: null },
    rejectionReason: { type: String, default: null },
    responsiblePerson: { type: String, default: null },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
  },
  { collection: 'approval_requests', timestamps: true }
);

approvalRequestSchema.index({ teacherId: 1, status: 1, createdAt: -1 });
approvalRequestSchema.index({ departmentId: 1, status: 1, createdAt: -1 });

export const ApprovalRequest =
  mongoose.models.ApprovalRequest ||
  mongoose.model<IApprovalRequest>('ApprovalRequest', approvalRequestSchema);
