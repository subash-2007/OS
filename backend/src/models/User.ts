import mongoose, { Document, Schema, Types } from 'mongoose';
import { UserRole, UserStatus } from '../types';

export interface INotificationPreferences {
  inApp: boolean;
  email: boolean;
  whatsapp: boolean;
}

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  departmentId?: Types.ObjectId | null;
  employeeId?: string;
  designation?: string;
  subjects: string[];
  phoneNumber?: string;
  whatsappNumber?: string;
  whatsappVerified: boolean;
  whatsappConsent: boolean;
  profileImage?: string | null;
  status: UserStatus;
  notificationPreferences: INotificationPreferences;
  refreshTokenHashes: string[];
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ['SUPER_ADMIN', 'DEPARTMENT_ADMIN', 'TEACHER'],
      required: true,
      index: true,
    },
    departmentId: {
      type: Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
      index: true,
    },
    employeeId: { type: String, trim: true },
    designation: { type: String, trim: true },
    subjects: { type: [String], default: [] },
    phoneNumber: { type: String, trim: true },
    whatsappNumber: { type: String, trim: true },
    whatsappVerified: { type: Boolean, default: false },
    whatsappConsent: { type: Boolean, default: false },
    profileImage: { type: String, default: null },
    status: {
      type: String,
      enum: ['ACTIVE', 'INACTIVE'],
      default: 'ACTIVE',
      index: true,
    },
    notificationPreferences: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      whatsapp: { type: Boolean, default: true },
    },
    refreshTokenHashes: { type: [String], default: [], select: false },
    lastLoginAt: { type: Date },
  },
  {
    collection: 'users',
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.passwordHash;
        delete ret.refreshTokenHashes;
        return ret;
      },
    },
  }
);

userSchema.index({ departmentId: 1, role: 1, status: 1 });
userSchema.index({ name: 'text', email: 'text', employeeId: 'text' });

export const User = mongoose.model<IUser>('User', userSchema);
