import mongoose, { Document, Schema, Types } from 'mongoose';

export interface ISemester extends Document {
  name: string;
  academicYearId: Types.ObjectId;
  departmentId: Types.ObjectId;
  startDate: Date;
  endDate: Date;
  status: 'ACTIVE' | 'UPCOMING' | 'ARCHIVED';
  createdAt: Date;
  updatedAt: Date;
}

const semesterSchema = new Schema<ISemester>(
  {
    name: { type: String, required: true, trim: true },
    academicYearId: {
      type: Schema.Types.ObjectId,
      ref: 'AcademicYear',
      required: true,
      index: true,
    },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ['ACTIVE', 'UPCOMING', 'ARCHIVED'],
      default: 'ACTIVE',
      index: true,
    },
  },
  { collection: 'semesters', timestamps: true }
);

export const Semester = mongoose.model<ISemester>('Semester', semesterSchema);
