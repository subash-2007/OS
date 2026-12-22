import mongoose, { Document, Schema, Types } from 'mongoose';

export type AgentExecutionStatus =
  | 'QUEUED'
  | 'PROCESSING'
  | 'AWAITING_APPROVAL'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type AgentTriggerType = 'EMAIL' | 'DOCUMENT' | 'CIRCULAR' | 'MANUAL';

export interface IAgentExecutionStep {
  agentName: string;
  status: AgentExecutionStatus;
  startedAt?: Date | null;
  completedAt?: Date | null;
  durationMs?: number | null;
  error?: string | null;
}

export interface IAgentExecution extends Document {
  executionId: string;
  triggerType: AgentTriggerType;
  sourceId: Types.ObjectId;
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  status: AgentExecutionStatus;
  steps: IAgentExecutionStep[];
  idempotencyKey: string;
  errorMessage?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const agentExecutionStepSchema = new Schema<IAgentExecutionStep>(
  {
    agentName: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['QUEUED', 'PROCESSING', 'AWAITING_APPROVAL', 'COMPLETED', 'FAILED', 'CANCELLED'],
      required: true,
    },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    durationMs: { type: Number, default: null },
    error: { type: String, default: null },
  },
  { _id: false }
);

const agentExecutionSchema = new Schema<IAgentExecution>(
  {
    executionId: { type: String, required: true, unique: true, index: true },
    triggerType: {
      type: String,
      enum: ['EMAIL', 'DOCUMENT', 'CIRCULAR', 'MANUAL'],
      required: true,
    },
    sourceId: { type: Schema.Types.ObjectId, required: true, index: true },
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    status: {
      type: String,
      enum: ['QUEUED', 'PROCESSING', 'AWAITING_APPROVAL', 'COMPLETED', 'FAILED', 'CANCELLED'],
      default: 'QUEUED',
      index: true,
    },
    steps: { type: [agentExecutionStepSchema], default: [] },
    idempotencyKey: { type: String, required: true, unique: true },
    errorMessage: { type: String, default: null },
  },
  { collection: 'agent_executions', timestamps: true }
);

agentExecutionSchema.index({ departmentId: 1, status: 1, createdAt: -1 });
agentExecutionSchema.index({ teacherId: 1, status: 1, createdAt: -1 });

export const AgentExecution =
  mongoose.models.AgentExecution ||
  mongoose.model<IAgentExecution>('AgentExecution', agentExecutionSchema);
