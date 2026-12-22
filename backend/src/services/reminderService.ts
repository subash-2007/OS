import { Types } from 'mongoose';
import { Notification } from '../models/Notification';
import { NotificationJob, ReminderType } from '../models/NotificationJob';
import { Task } from '../models/Task';
import { TaskAssignment } from '../models/TaskAssignment';
import { User } from '../models/User';
import { formatWhatsAppReminderText, sendWhatsAppReminder } from './whatsappService';

const REMINDER_OFFSETS: Array<{ type: ReminderType; daysBefore: number }> = [
  { type: '5_DAY', daysBefore: 5 },
  { type: '3_DAY', daysBefore: 3 },
  { type: '1_DAY', daysBefore: 1 },
  { type: 'DEADLINE_DAY', daysBefore: 0 },
  { type: 'OVERDUE', daysBefore: -1 },
];

export async function scheduleRemindersForAssignment(params: {
  taskId: Types.ObjectId;
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  deadline?: Date | null;
}) {
  if (!params.deadline) return;

  const now = Date.now();
  const deadlineMs = new Date(params.deadline).getTime();

  for (const offset of REMINDER_OFFSETS) {
    const scheduledAt = new Date(deadlineMs - offset.daysBefore * 24 * 60 * 60 * 1000);
    // Only schedule reminders whose scheduled date has not already passed
    if (scheduledAt.getTime() <= now) continue;

    await NotificationJob.findOneAndUpdate(
      {
        taskId: params.taskId,
        teacherId: params.teacherId,
        reminderType: offset.type,
      },
      {
        taskId: params.taskId,
        teacherId: params.teacherId,
        departmentId: params.departmentId,
        reminderType: offset.type,
        scheduledAt,
        status: 'SCHEDULED',
        errorMessage: null,
      },
      { upsert: true, new: true }
    );
  }
}

export async function cancelPendingRemindersForTeacher(
  taskId: Types.ObjectId | string,
  teacherId: Types.ObjectId | string
) {
  await NotificationJob.updateMany(
    {
      taskId,
      teacherId,
      status: { $in: ['SCHEDULED', 'QUEUED'] },
    },
    {
      status: 'CANCELLED',
    }
  );
}

export async function rescheduleRemindersForTask(
  taskId: Types.ObjectId,
  newDeadline: Date | null
) {
  await NotificationJob.updateMany(
    {
      taskId,
      status: { $in: ['SCHEDULED', 'QUEUED'] },
    },
    { status: 'CANCELLED' }
  );

  if (!newDeadline) return;

  const activeAssignments = await TaskAssignment.find({
    taskId,
    assignmentStatus: { $nin: ['COMPLETED', 'CANCELLED'] },
  });

  for (const a of activeAssignments) {
    await scheduleRemindersForAssignment({
      taskId,
      teacherId: a.teacherId,
      departmentId: a.departmentId,
      deadline: newDeadline,
    });
  }
}

export async function processDueReminderJobs(): Promise<number> {
  const now = new Date();
  const dueJobs = await NotificationJob.find({
    status: 'SCHEDULED',
    scheduledAt: { $lte: now },
  }).limit(25);

  let processed = 0;

  for (const job of dueJobs) {
    const [task, teacher, assignment] = await Promise.all([
      Task.findById(job.taskId),
      User.findById(job.teacherId),
      TaskAssignment.findOne({ taskId: job.taskId, teacherId: job.teacherId }),
    ]);

    if (
      !task ||
      !teacher ||
      !assignment ||
      assignment.assignmentStatus === 'COMPLETED' ||
      assignment.assignmentStatus === 'CANCELLED'
    ) {
      job.status = 'CANCELLED';
      await job.save();
      continue;
    }

    const messageBody = formatWhatsAppReminderText({
      teacherName: teacher.name,
      taskTitle: task.title,
      deadline: task.deadline || job.scheduledAt,
      priority: task.priority,
      reminderType: job.reminderType,
    });

    const sendRes = await sendWhatsAppReminder({
      whatsappNumber: teacher.whatsappNumber,
      whatsappConsent: teacher.whatsappConsent,
      messageBody,
    });

    if (sendRes.ok) {
      job.status = 'SENT';
      job.providerMessageId = sendRes.providerMessageId ?? null;
      job.sentAt = new Date();
      await job.save();

      await Notification.create({
        recipientId: teacher._id,
        title: `${job.reminderType.replace('_', '-')} Deadline Reminder`,
        message: `"${task.title}" deadline is approaching.`,
        notificationType: job.reminderType,
        channel: 'WHATSAPP',
        relatedEntityType: 'Task',
        relatedEntityId: task._id,
        deliveryStatus: 'SENT',
      });
    } else {
      job.retryCount += 1;
      job.errorMessage = sendRes.errorMessage ?? 'Delivery failed';
      job.status = job.retryCount >= 3 ? 'FAILED' : 'SCHEDULED';
      if (job.status === 'SCHEDULED') {
        job.scheduledAt = new Date(Date.now() + 5 * 60 * 1000);
      }
      await job.save();
    }
    processed++;
  }

  return processed;
}

let workerTimer: NodeJS.Timeout | null = null;

export function startReminderWorker(): void {
  if (workerTimer) return;
  workerTimer = setInterval(() => {
    void processDueReminderJobs().catch((err) => {
      console.error('[ReminderWorker] Error processing due jobs:', err);
    });
  }, 60 * 1000);
  console.log('[ReminderWorker] Background WhatsApp deadline reminder worker started');
}
