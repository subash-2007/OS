import mongoose, { Document, Schema, Types } from 'mongoose';

export type AcademicEventCategory =
  | 'ACADEMIC_ACTIVITY'
  | 'INTERNAL_EXAMINATION'
  | 'UNIVERSITY_EXAMINATION'
  | 'EXAMINATION'
  | 'INTERNAL_ASSESSMENT'
  | 'HOLIDAY'
  | 'FACULTY_MEETING'
  | 'PARENT_MEETING'
  | 'INDUSTRIAL_VISIT'
  | 'PROJECT_REVIEW'
  | 'WORKSHOP'
  | 'SUBMISSION_DEADLINE'
  | 'SEMESTER_ACTIVITY'
  | 'DEPARTMENT_EVENT'
  | 'OTHER'
  // Legacy aliases kept for backwards compatibility
  | 'ACADEMIC_EVENT'
  | 'INTERNAL_EXAM'
  | 'UNIVERSITY_EXAM'
  | 'DEPARTMENT_MEETING'
  | 'FDP'
  | 'ANNOUNCEMENT';

export type EventVerificationStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';

export interface IAcademicEvent extends Document {
  title: string;
  originalTitle?: string;
  description?: string;
  category: AcademicEventCategory;
  startDate: Date;
  endDate: Date;
  startTime?: string | null;
  endTime?: string | null;
  isAllDay: boolean;
  isTentative: boolean;
  venue?: string;
  academicYear?: string;
  semester?: string;
  targetAudience: 'ALL_FACULTY' | 'SPECIFIC_TEACHERS';
  assignedTeacherIds: Types.ObjectId[];
  attachments: string[];
  sourceType: 'MANUAL' | 'OFFICIAL_ACADEMIC_CALENDAR';
  sourceDocument?: string;
  sourceDocumentId?: Types.ObjectId | null;
  verificationStatus: EventVerificationStatus;
  needsDateVerification: boolean;
  publishedAt?: Date | null;
  departmentId: Types.ObjectId;
  createdBy: Types.ObjectId;
  updatedBy?: Types.ObjectId | null;
  status: 'PUBLISHED' | 'DRAFT' | 'CANCELLED';
  updateHistory: Array<{
    updatedBy: Types.ObjectId;
    updatedAt: Date;
    summary: string;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const academicEventSchema = new Schema<IAcademicEvent>(
  {
    title: { type: String, required: true, trim: true },
    originalTitle: { type: String, trim: true },
    description: { type: String, trim: true },
    category: {
      type: String,
      enum: [
        'ACADEMIC_ACTIVITY',
        'INTERNAL_EXAMINATION',
        'UNIVERSITY_EXAMINATION',
        'EXAMINATION',
        'INTERNAL_ASSESSMENT',
        'HOLIDAY',
        'FACULTY_MEETING',
        'PARENT_MEETING',
        'INDUSTRIAL_VISIT',
        'PROJECT_REVIEW',
        'WORKSHOP',
        'SUBMISSION_DEADLINE',
        'SEMESTER_ACTIVITY',
        'DEPARTMENT_EVENT',
        'OTHER',
        'ACADEMIC_EVENT',
        'INTERNAL_EXAM',
        'UNIVERSITY_EXAM',
        'DEPARTMENT_MEETING',
        'FDP',
        'ANNOUNCEMENT',
      ],
      default: 'ACADEMIC_ACTIVITY',
      index: true,
    },
    startDate: { type: Date, required: true, index: true },
    endDate: { type: Date, required: true },
    startTime: { type: String, trim: true, default: null },
    endTime: { type: String, trim: true, default: null },
    isAllDay: { type: Boolean, default: true },
    isTentative: { type: Boolean, default: false },
    venue: { type: String, trim: true },
    academicYear: { type: String, trim: true, index: true },
    semester: { type: String, trim: true, index: true },
    targetAudience: {
      type: String,
      enum: ['ALL_FACULTY', 'SPECIFIC_TEACHERS'],
      default: 'ALL_FACULTY',
    },
    assignedTeacherIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    attachments: { type: [String], default: [] },
    sourceType: {
      type: String,
      enum: ['MANUAL', 'OFFICIAL_ACADEMIC_CALENDAR'],
      default: 'MANUAL',
      index: true,
    },
    sourceDocument: { type: String, trim: true },
    sourceDocumentId: {
      type: Schema.Types.ObjectId,
      ref: 'AcademicDocument',
      default: null,
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: ['PENDING_REVIEW', 'APPROVED', 'REJECTED'],
      default: 'APPROVED',
      index: true,
    },
    needsDateVerification: { type: Boolean, default: false },
    publishedAt: { type: Date, default: null },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    status: {
      type: String,
      enum: ['PUBLISHED', 'DRAFT', 'CANCELLED'],
      default: 'PUBLISHED',
      index: true,
    },
    updateHistory: [
      {
        updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
        updatedAt: { type: Date, default: Date.now },
        summary: { type: String },
      },
    ],
  },
  { collection: 'academic_events', timestamps: true }
);

academicEventSchema.index({ departmentId: 1, startDate: 1, status: 1 });

export const AcademicEvent = mongoose.model<IAcademicEvent>('AcademicEvent', academicEventSchema);
