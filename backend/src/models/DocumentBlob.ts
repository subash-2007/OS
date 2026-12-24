import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IDocumentBlob extends Document {
  documentId: Types.ObjectId;
  mimeType: string;
  data: Buffer;
  createdAt: Date;
}

const documentBlobSchema = new Schema<IDocumentBlob>(
  {
    documentId: {
      type: Schema.Types.ObjectId,
      ref: 'AcademicDocument',
      required: true,
      unique: true,
    },
    mimeType: { type: String, required: true },
    data: { type: Buffer, required: true },
  },
  { collection: 'document_blobs', timestamps: { createdAt: true, updatedAt: false } }
);

export const DocumentBlob =
  mongoose.models.DocumentBlob ||
  mongoose.model<IDocumentBlob>('DocumentBlob', documentBlobSchema);
