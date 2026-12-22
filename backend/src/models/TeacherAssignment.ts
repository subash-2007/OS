import mongoose, { Document, Schema, Types } from 'mongoose';

export interface ITeacherAssignment extends Document {
  teacherId: Types.ObjectId;
  subjectId: Types.ObjectId;
  classId: Types.ObjectId;
  academicYearId: Types.ObjectId;
  semesterId: Types.ObjectId;
  departmentId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const teacherAssignmentSchema = new Schema<ITeacherAssignment>(
  {
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
    classId: { type: Schema.Types.ObjectId, ref: 'ClassSection', required: true, index: true },
    academicYearId: {
      type: Schema.Types.ObjectId,
      ref: 'AcademicYear',
      required: true,
      index: true,
    },
    semesterId: { type: Schema.Types.ObjectId, ref: 'Semester', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
  },
  { collection: 'teacher_assignments', timestamps: true }
);

teacherAssignmentSchema.index(
  { teacherId: 1, subjectId: 1, classId: 1, semesterId: 1 },
  { unique: true }
);

export const TeacherAssignment = mongoose.model<ITeacherAssignment>(
  'TeacherAssignment',
  teacherAssignmentSchema
);
