import { Response } from 'express';
import { Types } from 'mongoose';
import { suggestAlternativeSlots, syncCalendarEntryToGoogle } from '../agents/calendarAgent';
import { runDocumentAgent } from '../agents/documentAgent';
import { getRecommendedNextTask } from '../agents/taskPriorityAgent';
import { isRedisConfigured } from '../config/redis';
import { AcademicDocument } from '../models/AcademicDocument';
import { AgentExecution } from '../models/AgentExecution';
import { CalendarEntry } from '../models/CalendarEntry';
import { orchestrateExtractionToApproval } from '../orchestrator/orchestratorService';
import { enqueueJob } from '../queues/queueManager';
import {
  askTeacherAssistant,
  deleteTeacherChatSession,
  listTeacherChatSessions,
} from '../services/aiChatService';
import {
  getDepartmentAnalytics,
  getSuperAdminAnalytics,
} from '../services/analyticsService';
import { getUnifiedTeacherCalendar } from '../services/calendarService';
import { AuthenticatedRequest } from '../types';
import { AppError, asyncHandler } from '../utils/errors';

export const getRecommendedTask = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const recommended = await getRecommendedNextTask(req.user!._id);
    res.json({ success: true, data: recommended });
  }
);

export const listAssistantSessions = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const sessions = await listTeacherChatSessions(req.user!._id);
    res.json({ success: true, data: sessions });
  }
);

export const chatWithAssistant = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const { message, sessionId } = req.body as { message: string; sessionId?: string };
    if (!message || !message.trim()) {
      throw new AppError('Message is required', 400, 'EMPTY_MESSAGE');
    }
    const session = await askTeacherAssistant({
      teacherId: req.user!._id,
      departmentId: req.user!.departmentId!,
      sessionId,
      message: message.trim(),
    });
    res.json({ success: true, data: session });
  }
);

export const removeAssistantSession = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    await deleteTeacherChatSession(String(req.params.id), req.user!._id);
    res.json({ success: true, message: 'Session deleted' });
  }
);

export const triggerCalendarSync = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const entries = await CalendarEntry.find({
      teacherId: req.user!._id,
      status: { $ne: 'CANCELLED' },
    }).limit(25);

    let syncedCount = 0;
    for (const entry of entries) {
      const resSync = await syncCalendarEntryToGoogle(entry._id, req.user!._id);
      if (resSync.synced) syncedCount++;
    }
    res.json({ success: true, data: { attempted: entries.length, syncedCount } });
  }
);

export const getCalendarConflicts = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const items = await getUnifiedTeacherCalendar(req.user!._id, 30);
    const conflicts = items.filter((i) => i.hasConflict);
    const suggestedSlots =
      conflicts.length > 0
        ? await suggestAlternativeSlots(req.user!._id, new Date(conflicts[0].startDate))
        : [];
    res.json({ success: true, data: { conflicts, suggestedSlots } });
  }
);

export const reprocessDocument = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const doc = await AcademicDocument.findOne({
      _id: req.params.id,
      uploadedBy: req.user!._id,
    });
    if (!doc) {
      throw new AppError('Document not found', 404, 'NOT_FOUND');
    }

    if (isRedisConfigured()) {
      doc.processingStatus = 'PROCESSING';
      await doc.save();
      await enqueueJob({
        queueName: 'document-intelligence',
        jobName: 'reprocess-document',
        data: { documentId: doc._id.toString() },
        idempotencyKey: `doc-reprocess-${doc._id.toString()}-${Date.now()}`,
      });
      res.json({ success: true, data: { queued: true, document: doc } });
      return;
    }

    const { extractedText, result } = await runDocumentAgent({
      filePath: doc.filePath,
      originalName: doc.originalName,
    });
    doc.extractedText = extractedText.slice(0, 20000);
    doc.aiSummary = result.summary;
    doc.extractedInformation = result as unknown as Record<string, unknown>;
    doc.processingStatus = 'PROCESSED';
    await doc.save();

    if (result.documentCategory !== 'Unrelated') {
      await orchestrateExtractionToApproval({
        triggerType: 'DOCUMENT',
        sourceType: 'DOCUMENT',
        sourceId: doc._id,
        teacherId: doc.uploadedBy,
        departmentId: doc.departmentId,
        documentCategory: result.documentCategory,
        title: result.title || doc.name,
        summary: result.summary,
        tasks: result.tasks,
        confidence: result.confidence,
      });
    }

    res.json({ success: true, data: { queued: false, document: doc } });
  }
);

export const superAdminAnalyticsHandler = asyncHandler<AuthenticatedRequest>(
  async (_req, res: Response) => {
    const data = await getSuperAdminAnalytics();
    res.json({ success: true, data });
  }
);

export const listAgentExecutionsHandler = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const status = req.query.status as string | undefined;
    const filter: Record<string, unknown> = {};
    if (status) filter.status = status;

    const items = await AgentExecution.find(filter)
      .populate('teacherId', 'name email')
      .populate('departmentId', 'name code')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.json({ success: true, data: items });
  }
);

export const retryAgentExecutionHandler = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const exec = await AgentExecution.findById(req.params.id);
    if (!exec) {
      throw new AppError('Agent execution not found', 404, 'NOT_FOUND');
    }
    exec.status = 'QUEUED';
    exec.errorMessage = null;
    await exec.save();

    if (isRedisConfigured()) {
      await enqueueJob({
        queueName: 'agent-orchestrator',
        jobName: 'retry-execution',
        data: {
          executionId: exec.executionId,
          sourceType: exec.triggerType,
          sourceId: exec.sourceId.toString(),
          teacherId: exec.teacherId.toString(),
          departmentId: exec.departmentId.toString(),
        },
        idempotencyKey: `retry-${exec.executionId}-${Date.now()}`,
      });
    }

    res.json({ success: true, data: exec });
  }
);

export const departmentAnalyticsHandler = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const data = await getDepartmentAnalytics(new Types.ObjectId(req.user!.departmentId!));
    res.json({ success: true, data });
  }
);
