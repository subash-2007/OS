import mongoose, { Document, Schema, Types } from 'mongoose';

export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'WHATSAPP';
export type NotificationStatus =
  | 'SCHEDULED'
  | 'QUEUED'
  | 'SENT'
  | 'DELIVERED'
  | 'FAILED'
  | 'CANCELLED';

export interface INotification extends Document {
  recipientId: Types.ObjectId;
  title: string;
  message: string;
  notificationType: string;
  channel: NotificationChannel;
  relatedEntityType?: string;
  relatedEntityId?: Types.ObjectId | null;
  isRead: boolean;
  readAt?: Date | null;
  scheduledAt?: Date | null;
  sentAt?: Date | null;
  deliveryStatus: NotificationStatus;
  errorDetails?: string;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    recipientId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    notificationType: { type: String, required: true, index: true },
    channel: {
      type: String,
      enum: ['IN_APP', 'EMAIL', 'WHATSAPP'],
      default: 'IN_APP',
    },
    relatedEntityType: { type: String },
    relatedEntityId: { type: Schema.Types.ObjectId, default: null },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
    scheduledAt: { type: Date, default: null },
    sentAt: { type: Date, default: Date.now },
    deliveryStatus: {
      type: String,
      enum: ['SCHEDULED', 'QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'CANCELLED'],
      default: 'SENT',
    },
    errorDetails: { type: String },
  },
  {
    collection: 'notifications',
    timestamps: true,
  }
);

notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);
