import crypto from 'crypto';
import { Types } from 'mongoose';
import { AgentAuditLog } from '../models/AgentAuditLog';
import { AgentExecution, AgentTriggerType } from '../models/AgentExecution';
import { ApprovalRequest } from '../models/ApprovalRequest';
import { ExtractedEntity } from '../models/ExtractedEntity';
import { Notification } from '../models/Notification';
import {
  computeCalendarConflictScore,
  computeWeightedPriority,
} from '../agents/taskPriorityAgent';

export interface OrchestratorInput {
  triggerType: AgentTriggerType;
  sourceType: 'EMAIL' | 'EMAIL_ATTACHMENT' | 'DOCUMENT' | 'CIRCULAR';
  sourceId: Types.ObjectId;
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  documentCategory?: string;
  title: string;
  summary: string;
  responsiblePerson?: string | null;
  venue?: string | null;
  targetAudience?: string | null;
  importantInstructions?: string | null;
  tasks: Array<{
    title: string;
    description?: string;
    taskCategory: string;
    deadline?: string | null;
    eventDate?: string | null;
    startTime?: string | null;
    endTime?: string | null;
    urgencyScore: number;
    importanceScore: number;
  }>;
  confidence: number;
  rawModelOutput?: Record<string, unknown> | null;
}

function buildProposedReminders(deadline?: Date | null) {
  if (!deadline) return [];
  const now = Date.now();
  const offsets: Array<{
    reminderType: '5_DAY' | '3_DAY' | '1_DAY' | 'DEADLINE_DAY';
    days: number;
  }> = [
    { reminderType: '5_DAY', days: 5 },
    { reminderType: '3_DAY', days: 3 },
    { reminderType: '1_DAY', days: 1 },
    { reminderType: 'DEADLINE_DAY', days: 0 },
  ];

  return offsets
    .map((o) => ({
      reminderType: o.reminderType,
      scheduledAt: new Date(deadline.getTime() - o.days * 24 * 60 * 60 * 1000),
    }))
    .filter((r) => r.scheduledAt.getTime() > now);
}

/**
 * Central AI Orchestrator:
 * Coordinates AgentExecution state tracking, ExtractedEntity persistence,
 * Agent 03 priority scoring, and Human-in-the-Loop ApprovalRequest creation.
 */
