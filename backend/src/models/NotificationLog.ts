import mongoose, { Document, Schema, Types } from 'mongoose';

export type NotificationLogChannel = 'WHATSAPP' | 'EMAIL' | 'IN_APP';
export type NotificationDeliveryStatus =
  | 'QUEUED'
  | 'SENT'
  | 'DELIVERED'
  | 'READ'
  | 'FAILED';

export interface INotificationLog extends Document {
  jobId?: Types.ObjectId | null;
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  channel: NotificationLogChannel;
  providerMessageId?: string | null;
  status: NotificationDeliveryStatus;
  errorMessage?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const notificationLogSchema = new Schema<INotificationLog>(
  {
    jobId: { type: Schema.Types.ObjectId, ref: 'NotificationJob', default: null, index: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    channel: {
      type: String,
      enum: ['WHATSAPP', 'EMAIL', 'IN_APP'],
      required: true,
      index: true,
    },
    providerMessageId: { type: String, default: null, index: true },
    status: {
      type: String,
      enum: ['QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED'],
      required: true,
      index: true,
    },
    errorMessage: { type: String, default: null },
  },
  { collection: 'notification_logs', timestamps: true }
);

notificationLogSchema.index({ teacherId: 1, createdAt: -1 });
notificationLogSchema.index({ departmentId: 1, channel: 1, status: 1 });

export const NotificationLog =
  mongoose.models.NotificationLog ||
  mongoose.model<INotificationLog>('NotificationLog', notificationLogSchema);
