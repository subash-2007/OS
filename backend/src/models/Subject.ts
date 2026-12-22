import mongoose, { Document, Schema, Types } from 'mongoose';

export interface ISubject extends Document {
  subjectCode: string;
  subjectName: string;
  semesterId: Types.ObjectId;
  classId?: Types.ObjectId | null;
  departmentId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const subjectSchema = new Schema<ISubject>(
  {
    subjectCode: { type: String, required: true, trim: true, uppercase: true },
    subjectName: { type: String, required: true, trim: true },
    semesterId: { type: Schema.Types.ObjectId, ref: 'Semester', required: true, index: true },
    classId: { type: Schema.Types.ObjectId, ref: 'ClassSection', default: null },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
  },
  { collection: 'subjects', timestamps: true }
);

subjectSchema.index({ departmentId: 1, semesterId: 1, subjectCode: 1 }, { unique: true });

export const Subject = mongoose.model<ISubject>('Subject', subjectSchema);
