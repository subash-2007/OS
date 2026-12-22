import { Types } from 'mongoose';
import { CalendarEntry } from '../models/CalendarEntry';
import { Notification } from '../models/Notification';
import { Task, TaskCategory, TaskPriority, TaskSourceType } from '../models/Task';
import { TaskAssignment } from '../models/TaskAssignment';
import { User } from '../models/User';
import { scheduleRemindersForAssignment } from './reminderService';

function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface CreateOrLinkTaskInput {
  title: string;
  description?: string;
  category?: TaskCategory;
  priority?: TaskPriority;
  sourceType?: TaskSourceType;
  sourceId?: Types.ObjectId | string | null;
  createdBy: Types.ObjectId;
  departmentId: Types.ObjectId;
  startDate?: Date | null;
  deadline?: Date | null;
  teacherIds: Array<Types.ObjectId | string>;
  aiConfidence?: number | null;
  attachments?: string[];
}

export async function createOrLinkTaskWithDuplicateCheck(input: CreateOrLinkTaskInput) {
  const validTeachers = await User.find({
    _id: { $in: input.teacherIds },
    departmentId: input.departmentId,
    role: 'TEACHER',
    status: 'ACTIVE',
  }).select('_id name');

  if (validTeachers.length === 0) {
    return { task: null, assignments: [], duplicateDetected: false };
  }

  // 1. Check duplicate by sourceType + sourceId
  let existingTask = null;
  if (input.sourceId && input.sourceType && input.sourceType !== 'MANUAL') {
    existingTask = await Task.findOne({
      departmentId: input.departmentId,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      overallStatus: { $ne: 'CANCELLED' },
    });
  }

  // 2. Check duplicate by normalized title + same deadline day
  if (!existingTask) {
    const candidates = await Task.find({
      departmentId: input.departmentId,
      overallStatus: { $ne: 'CANCELLED' },
    })
      .sort({ createdAt: -1 })
      .limit(50);

    const incomingNorm = normalizeTitle(input.title);
    existingTask =
      candidates.find((c) => {
        if (normalizeTitle(c.title) !== incomingNorm) return false;
        if (!input.deadline && !c.deadline) return true;
        if (!input.deadline || !c.deadline) return false;
        return (
          new Date(input.deadline).toDateString() === new Date(c.deadline).toDateString()
        );
      }) ?? null;
  }

  const duplicateDetected = Boolean(existingTask);
  const task =
    existingTask ??
    (await Task.create({
      title: input.title,
      description: input.description,
      category: input.category || 'OTHER',
      priority: input.priority || 'MEDIUM',
      sourceType: input.sourceType || 'MANUAL',
      sourceId: input.sourceId ?? null,
      createdBy: input.createdBy,
      departmentId: input.departmentId,
      startDate: input.startDate ?? new Date(),
      deadline: input.deadline ?? null,
      overallStatus: 'PENDING',
      aiConfidence: input.aiConfidence ?? null,
      attachments: input.attachments ?? [],
    }));

  const assignments = [];
  const newlyAssignedTeachers = [];

  for (const teacher of validTeachers) {
    const existingAssignment = await TaskAssignment.findOne({
      taskId: task._id,
      teacherId: teacher._id,
    });

    if (existingAssignment) {
      assignments.push(existingAssignment);
      continue;
    }

    const created = await TaskAssignment.create({
      taskId: task._id,
      teacherId: teacher._id,
      departmentId: input.departmentId,
      assignmentStatus: 'PENDING',
      progressPercentage: 0,
    });
    assignments.push(created);
    newlyAssignedTeachers.push(teacher);

    if (task.deadline) {
      await CalendarEntry.findOneAndUpdate(
        {
          teacherId: teacher._id,
          sourceType: 'TASK',
          sourceId: task._id,
        },
        {
          title: `Deadline: ${task.title}`,
          description: task.description,
          teacherId: teacher._id,
          departmentId: input.departmentId,
          entryType: 'ACADEMIC_DEADLINE',
          sourceType: 'TASK',
          sourceId: task._id,
          startDate: task.deadline,
          endDate: task.deadline,
          linkedTaskId: task._id,
          status: 'ACTIVE',
        },
        { upsert: true, new: true }
      );

      await scheduleRemindersForAssignment({
        taskId: task._id,
        teacherId: teacher._id,
        departmentId: input.departmentId,
        deadline: task.deadline,
      });
    }
  }

  if (newlyAssignedTeachers.length > 0) {
    await Notification.insertMany(
      newlyAssignedTeachers.map((t) => ({
        recipientId: t._id,
        title: 'New Task Assigned',
        message: `You have been assigned "${task.title}".`,
        notificationType: 'NEW_TASK',
        channel: 'IN_APP',
        relatedEntityType: 'Task',
        relatedEntityId: task._id,
        isRead: false,
      }))
    );
  }

  return { task, assignments, duplicateDetected };
}
