import mongoose, { Document, Schema } from 'mongoose';

export interface ISystemConfig extends Document {
  key: string;
  aiProvider: string;
  highConfidenceThreshold: number;
  mediumConfidenceThreshold: number;
  priorityWeights: {
    urgency: number;
    importance: number;
    deadlineProximity: number;
    calendarConflict: number;
  };
  priorityThresholds: {
    critical: number;
    high: number;
    medium: number;
  };
  reminderOffsetsDays: number[];
  overdueEnabled: boolean;
  updatedAt: Date;
}

const systemConfigSchema = new Schema<ISystemConfig>(
  {
    key: { type: String, unique: true, default: 'GLOBAL' },
    aiProvider: { type: String, default: 'none' },
    highConfidenceThreshold: { type: Number, min: 0.5, max: 1, default: 0.85 },
    mediumConfidenceThreshold: { type: Number, min: 0.3, max: 0.95, default: 0.65 },
    priorityWeights: {
      urgency: { type: Number, default: 0.4 },
      importance: { type: Number, default: 0.3 },
      deadlineProximity: { type: Number, default: 0.2 },
      calendarConflict: { type: Number, default: 0.1 },
    },
    priorityThresholds: {
      critical: { type: Number, default: 80 },
      high: { type: Number, default: 60 },
      medium: { type: Number, default: 40 },
    },
    reminderOffsetsDays: { type: [Number], default: [5, 3, 1, 0] },
    overdueEnabled: { type: Boolean, default: true },
  },
  { collection: 'system_configs', timestamps: true }
);

export const SystemConfig = mongoose.model<ISystemConfig>('SystemConfig', systemConfigSchema);

export async function getGlobalSystemConfig(): Promise<ISystemConfig> {
  let cfg = await SystemConfig.findOne({ key: 'GLOBAL' });
  if (!cfg) {
    cfg = await SystemConfig.create({
      key: 'GLOBAL',
      aiProvider: process.env.AI_PROVIDER || 'none',
      highConfidenceThreshold: 0.85,
      mediumConfidenceThreshold: 0.65,
    });
  }
  return cfg;
}
