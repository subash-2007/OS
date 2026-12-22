import mongoose, { Document, Schema, Types } from 'mongoose';

export type TimetableDayOfWeek =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY';

export type PersonalTimetableEntryType = 'LECTURE' | 'LAB' | 'FREE' | 'LUNCH' | 'OTHER';
export type PersonalTimetableApprovalStatus = 'DRAFT' | 'CONFIRMED' | 'REPLACED' | 'DELETED';

export interface ITeacherTimetableEntry {
  dayOfWeek: TimetableDayOfWeek;
  startTime: string;
  endTime: string;
  subject: string;
  subjectCode?: string | null;
  classroom?: string | null;
  timetableType: PersonalTimetableEntryType;
}

export interface ITeacherTimetable extends Document {
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  sourceDocumentId?: Types.ObjectId | null;
  originalFileName: string;
  filePath: string;
  fileType: string;
  academicYear?: string | null;
  semester?: string | null;
  effectiveFrom?: Date | null;
  effectiveUntil?: Date | null;
  entries: ITeacherTimetableEntry[];
  extractionConfidence: number;
  approvalStatus: PersonalTimetableApprovalStatus;
  version: number;
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const teacherTimetableEntrySchema = new Schema<ITeacherTimetableEntry>(
  {
    dayOfWeek: {
      type: String,
      enum: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'],
      required: true,
    },
    startTime: { type: String, required: true, trim: true },
    endTime: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true },
    subjectCode: { type: String, default: null, trim: true },
    classroom: { type: String, default: null, trim: true },
    timetableType: {
      type: String,
      enum: ['LECTURE', 'LAB', 'FREE', 'LUNCH', 'OTHER'],
      default: 'LECTURE',
    },
  },
  { _id: false }
);

const teacherTimetableSchema = new Schema<ITeacherTimetable>(
  {
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    sourceDocumentId: { type: Schema.Types.ObjectId, ref: 'AcademicDocument', default: null },
    originalFileName: { type: String, required: true },
    filePath: { type: String, required: true },
    fileType: { type: String, required: true },
    academicYear: { type: String, default: null },
    semester: { type: String, default: null },
    effectiveFrom: { type: Date, default: null },
    effectiveUntil: { type: Date, default: null },
    entries: { type: [teacherTimetableEntrySchema], default: [] },
    extractionConfidence: { type: Number, min: 0, max: 1, default: 0 },
    approvalStatus: {
      type: String,
      enum: ['DRAFT', 'CONFIRMED', 'REPLACED', 'DELETED'],
      default: 'DRAFT',
      index: true,
    },
    version: { type: Number, default: 1 },
    deletedAt: { type: Date, default: null },
  },
  { collection: 'teacher_timetables', timestamps: true }
);

teacherTimetableSchema.index({ teacherId: 1, approvalStatus: 1, createdAt: -1 });

export const TeacherTimetable =
  mongoose.models.TeacherTimetable ||
  mongoose.model<ITeacherTimetable>('TeacherTimetable', teacherTimetableSchema);
