import { Types } from 'mongoose';
import { Notification } from '../models/Notification';
import { NotificationJob, ReminderType } from '../models/NotificationJob';
import { NotificationLog } from '../models/NotificationLog';
import { Task } from '../models/Task';
import { TaskAssignment } from '../models/TaskAssignment';
import { User } from '../models/User';
import { sendEmailReminder } from '../services/mailDeliveryService';
import { formatWhatsAppReminderText, sendWhatsAppReminder } from '../services/whatsappService';

export async function dispatchReminderForJob(jobId: string | Types.ObjectId): Promise<void> {
  const job = await NotificationJob.findById(jobId);
  if (!job || job.status === 'CANCELLED' || job.status === 'SENT' || job.status === 'DELIVERED') {
    return;
  }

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
    return;
  }

  const reminderLabel = job.reminderType.replace('_', ' ');
  const messageBody = formatWhatsAppReminderText({
    teacherName: teacher.name,
    taskTitle: task.title,
    deadline: task.deadline || job.scheduledAt,
    priority: task.priority,
    reminderType: job.reminderType as ReminderType,
  });

  // 1. WhatsApp Delivery
  const waRes = await sendWhatsAppReminder({
    whatsappNumber: teacher.whatsappNumber,
    whatsappConsent: teacher.whatsappConsent,
    messageBody,
  });

  await NotificationLog.create({
    jobId: job._id,
    teacherId: teacher._id,
    departmentId: job.departmentId,
    channel: 'WHATSAPP',
    providerMessageId: waRes.providerMessageId ?? null,
    status: waRes.ok ? 'SENT' : 'FAILED',
    errorMessage: waRes.errorMessage ?? null,
  });

  // 2. Email Delivery
  const emailRes = await sendEmailReminder({
    to: teacher.email,
    subject: `[FacultyOS AI] ${reminderLabel} Reminder: ${task.title}`,
    text: messageBody,
  });

  await NotificationLog.create({
    jobId: job._id,
    teacherId: teacher._id,
    departmentId: job.departmentId,
    channel: 'EMAIL',
    providerMessageId: emailRes.messageId ?? null,
    status: emailRes.ok ? 'SENT' : 'FAILED',
    errorMessage: emailRes.errorMessage ?? null,
  });

  // 3. In-App Notification
  await Notification.create({
    recipientId: teacher._id,
    title: `${reminderLabel} Reminder`,
    message: `"${task.title}" (${task.priority}) — please check your schedule.`,
    notificationType: job.reminderType,
    channel: 'IN_APP',
    relatedEntityType: 'Task',
    relatedEntityId: task._id,
    deliveryStatus: 'SENT',
  });

  if (waRes.ok || emailRes.ok) {
    job.status = 'SENT';
    job.providerMessageId = waRes.providerMessageId || emailRes.messageId || null;
    job.sentAt = new Date();
    await job.save();
  } else {
    job.retryCount += 1;
    job.errorMessage = waRes.errorMessage || emailRes.errorMessage || 'All channels failed';
    job.status = job.retryCount >= 3 ? 'FAILED' : 'SCHEDULED';
    await job.save();
    if (job.status === 'SCHEDULED') {
      throw new Error(job.errorMessage);
    }
  }
}
