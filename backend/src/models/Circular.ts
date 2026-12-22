import mongoose, { Document, Schema, Types } from 'mongoose';

export type CircularCategory =
  | 'DEPARTMENT'
  | 'COLLEGE'
  | 'UNIVERSITY'
  | 'ACADEMIC'
  | 'EXAMINATION'
  | 'FACULTY_MEETING'
  | 'EVENT'
  | 'ADMINISTRATIVE'
  | 'OTHER';

export type CircularStatus =
  | 'NEW'
  | 'PROCESSED'
  | 'ACTION_REQUIRED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'AWAITING_CLARIFICATION'
  | 'ARCHIVED';

export interface ICircular extends Document {
  title: string;
  circularNumber?: string;
  issuingAuthority: string;
  category: CircularCategory;
  issuedDate: Date;
  receivedDate: Date;
  effectiveDate?: Date | null;
  departmentId: Types.ObjectId;
  sourceEmailId?: Types.ObjectId | null;
  documentId?: Types.ObjectId | null;
  summary: string;
  instructions: string;
  responsibleAudience: string;
  deadlines: Date[];
  venue?: string;
  status: CircularStatus;
  version: number;
  actions: Array<{
    title: string;
    responsiblePerson?: string;
    deadline?: Date | null;
    completed: boolean;
    linkedTaskId?: Types.ObjectId | null;
  }>;
  previousVersions: Array<{
    version: number;
    title: string;
    instructions: string;
    deadlines: Date[];
    updatedAt: Date;
  }>;
  relatedTaskIds: Types.ObjectId[];
  relatedCalendarEntryIds: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const circularSchema = new Schema<ICircular>(
  {
    title: { type: String, required: true, trim: true },
    circularNumber: { type: String, trim: true, index: true },
    issuingAuthority: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        'DEPARTMENT',
        'COLLEGE',
        'UNIVERSITY',
        'ACADEMIC',
        'EXAMINATION',
        'FACULTY_MEETING',
        'EVENT',
        'ADMINISTRATIVE',
        'OTHER',
      ],
      default: 'DEPARTMENT',
      index: true,
    },
    issuedDate: { type: Date, default: Date.now },
    receivedDate: { type: Date, default: Date.now, index: true },
    effectiveDate: { type: Date, default: null },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    sourceEmailId: { type: Schema.Types.ObjectId, ref: 'Email', default: null },
    documentId: { type: Schema.Types.ObjectId, ref: 'AcademicDocument', default: null },
    summary: { type: String, default: '' },
    instructions: { type: String, required: true },
    responsibleAudience: { type: String, default: 'all_faculty' },
    deadlines: { type: [Date], default: [] },
    venue: { type: String },
    status: {
      type: String,
      enum: [
        'NEW',
        'PROCESSED',
        'ACTION_REQUIRED',
        'IN_PROGRESS',
        'COMPLETED',
        'AWAITING_CLARIFICATION',
        'ARCHIVED',
      ],
      default: 'NEW',
      index: true,
    },
    version: { type: Number, default: 1 },
    actions: [
      {
        title: { type: String, required: true },
        responsiblePerson: { type: String },
        deadline: { type: Date, default: null },
        completed: { type: Boolean, default: false },
        linkedTaskId: { type: Schema.Types.ObjectId, ref: 'Task', default: null },
      },
    ],
    previousVersions: [
      {
        version: Number,
        title: String,
        instructions: String,
        deadlines: [Date],
        updatedAt: Date,
      },
    ],
    relatedTaskIds: [{ type: Schema.Types.ObjectId, ref: 'Task' }],
    relatedCalendarEntryIds: [{ type: Schema.Types.ObjectId, ref: 'CalendarEntry' }],
  },
  { collection: 'circulars', timestamps: true }
);

circularSchema.index({ departmentId: 1, receivedDate: -1 });

export const Circular = mongoose.model<ICircular>('Circular', circularSchema);
