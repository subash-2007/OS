import mongoose, { Document, Schema, Types } from 'mongoose';

export type ReminderType = '5_DAY' | '3_DAY' | '1_DAY' | 'DEADLINE_DAY' | 'OVERDUE';
export type NotificationJobStatus =
  | 'SCHEDULED'
  | 'QUEUED'
  | 'SENT'
  | 'DELIVERED'
  | 'FAILED'
  | 'CANCELLED';

export interface INotificationJob extends Document {
  taskId: Types.ObjectId;
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  reminderType: ReminderType;
  scheduledAt: Date;
  status: NotificationJobStatus;
  providerMessageId?: string | null;
  retryCount: number;
  errorMessage?: string | null;
  sentAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const notificationJobSchema = new Schema<INotificationJob>(
  {
    taskId: { type: Schema.Types.ObjectId, ref: 'Task', required: true, index: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    reminderType: {
      type: String,
      enum: ['5_DAY', '3_DAY', '1_DAY', 'DEADLINE_DAY', 'OVERDUE'],
      required: true,
    },
    scheduledAt: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ['SCHEDULED', 'QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'CANCELLED'],
      default: 'SCHEDULED',
      index: true,
    },
    providerMessageId: { type: String, default: null },
    retryCount: { type: Number, default: 0 },
    errorMessage: { type: String, default: null },
    sentAt: { type: Date, default: null },
  },
  { collection: 'notification_jobs', timestamps: true }
);

notificationJobSchema.index({ taskId: 1, teacherId: 1, reminderType: 1 }, { unique: true });

export const NotificationJob = mongoose.model<INotificationJob>(
  'NotificationJob',
  notificationJobSchema
);
