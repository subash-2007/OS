import mongoose, { Document, Schema, Types } from 'mongoose';

export type AssignmentStatus =
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'OVERDUE'
  | 'CANCELLED'
  | 'AWAITING_CLARIFICATION';

export interface ITaskAssignment extends Document {
  taskId: Types.ObjectId;
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  assignmentStatus: AssignmentStatus;
  progressPercentage: number;
  assignedAt: Date;
  completedAt?: Date | null;
  remarks?: string;
  completionAttachments: string[];
  createdAt: Date;
  updatedAt: Date;
}

const taskAssignmentSchema = new Schema<ITaskAssignment>(
  {
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true, index: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    assignmentStatus: {
      type: String,
      enum: [
        'PENDING',
        'IN_PROGRESS',
        'COMPLETED',
        'OVERDUE',
        'CANCELLED',
        'AWAITING_CLARIFICATION',
      ],
      default: 'PENDING',
      index: true,
    },
    progressPercentage: { type: Number, min: 0, max: 100, default: 0 },
    assignedAt: { type: Date, default: Date.now },
    completedAt: { type: Date, default: null },
    remarks: { type: String, trim: true },
    completionAttachments: { type: [String], default: [] },
  },
  {
    collection: 'task_assignments',
    timestamps: true,
  }
);

taskAssignmentSchema.index({ taskId: 1, teacherId: 1 }, { unique: true });
taskAssignmentSchema.index({ teacherId: 1, assignmentStatus: 1 });

export const TaskAssignment = mongoose.model<ITaskAssignment>(
  'TaskAssignment',
  taskAssignmentSchema
);
