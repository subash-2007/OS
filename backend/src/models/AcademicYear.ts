import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IAcademicYear extends Document {
  name: string;
  departmentId: Types.ObjectId;
  startDate: Date;
  endDate: Date;
  status: 'ACTIVE' | 'UPCOMING' | 'ARCHIVED';
  createdAt: Date;
  updatedAt: Date;
}

const academicYearSchema = new Schema<IAcademicYear>(
  {
    name: { type: String, required: true, trim: true },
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
  { collection: 'academic_years', timestamps: true }
);

academicYearSchema.index({ departmentId: 1, name: 1 }, { unique: true });

export const AcademicYear = mongoose.model<IAcademicYear>('AcademicYear', academicYearSchema);
