import mongoose, { Document, Schema, Types } from 'mongoose';

export type DayOfWeek =
  | 'MONDAY'
  | 'TUESDAY'
  | 'WEDNESDAY'
  | 'THURSDAY'
  | 'FRIDAY'
  | 'SATURDAY';

export type TimetableSessionType = 'REGULAR' | 'SUBSTITUTION' | 'FREE' | 'CANCELLED';

export interface ITimetable extends Document {
  teacherId: Types.ObjectId;
  subjectId?: Types.ObjectId | null;
  classId?: Types.ObjectId | null;
  academicYearId: Types.ObjectId;
  semesterId: Types.ObjectId;
  departmentId: Types.ObjectId;
  dayOfWeek: DayOfWeek;
  startTime: string; // HH:mm (24h)
  endTime: string; // HH:mm (24h)
  classroom?: string;
  sessionType: TimetableSessionType;
  status: 'PUBLISHED' | 'DRAFT' | 'CANCELLED';
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const timetableSchema = new Schema<ITimetable>(
  {
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', default: null },
    classId: { type: Schema.Types.ObjectId, ref: 'ClassSection', default: null },
    academicYearId: {
      type: Schema.Types.ObjectId,
      ref: 'AcademicYear',
      required: true,
      index: true,
    },
    semesterId: { type: Schema.Types.ObjectId, ref: 'Semester', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    dayOfWeek: {
      type: String,
      enum: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'],
      required: true,
      index: true,
    },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    classroom: { type: String, trim: true },
    sessionType: {
      type: String,
      enum: ['REGULAR', 'SUBSTITUTION', 'FREE', 'CANCELLED'],
      default: 'REGULAR',
    },
    status: {
      type: String,
      enum: ['PUBLISHED', 'DRAFT', 'CANCELLED'],
      default: 'PUBLISHED',
      index: true,
    },
    notes: { type: String, trim: true },
  },
  { collection: 'timetables', timestamps: true }
);

timetableSchema.index({ teacherId: 1, semesterId: 1, dayOfWeek: 1, startTime: 1 });

export const Timetable = mongoose.model<ITimetable>('Timetable', timetableSchema);
