import mongoose, { Document, Schema, Types } from 'mongoose';

export type CalendarEntryType =
  | 'TEACHING_SCHEDULE'
  | 'DEPARTMENT_EVENT'
  | 'FACULTY_MEETING'
  | 'ACADEMIC_DEADLINE'
  | 'EXAMINATION'
  | 'CIRCULAR_DEADLINE'
  | 'DOCUMENT_EVENT'
  | 'EMAIL_EVENT'
  | 'OTHER';

export interface ICalendarEntry extends Document {
  title: string;
  description?: string;
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  entryType: CalendarEntryType;
  sourceType: 'ACADEMIC_EVENT' | 'TIMETABLE' | 'TASK' | 'EMAIL' | 'CIRCULAR' | 'DOCUMENT';
  sourceId: Types.ObjectId;
  startDate: Date;
  endDate: Date;
  startTime?: string;
  endTime?: string;
  location?: string;
  linkedTaskId?: Types.ObjectId | null;
  status: 'ACTIVE' | 'CANCELLED' | 'COMPLETED';
  syncStatus: 'SYNCED' | 'PENDING' | 'OUTDATED';
  externalProvider?: 'GOOGLE' | 'OUTLOOK' | null;
  externalEventId?: string | null;
  isAllDay?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const calendarEntrySchema = new Schema<ICalendarEntry>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    entryType: {
      type: String,
      enum: [
        'TEACHING_SCHEDULE',
        'DEPARTMENT_EVENT',
        'FACULTY_MEETING',
        'ACADEMIC_DEADLINE',
        'EXAMINATION',
        'CIRCULAR_DEADLINE',
        'DOCUMENT_EVENT',
        'EMAIL_EVENT',
        'OTHER',
      ],
      default: 'OTHER',
    },
    sourceType: {
      type: String,
      enum: ['ACADEMIC_EVENT', 'TIMETABLE', 'TASK', 'EMAIL', 'CIRCULAR', 'DOCUMENT'],
      required: true,
    },
    sourceId: { type: Schema.Types.ObjectId, required: true, index: true },
    startDate: { type: Date, required: true, index: true },
    endDate: { type: Date, required: true },
    startTime: { type: String },
    endTime: { type: String },
    location: { type: String },
    linkedTaskId: { type: Schema.Types.ObjectId, ref: 'Task', default: null },
    status: {
      type: String,
      enum: ['ACTIVE', 'CANCELLED', 'COMPLETED'],
      default: 'ACTIVE',
    },
    syncStatus: {
      type: String,
      enum: ['SYNCED', 'PENDING', 'OUTDATED'],
      default: 'SYNCED',
    },
    externalProvider: {
      type: String,
      enum: ['GOOGLE', 'OUTLOOK'],
      default: null,
    },
    externalEventId: { type: String, default: null, index: true },
    isAllDay: { type: Boolean, default: false },
  },
  { collection: 'calendar_entries', timestamps: true }
);

calendarEntrySchema.index(
  { teacherId: 1, sourceType: 1, sourceId: 1 },
  { unique: true }
);

export const CalendarEntry = mongoose.model<ICalendarEntry>(
  'CalendarEntry',
  calendarEntrySchema
);
