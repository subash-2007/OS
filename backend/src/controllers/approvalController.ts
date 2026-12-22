import { Response } from 'express';
import { AgentAuditLog } from '../models/AgentAuditLog';
import { AgentExecution } from '../models/AgentExecution';
import { ApprovalRequest } from '../models/ApprovalRequest';
import { CalendarEntry } from '../models/CalendarEntry';
import { Task, TaskCategory, TaskPriority } from '../models/Task';
import { createOrLinkTaskWithDuplicateCheck } from '../services/taskService';
import { AuthenticatedRequest } from '../types';
import { AppError, asyncHandler } from '../utils/errors';

export const listMyApprovals = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const status = req.query.status as string | undefined;
    const filter: Record<string, unknown> = {
      teacherId: req.user!._id,
      isDeleted: { $ne: true },
    };
    if (status) filter.status = status;

    const approvals = await ApprovalRequest.find(filter)
      .populate('extractedEntityId', 'title summary documentCategory venue targetAudience importantInstructions')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    res.json({ success: true, data: approvals });
  }
);

async function finalizeApprovedRequest(
  approval: InstanceType<typeof ApprovalRequest>,
  teacherId: AuthenticatedRequest['user'],
  edited?: {
    title?: string;
    description?: string;
    deadline?: string | null;
    priority?: TaskPriority;
    category?: TaskCategory;
  }
) {
  const finalTitle = edited?.title?.trim() || approval.proposedTask.title;
  const finalDescription = edited?.description ?? approval.proposedTask.description;
  const finalPriority = edited?.priority || approval.proposedTask.priority;
  const finalCategory = (edited?.category ||
    approval.proposedTask.category ||
    'OTHER') as TaskCategory;
  const finalDeadline =
    edited?.deadline !== undefined
      ? edited.deadline
        ? new Date(edited.deadline)
        : null
      : approval.proposedTask.deadline ?? null;

  const taskPriority: TaskPriority = finalPriority;

  const taskRes = await createOrLinkTaskWithDuplicateCheck({
    title: finalTitle,
    description: finalDescription,
    category: finalCategory,
    priority: taskPriority,
    sourceType: approval.sourceType,
    sourceId: approval.sourceId,
    createdBy: teacherId!._id,
    departmentId: teacherId!.departmentId!,
    deadline: finalDeadline,
    teacherIds: [teacherId!._id],
    aiConfidence: approval.confidence,
  });

  if (taskRes.task) {
    await Task.findByIdAndUpdate(taskRes.task._id, {
      priorityScore: approval.proposedTask.priorityScore,
      approvalRequestId: approval._id,
    });
  }

  if (approval.proposedCalendarEvent) {
    await CalendarEntry.findOneAndUpdate(
      {
        teacherId: teacherId!._id,
        sourceType:
          approval.sourceType === 'EMAIL_ATTACHMENT' ? 'EMAIL' : approval.sourceType,
        sourceId: approval.sourceId,
      },
      {
        title: finalTitle,
        description: finalDescription,
        teacherId: teacherId!._id,
        departmentId: teacherId!.departmentId!,
        entryType:
          approval.sourceType === 'EMAIL' ? 'EMAIL_EVENT' : 'DOCUMENT_EVENT',
        sourceType:
          approval.sourceType === 'EMAIL_ATTACHMENT' ? 'EMAIL' : approval.sourceType,
        sourceId: approval.sourceId,
        startDate: approval.proposedCalendarEvent.startDate,
        endDate: approval.proposedCalendarEvent.endDate,
        startTime: approval.proposedCalendarEvent.startTime ?? undefined,
        endTime: approval.proposedCalendarEvent.endTime ?? undefined,
        location: approval.proposedCalendarEvent.venue ?? undefined,
        linkedTaskId: taskRes.task?._id ?? null,
        isAllDay: approval.proposedCalendarEvent.isAllDay,
        status: 'ACTIVE',
      },
      { upsert: true, new: true }
    );
  }

  approval.status = edited ? 'EDITED_AND_APPROVED' : 'APPROVED';
  approval.reviewedAt = new Date();
  await approval.save();

  await AgentExecution.findOneAndUpdate(
    { executionId: approval.executionId },
    { status: 'COMPLETED' }
  );

  await AgentAuditLog.create({
    executionId: approval.executionId,
    agentName: 'HumanApprovalGate',
    action: approval.status,
    teacherId: teacherId!._id,
    departmentId: teacherId!.departmentId!,
    details: { approvalId: approval._id, taskId: taskRes.task?._id ?? null },
  });

  return { approval, task: taskRes.task };
}

export const approveRequest = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const approval = await ApprovalRequest.findOne({
      _id: req.params.id,
      teacherId: req.user!._id,
    });
    if (!approval) {
      throw new AppError('Approval request not found', 404, 'NOT_FOUND');
    }
    if (approval.status !== 'PENDING') {
      throw new AppError('Approval request has already been reviewed', 400, 'ALREADY_REVIEWED');
    }

    const result = await finalizeApprovedRequest(approval, req.user);
    res.json({ success: true, data: result });
  }
);

export const editAndApproveRequest = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const approval = await ApprovalRequest.findOne({
      _id: req.params.id,
      teacherId: req.user!._id,
    });
    if (!approval) {
      throw new AppError('Approval request not found', 404, 'NOT_FOUND');
    }
    if (approval.status !== 'PENDING') {
      throw new AppError('Approval request has already been reviewed', 400, 'ALREADY_REVIEWED');
    }

    const result = await finalizeApprovedRequest(approval, req.user, req.body);
    res.json({ success: true, data: result });
  }
);

export const rejectRequest = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const { reason } = req.body as { reason?: string };
    const approval = await ApprovalRequest.findOne({
      _id: req.params.id,
      teacherId: req.user!._id,
    });
    if (!approval) {
      throw new AppError('Approval request not found', 404, 'NOT_FOUND');
    }
    if (approval.status !== 'PENDING') {
      throw new AppError('Approval request has already been reviewed', 400, 'ALREADY_REVIEWED');
    }

    approval.status = 'REJECTED';
    approval.reviewedAt = new Date();
    approval.rejectionReason = reason ?? null;
    await approval.save();

    await AgentExecution.findOneAndUpdate(
      { executionId: approval.executionId },
      { status: 'CANCELLED' }
    );

    await AgentAuditLog.create({
      executionId: approval.executionId,
      agentName: 'HumanApprovalGate',
      action: 'REJECTED',
      teacherId: req.user!._id,
      departmentId: req.user!.departmentId!,
      details: { approvalId: approval._id, reason: reason ?? null },
    });

    res.json({ success: true, data: approval });
  }
);

export const deleteApprovalRequest = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const approval = await ApprovalRequest.findOne({
      _id: req.params.id,
      teacherId: req.user!._id,
      isDeleted: { $ne: true },
    });
    if (!approval) {
      throw new AppError('Approval request not found', 404, 'NOT_FOUND');
    }

    approval.isDeleted = true;
    approval.deletedAt = new Date();
    await approval.save();

    await AgentExecution.findOneAndUpdate(
      { executionId: approval.executionId, status: 'AWAITING_APPROVAL' },
      { status: 'CANCELLED' }
    );

    await AgentAuditLog.create({
      executionId: approval.executionId,
      agentName: 'HumanApprovalGate',
      action: 'DELETED',
      teacherId: req.user!._id,
      departmentId: req.user!.departmentId!,
      details: { approvalId: approval._id },
    });

    res.json({ success: true, message: 'Approval proposal deleted' });
  }
);
