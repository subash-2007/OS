import { Types } from 'mongoose';
import { CalendarEntry } from '../models/CalendarEntry';
import { Circular, CircularCategory, CircularStatus } from '../models/Circular';
import { Notification } from '../models/Notification';
import { Task } from '../models/Task';
import { User } from '../models/User';
import { isAIConfigured, runCentralAIWorkflow } from './aiWorkflowService';
import { rescheduleRemindersForTask } from './reminderService';
import { createOrLinkTaskWithDuplicateCheck } from './taskService';

export async function ingestOrUpdateCircular(params: {
  title: string;
  circularNumber?: string;
  issuingAuthority: string;
  category?: CircularCategory;
  instructions: string;
  departmentId: Types.ObjectId;
  createdBy: Types.ObjectId;
  responsibleAudience?: string;
  deadline?: string | null;
  venue?: string;
  sourceEmailId?: Types.ObjectId | null;
  documentId?: Types.ObjectId | null;
}) {
  const resolvedDeadline = params.deadline ? new Date(params.deadline) : null;
  const deadlines = resolvedDeadline ? [resolvedDeadline] : [];

  // Check if an existing circular with the same circularNumber exists in this department
  let existing = params.circularNumber
    ? await Circular.findOne({
        departmentId: params.departmentId,
        circularNumber: params.circularNumber,
      })
    : null;

  const activeTeachers = await User.find({
    departmentId: params.departmentId,
    role: 'TEACHER',
    status: 'ACTIVE',
  }).select('_id');
  const teacherIds = activeTeachers.map((t) => t._id);

  if (existing) {
    existing.previousVersions.push({
      version: existing.version,
      title: existing.title,
      instructions: existing.instructions,
      deadlines: existing.deadlines,
      updatedAt: new Date(),
    });
    existing.version += 1;
    existing.title = params.title;
    existing.instructions = params.instructions;
    existing.deadlines = deadlines;
    existing.venue = params.venue ?? existing.venue;
    existing.status = resolvedDeadline ? 'ACTION_REQUIRED' : 'PROCESSED';

    // Update existing related tasks instead of creating duplicates
    if (existing.relatedTaskIds.length > 0 && resolvedDeadline) {
      await Task.updateMany(
        { _id: { $in: existing.relatedTaskIds } },
        { deadline: resolvedDeadline, description: params.instructions }
      );
      await CalendarEntry.updateMany(
        { linkedTaskId: { $in: existing.relatedTaskIds } },
        { startDate: resolvedDeadline, endDate: resolvedDeadline }
      );
      for (const tId of existing.relatedTaskIds) {
        await rescheduleRemindersForTask(tId, resolvedDeadline);
      }
    }

    await existing.save();

    if (teacherIds.length > 0) {
      await Notification.insertMany(
        teacherIds.map((id) => ({
          recipientId: id,
          title: `Circular Updated (v${existing!.version})`,
          message: `${existing!.title} (${existing!.circularNumber || 'Dept Circular'}) has been updated.`,
          notificationType: 'NEW_CIRCULAR',
          channel: 'IN_APP',
          relatedEntityType: 'Circular',
          relatedEntityId: existing!._id,
          isRead: false,
        }))
      );
    }

    return { circular: existing, isUpdate: true };
  }

  const circular = await Circular.create({
    title: params.title,
    circularNumber: params.circularNumber,
    issuingAuthority: params.issuingAuthority,
    category: params.category || 'DEPARTMENT',
    departmentId: params.departmentId,
    sourceEmailId: params.sourceEmailId ?? null,
    documentId: params.documentId ?? null,
    summary: isAIConfigured() ? '' : 'AI integration is not configured.',
    instructions: params.instructions,
    responsibleAudience: params.responsibleAudience || 'all_faculty',
    deadlines,
    venue: params.venue ?? undefined,
    status: resolvedDeadline ? 'ACTION_REQUIRED' : 'NEW',
    version: 1,
  });

  if (isAIConfigured()) {
    const aiRes = await runCentralAIWorkflow({
      sourceType: 'CIRCULAR',
      sourceId: circular._id,
      teacherId: params.createdBy,
      departmentId: params.departmentId,
      subjectOrTitle: params.title,
      bodyText: params.instructions,
    });
    if (aiRes.extracted?.summary) {
      circular.summary = aiRes.extracted.summary;
      await circular.save();
    }
  }

  if (resolvedDeadline && teacherIds.length > 0) {
    const taskRes = await createOrLinkTaskWithDuplicateCheck({
      title: params.title,
      description: params.instructions,
      category: 'ACADEMIC_SUBMISSION',
      priority: 'HIGH',
      sourceType: 'CIRCULAR',
      sourceId: circular._id,
      createdBy: params.createdBy,
      departmentId: params.departmentId,
      deadline: resolvedDeadline,
      teacherIds,
    });
    if (taskRes.task) {
      circular.relatedTaskIds.push(taskRes.task._id);
      await circular.save();
    }
  }

  if (teacherIds.length > 0) {
    await Notification.insertMany(
      teacherIds.map((id) => ({
        recipientId: id,
        title: 'New Department Circular',
        message: `${circular.title} issued by ${circular.issuingAuthority}.`,
        notificationType: 'NEW_CIRCULAR',
        channel: 'IN_APP',
        relatedEntityType: 'Circular',
        relatedEntityId: circular._id,
        isRead: false,
      }))
    );
  }

  return { circular, isUpdate: false };
}

export async function getCircularDashboardData(departmentId: Types.ObjectId, status?: CircularStatus) {
  const filter: Record<string, unknown> = { departmentId };
  if (status) filter.status = status;

  const [items, allForCounts] = await Promise.all([
    Circular.find(filter)
      .populate('relatedTaskIds', 'title deadline priority overallStatus')
      .sort({ receivedDate: -1 })
      .lean(),
    Circular.find({ departmentId }).select('status deadlines').lean(),
  ]);

  const counts = {
    total: allForCounts.length,
    newCount: allForCounts.filter((c) => c.status === 'NEW').length,
    actionRequired: allForCounts.filter((c) =>
      ['ACTION_REQUIRED', 'IN_PROGRESS'].includes(c.status)
    ).length,
    withDeadlines: allForCounts.filter((c) => c.deadlines && c.deadlines.length > 0).length,
    completed: allForCounts.filter((c) => c.status === 'COMPLETED').length,
    awaitingClarification: allForCounts.filter((c) => c.status === 'AWAITING_CLARIFICATION')
      .length,
  };

  return { items, counts };
}
