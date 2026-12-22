import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IClassSection extends Document {
  className: string;
  section: string;
  academicYearId: Types.ObjectId;
  semesterId: Types.ObjectId;
  departmentId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const classSectionSchema = new Schema<IClassSection>(
  {
    className: { type: String, required: true, trim: true },
    section: { type: String, required: true, trim: true, uppercase: true },
    academicYearId: {
      type: Schema.Types.ObjectId,
      ref: 'AcademicYear',
      required: true,
      index: true,
    },
    semesterId: { type: Schema.Types.ObjectId, ref: 'Semester', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
  },
  { collection: 'classes', timestamps: true }
);

classSectionSchema.index(
  { departmentId: 1, semesterId: 1, className: 1, section: 1 },
  { unique: true }
);

export const ClassSection = mongoose.model<IClassSection>('ClassSection', classSectionSchema);
