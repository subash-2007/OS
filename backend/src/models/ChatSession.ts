import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IChatCitation {
  entityType: string;
  entityId: Types.ObjectId;
  title: string;
}

export interface IChatMessage {
  role: 'user' | 'assistant';
  content: string;
  citations: IChatCitation[];
  timestamp: Date;
}

export interface IChatSession extends Document {
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  title: string;
  messages: IChatMessage[];
  createdAt: Date;
  updatedAt: Date;
}

const chatCitationSchema = new Schema<IChatCitation>(
  {
    entityType: { type: String, required: true },
    entityId: { type: Schema.Types.ObjectId, required: true },
    title: { type: String, required: true },
  },
  { _id: false }
);

const chatMessageSchema = new Schema<IChatMessage>(
  {
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true },
    citations: { type: [chatCitationSchema], default: [] },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const chatSessionSchema = new Schema<IChatSession>(
  {
    teacherId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    title: { type: String, required: true, trim: true, default: 'New Academic Session' },
    messages: { type: [chatMessageSchema], default: [] },
  },
  { collection: 'chat_sessions', timestamps: true }
);

chatSessionSchema.index({ teacherId: 1, updatedAt: -1 });

export const ChatSession =
  mongoose.models.ChatSession ||
  mongoose.model<IChatSession>('ChatSession', chatSessionSchema);
