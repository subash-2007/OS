import { Request } from 'express';
import { Types } from 'mongoose';

export type UserRole = 'SUPER_ADMIN' | 'DEPARTMENT_ADMIN' | 'TEACHER';
export type UserStatus = 'ACTIVE' | 'INACTIVE';

export interface AuthUserPayload {
  userId: string;
  role: UserRole;
  departmentId?: string | null;
  email: string;
  name: string;
}

export interface AuthenticatedRequest extends Request {
  user?: {
    _id: Types.ObjectId;
    userId: string;
    role: UserRole;
    departmentId?: Types.ObjectId | null;
    email: string;
    name: string;
    status: UserStatus;
  };
}
