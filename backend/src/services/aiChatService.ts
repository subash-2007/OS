import { Schema, Type } from '@google/genai';
import { Types } from 'mongoose';
import { z } from 'zod';
import { generateStructuredJson, isGeminiConfigured } from '../config/gemini';
import { AcademicDocument } from '../models/AcademicDocument';
import { ChatSession } from '../models/ChatSession';
import { Circular } from '../models/Circular';
import { Email } from '../models/Email';
import { TaskAssignment } from '../models/TaskAssignment';
import { TeacherTimetable } from '../models/TeacherTimetable';
import { getUnifiedTeacherCalendar } from './calendarService';
import { AppError } from '../utils/errors';

export const chatReplySchema = z.object({
  answer: z.string().min(1),
  referencedTitles: z
    .preprocess((v) => (v === null || v === undefined ? [] : v), z.array(z.string()))
    .default([]),
});

const CHAT_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ['answer', 'referencedTitles'],
  properties: {
    answer: { type: Type.STRING },
    referencedTitles: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
};

export async function listTeacherChatSessions(teacherId: Types.ObjectId) {
  return ChatSession.find({ teacherId })
    .select('_id title updatedAt createdAt messages')
    .sort({ updatedAt: -1 })
    .limit(20)
    .lean();
}

export async function deleteTeacherChatSession(
  sessionId: string,
  teacherId: Types.ObjectId
) {
  const deleted = await ChatSession.findOneAndDelete({ _id: sessionId, teacherId });
  if (!deleted) {
    throw new AppError('Chat session not found', 404, 'NOT_FOUND');
  }
  return deleted;
}

/**
 * RBAC-scoped AI Chat Assistant:
 * Queries ONLY the authenticated teacher's own TaskAssignments, Emails,
 * AcademicDocuments, and Calendar items before invoking Gemini.
 */
export async function askTeacherAssistant(params: {
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  sessionId?: string;
  message: string;
}) {
  if (!isGeminiConfigured()) {
    throw new AppError(
      'GEMINI_API_KEY is not configured for AI Assistant.',
      503,
      'AI_NOT_CONFIGURED'
    );
  }

  let session = params.sessionId
    ? await ChatSession.findOne({ _id: params.sessionId, teacherId: params.teacherId })
    : null;

  if (!session) {
    session = await ChatSession.create({
      teacherId: params.teacherId,
      departmentId: params.departmentId,
      title: params.message.slice(0, 60),
      messages: [],
    });
  }

  const [assignments, emails, docs, calendar, personalTimetable, circulars] = await Promise.all([
    TaskAssignment.find({ teacherId: params.teacherId })
      .populate('taskId', 'title priority priorityScore deadline overallStatus category')
      .sort({ createdAt: -1 })
      .limit(25)
      .lean(),
    Email.find({ teacherId: params.teacherId })
      .select('subject senderEmail receivedAt category aiSummary')
      .sort({ receivedAt: -1 })
      .limit(15)
      .lean(),
    AcademicDocument.find({ uploadedBy: params.teacherId })
      .select('name fileType processingStatus aiSummary createdAt')
      .sort({ createdAt: -1 })
      .limit(15)
      .lean(),
    getUnifiedTeacherCalendar(params.teacherId, 14),
    TeacherTimetable.findOne({ teacherId: params.teacherId, approvalStatus: 'CONFIRMED' })
      .select('entries academicYear semester')
      .lean(),
    Circular.find({ departmentId: params.departmentId })
      .select('title status deadlines summary actions')
      .sort({ receivedDate: -1 })
      .limit(10)
      .lean(),
  ]);

  const contextPayload = {
    tasks: assignments.map((a) => ({
      status: a.assignmentStatus,
      progress: a.progressPercentage,
      task: a.taskId,
    })),
    emails,
    documents: docs,
    upcomingCalendar: calendar.slice(0, 20),
    personalTimetable: personalTimetable?.entries ?? [],
    circulars,
  };

  const { data } = await generateStructuredJson({
    agentName: 'AIChatAssistant',
    systemInstruction: `You are FacultyOS AI Assistant for a college faculty member.
Answer strictly using the authorized JSON context provided below. Never invent deadlines, emails, or meetings.
If the information is not present in the context, state that clearly.
Return a JSON object with exact keys:
{
  "answer": "clear helpful response text",
  "referencedTitles": ["optional list of referenced task/email/document titles"]
}`,
    userPrompt: `Faculty Question: ${params.message}

<AUTHORIZED_FACULTY_CONTEXT>
${JSON.stringify(contextPayload).slice(0, 14000)}
</AUTHORIZED_FACULTY_CONTEXT>`,
    schema: chatReplySchema,
    responseSchema: CHAT_RESPONSE_SCHEMA,
  });

  session.messages.push({
    role: 'user',
    content: params.message,
    citations: [],
    timestamp: new Date(),
  });

  session.messages.push({
    role: 'assistant',
    content: data.answer,
    citations: [],
    timestamp: new Date(),
  });

  await session.save();
  return session;
}
