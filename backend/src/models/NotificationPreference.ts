import mongoose, { Document, Schema, Types } from 'mongoose';

export interface INotificationPreference extends Document {
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  dailyTimetableEnabled: boolean;
  dailyTimetableTime: string; // HH:mm in Asia/Kolkata, default "07:00"
  workingDaysOnly: boolean;
  sendOnHolidays: boolean;
  emptyScheduleNotify: boolean;
  whatsappEnabled: boolean;
  emailEnabled: boolean;
  inAppEnabled: boolean;
  quietHoursStart?: string | null;
  quietHoursEnd?: string | null;
  lastDailyTimetableSentDate?: string | null; // YYYY-MM-DD in Asia/Kolkata
  createdAt: Date;
  updatedAt: Date;
}

const notificationPreferenceSchema = new Schema<INotificationPreference>(
  {
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    dailyTimetableEnabled: { type: Boolean, default: true },
    dailyTimetableTime: { type: String, default: '07:00' },
    workingDaysOnly: { type: Boolean, default: true },
    sendOnHolidays: { type: Boolean, default: false },
    emptyScheduleNotify: { type: Boolean, default: false },
    whatsappEnabled: { type: Boolean, default: true },
    emailEnabled: { type: Boolean, default: true },
    inAppEnabled: { type: Boolean, default: true },
    quietHoursStart: { type: String, default: '22:00' },
    quietHoursEnd: { type: String, default: '06:30' },
    lastDailyTimetableSentDate: { type: String, default: null },
  },
  { collection: 'notification_preferences', timestamps: true }
);

export const NotificationPreference =
  mongoose.models.NotificationPreference ||
  mongoose.model<INotificationPreference>('NotificationPreference', notificationPreferenceSchema);
