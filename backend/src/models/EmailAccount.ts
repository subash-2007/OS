import mongoose, { Document, Schema, Types } from 'mongoose';

export type EmailProvider = 'GMAIL' | 'OUTLOOK';
export type EmailConnectionStatus = 'CONNECTED' | 'EXPIRED' | 'DISCONNECTED';

export interface IEmailAccount extends Document {
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  provider: EmailProvider;
  emailAddress: string;
  encryptedAccessToken?: string | null;
  encryptedRefreshToken?: string | null;
  tokenExpiry?: Date | null;
  connectionStatus: EmailConnectionStatus;
  lastSyncAt?: Date | null;
  lastHistoryId?: string | null;
  scopes?: string[];
  calendarSyncEnabled?: boolean;
  providerSubscriptionId?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const emailAccountSchema = new Schema<IEmailAccount>(
  {
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    provider: { type: String, enum: ['GMAIL', 'OUTLOOK'], required: true },
    emailAddress: { type: String, required: true, lowercase: true, trim: true },
    encryptedAccessToken: { type: String, default: null, select: false },
    encryptedRefreshToken: { type: String, default: null, select: false },
    tokenExpiry: { type: Date, default: null },
    connectionStatus: {
      type: String,
      enum: ['CONNECTED', 'EXPIRED', 'DISCONNECTED'],
      default: 'CONNECTED',
    },
    lastSyncAt: { type: Date, default: null },
    lastHistoryId: { type: String, default: null },
    scopes: { type: [String], default: [] },
    calendarSyncEnabled: { type: Boolean, default: false },
    providerSubscriptionId: { type: String, default: null },
  },
  {
    collection: 'email_accounts',
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.encryptedAccessToken;
        delete ret.encryptedRefreshToken;
        return ret;
      },
    },
  }
);

emailAccountSchema.index({ teacherId: 1, provider: 1 }, { unique: true });

export const EmailAccount = mongoose.model<IEmailAccount>('EmailAccount', emailAccountSchema);
