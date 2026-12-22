import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IAgentAuditLog extends Document {
  executionId: string;
  agentName: string;
  action: string;
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  details?: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

const agentAuditLogSchema = new Schema<IAgentAuditLog>(
  {
    executionId: { type: String, required: true, index: true },
    agentName: { type: String, required: true, trim: true, index: true },
    action: { type: String, required: true, trim: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    details: { type: Schema.Types.Mixed, default: null },
  },
  { collection: 'agent_audit_logs', timestamps: true }
);

agentAuditLogSchema.index({ departmentId: 1, createdAt: -1 });
agentAuditLogSchema.index({ teacherId: 1, createdAt: -1 });

export const AgentAuditLog =
  mongoose.models.AgentAuditLog ||
  mongoose.model<IAgentAuditLog>('AgentAuditLog', agentAuditLogSchema);
