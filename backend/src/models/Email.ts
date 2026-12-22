import mongoose, { Document, Schema, Types } from 'mongoose';

export type EmailCategory =
  | 'DEPARTMENT_CIRCULAR'
  | 'ACADEMIC_ANNOUNCEMENT'
  | 'EXAMINATION_INFO'
  | 'SUBMISSION_INSTRUCTION'
  | 'FACULTY_MEETING'
  | 'TIMETABLE_UPDATE'
  | 'EVENT_ANNOUNCEMENT'
  | 'IMPORTANT_DEADLINE'
  | 'GENERAL'
  | 'UNRELATED';

export interface IEmail extends Document {
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  emailAccountId: Types.ObjectId;
  providerMessageId: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  bodySnippet: string;
  bodyText: string;
  receivedAt: Date;
  category: EmailCategory;
  aiSummary?: string;
  processingStatus: 'PENDING' | 'PROCESSED' | 'FAILED';
  attachments: Array<{
    filename: string;
    mimeType: string;
    size: number;
  }>;
  extractedInformation?: Record<string, unknown> | null;
  linkedTaskId?: Types.ObjectId | null;
  linkedCalendarEntryId?: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const emailSchema = new Schema<IEmail>(
  {
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    emailAccountId: {
      type: Schema.Types.ObjectId,
      ref: 'EmailAccount',
      required: true,
      index: true,
    },
    providerMessageId: { type: String, required: true },
    senderName: { type: String, required: true, trim: true },
    senderEmail: { type: String, required: true, lowercase: true, trim: true },
    subject: { type: String, required: true, trim: true },
    bodySnippet: { type: String, default: '' },
    bodyText: { type: String, default: '' },
    receivedAt: { type: Date, required: true, index: true },
    category: {
      type: String,
      enum: [
        'DEPARTMENT_CIRCULAR',
        'ACADEMIC_ANNOUNCEMENT',
        'EXAMINATION_INFO',
        'SUBMISSION_INSTRUCTION',
        'FACULTY_MEETING',
        'TIMETABLE_UPDATE',
        'EVENT_ANNOUNCEMENT',
        'IMPORTANT_DEADLINE',
        'GENERAL',
        'UNRELATED',
      ],
      default: 'GENERAL',
      index: true,
    },
    aiSummary: { type: String },
    processingStatus: {
      type: String,
      enum: ['PENDING', 'PROCESSED', 'FAILED'],
      default: 'PENDING',
    },
    attachments: [
      {
        filename: String,
        mimeType: String,
        size: Number,
      },
    ],
    extractedInformation: { type: Schema.Types.Mixed, default: null },
    linkedTaskId: { type: Schema.Types.ObjectId, ref: 'Task', default: null },
    linkedCalendarEntryId: { type: Schema.Types.ObjectId, ref: 'CalendarEntry', default: null },
  },
  { collection: 'emails', timestamps: true }
);

emailSchema.index({ teacherId: 1, providerMessageId: 1 }, { unique: true });

export const Email = mongoose.model<IEmail>('Email', emailSchema);
