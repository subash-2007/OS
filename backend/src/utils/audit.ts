import { Request } from 'express';
import { Types } from 'mongoose';
import { AuditLog } from '../models/AuditLog';

interface AuditParams {
  userId?: Types.ObjectId | string | null;
  action: string;
  entityType: string;
  entityId?: Types.ObjectId | string | null;
  departmentId?: Types.ObjectId | string | null;
  previousValue?: Record<string, unknown> | null;
  newValue?: Record<string, unknown> | null;
  req?: Request;
}

export async function recordAuditLog(params: AuditParams): Promise<void> {
  try {
    await AuditLog.create({
      userId: params.userId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId ?? null,
      departmentId: params.departmentId ?? null,
      previousValue: params.previousValue ?? null,
      newValue: params.newValue ?? null,
      ipAddress: params.req?.ip,
      userAgent: params.req?.get('user-agent'),
    });
  } catch (err) {
    console.error('[AuditLog] Failed to record audit log:', err);
  }
}