export async function orchestrateExtractionToApproval(input: OrchestratorInput) {
  const idempotencyKey = `${input.sourceType}:${input.sourceId.toString()}:${input.teacherId.toString()}`;
  const existingExec = await AgentExecution.findOne({ idempotencyKey });
  if (existingExec) {
    const existingApprovals = await ApprovalRequest.find({
      executionId: existingExec.executionId,
    });
    return {
      execution: existingExec,
      approvals: existingApprovals,
      duplicateSkipped: true,
    };
  }

  const executionId = `exec-${crypto.randomUUID()}`;
  const startedAt = new Date();

  const execution = await AgentExecution.create({
    executionId,
    triggerType: input.triggerType,
    sourceId: input.sourceId,
    teacherId: input.teacherId,
    departmentId: input.departmentId,
    status: 'PROCESSING',
    idempotencyKey,
    steps: [
      {
        agentName: input.sourceType === 'EMAIL' ? 'EmailIntelligenceAgent' : 'DocumentIntelligenceAgent',
        status: 'COMPLETED',
        startedAt,
        completedAt: new Date(),
        durationMs: 0,
      },
    ],
  });

  try {
    const entity = await ExtractedEntity.create({
      executionId,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      teacherId: input.teacherId,
      departmentId: input.departmentId,
      documentCategory: input.documentCategory,
      title: input.title,
      summary: input.summary,
      responsiblePerson: input.responsiblePerson ?? null,
      venue: input.venue ?? null,
      targetAudience: input.targetAudience ?? null,
      importantInstructions: input.importantInstructions ?? null,
      extractedTasks: input.tasks.map((t) => ({
        title: t.title,
        description: t.description,
        taskCategory: t.taskCategory,
        deadline: t.deadline ? new Date(t.deadline) : null,
        eventDate: t.eventDate ? new Date(t.eventDate) : null,
        startTime: t.startTime ?? null,
        endTime: t.endTime ?? null,
        urgencyScore: t.urgencyScore,
        importanceScore: t.importanceScore,
      })),
      confidence: input.confidence,
      rawModelOutput: input.rawModelOutput ?? null,
    });

    const pStarted = new Date();
    const approvals = [];

    const tasksToPropose =
      input.tasks.length > 0
        ? input.tasks
        : [
            {
              title: input.title,
              description: input.summary,
              taskCategory: 'OTHER',
              deadline: null,
              eventDate: null,
              startTime: null,
              endTime: null,
              urgencyScore: 40,
              importanceScore: 40,
            },
          ];

    for (const item of tasksToPropose) {
      const deadlineDate = item.deadline ? new Date(item.deadline) : null;
      const eventDate = item.eventDate ? new Date(item.eventDate) : deadlineDate;
      const validDeadline =
        deadlineDate && !Number.isNaN(deadlineDate.getTime()) ? deadlineDate : null;
      const validEventDate =
        eventDate && !Number.isNaN(eventDate.getTime()) ? eventDate : null;

      const conflictScore = await computeCalendarConflictScore(input.teacherId, validEventDate);
      const priorityResult = await computeWeightedPriority({
        urgencyScore: item.urgencyScore,
        importanceScore: item.importanceScore,
        deadline: validDeadline,
        calendarConflictScore: conflictScore,
      });

      const isAllDay = Boolean(validEventDate && !item.startTime);

      const approval = await ApprovalRequest.create({
        executionId,
        extractedEntityId: entity._id,
        teacherId: input.teacherId,
        departmentId: input.departmentId,
        sourceType: input.sourceType,
        sourceId: input.sourceId,
        status: 'PENDING',
        proposedTask: {
          title: item.title,
          description: item.description || input.summary,
          category: item.taskCategory || 'OTHER',
          deadline: validDeadline,
          priority: priorityResult.priority,
          priorityScore: priorityResult.priorityScore,
        },
        proposedCalendarEvent: validEventDate
          ? {
              title: item.title,
              startDate: validEventDate,
              endDate: validEventDate,
              startTime: item.startTime ?? null,
              endTime: item.endTime ?? null,
              venue: input.venue ?? null,
              isAllDay,
            }
          : null,
        proposedReminders: buildProposedReminders(validDeadline),
        confidence: input.confidence,
      });

      approvals.push(approval);
    }

    execution.steps.push({
      agentName: 'TaskPriorityAgent',
      status: 'COMPLETED',
      startedAt: pStarted,
      completedAt: new Date(),
      durationMs: Date.now() - pStarted.getTime(),
    });
    execution.status = 'AWAITING_APPROVAL';
    await execution.save();

    await AgentAuditLog.create({
      executionId,
      agentName: 'CentralOrchestrator',
      action: 'APPROVAL_REQUESTS_CREATED',
      teacherId: input.teacherId,
      departmentId: input.departmentId,
      details: {
        approvalCount: approvals.length,
        confidence: input.confidence,
      },
    });

    await Notification.create({
      recipientId: input.teacherId,
      title: 'AI Extraction Ready for Approval',
      message: `${approvals.length} proposed academic item(s) from "${input.title}" await your review.`,
      notificationType: 'NEW_TASK',
      channel: 'IN_APP',
      relatedEntityType: 'ApprovalRequest',
      relatedEntityId: approvals[0]?._id ?? execution._id,
      isRead: false,
    });

    return { execution, approvals, duplicateSkipped: false };
  } catch (err) {
    execution.status = 'FAILED';
    execution.errorMessage = err instanceof Error ? err.message : 'Orchestration failed';
    await execution.save();
    throw err;
  }
}
