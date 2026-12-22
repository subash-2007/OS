import mongoose, { Document, Schema, Types } from 'mongoose';

export type TaskCategory =
  | 'ACADEMIC_SUBMISSION'
  | 'EXAMINATION'
  | 'DEPARTMENT_MEETING'
  | 'FACULTY_MEETING'
  | 'DOCUMENTATION'
  | 'EVENT_COORDINATION'
  | 'ACADEMIC_REVIEW'
  | 'ADMINISTRATIVE_ACTIVITY'
  | 'OTHER';

export type TaskPriority = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type TaskOverallStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'OVERDUE'
  | 'CANCELLED'
  | 'AWAITING_CLARIFICATION'
  | 'AWAITING_APPROVAL';

export type TaskSourceType =
  | 'MANUAL'
  | 'EMAIL'
  | 'EMAIL_ATTACHMENT'
  | 'CIRCULAR'
  | 'DOCUMENT'
  | 'ACADEMIC_CALENDAR'
  | 'TIMETABLE';

export interface ITask extends Document {
  title: string;
  description?: string;
  category: TaskCategory;
  priority: TaskPriority;
  priorityScore?: number | null;
  sourceType: TaskSourceType;
  sourceId?: Types.ObjectId | null;
  approvalRequestId?: Types.ObjectId | null;
  createdBy: Types.ObjectId;
  departmentId: Types.ObjectId;
  startDate?: Date | null;
  deadline?: Date | null;
  overallStatus: TaskOverallStatus;
  aiConfidence?: number | null;
  attachments: string[];
  createdAt: Date;
  updatedAt: Date;
}

const taskSchema = new Schema<ITask>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    category: {
      type: String,
      enum: [
        'ACADEMIC_SUBMISSION',
        'EXAMINATION',
        'DEPARTMENT_MEETING',
        'FACULTY_MEETING',
        'DOCUMENTATION',
        'EVENT_COORDINATION',
        'ACADEMIC_REVIEW',
        'ADMINISTRATIVE_ACTIVITY',
        'OTHER',
      ],
      default: 'OTHER',
      index: true,
    },
    priority: {
      type: String,
      enum: ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'],
      default: 'MEDIUM',
      index: true,
    },
    priorityScore: { type: Number, min: 0, max: 100, default: null, index: true },
    sourceType: {
      type: String,
      enum: [
        'MANUAL',
        'EMAIL',
        'EMAIL_ATTACHMENT',
        'CIRCULAR',
        'DOCUMENT',
        'ACADEMIC_CALENDAR',
        'TIMETABLE',
      ],
      default: 'MANUAL',
    },
    sourceId: { type: Schema.Types.ObjectId, default: null },
    approvalRequestId: { type: Schema.Types.ObjectId, ref: 'ApprovalRequest', default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    startDate: { type: Date, default: null },
    deadline: { type: Date, default: null, index: true },
    overallStatus: {
      type: String,
      enum: [
        'PENDING',
        'IN_PROGRESS',
        'COMPLETED',
        'OVERDUE',
        'CANCELLED',
        'AWAITING_CLARIFICATION',
        'AWAITING_APPROVAL',
      ],
      default: 'PENDING',
      index: true,
    },
    aiConfidence: { type: Number, default: null },
    attachments: { type: [String], default: [] },
  },
  {
    collection: 'tasks',
    timestamps: true,
  }
);

taskSchema.index({ departmentId: 1, overallStatus: 1, deadline: 1 });

export const Task = mongoose.model<ITask>('Task', taskSchema);
