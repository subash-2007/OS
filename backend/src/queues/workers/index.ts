import { Job, Worker } from 'bullmq';
import { Types } from 'mongoose';
import { syncCalendarEntryToGoogle } from '../../agents/calendarAgent';
import { dispatchReminderForJob } from '../../agents/communicationAgent';
import { syncInstitutionalEmailsForTeacher } from '../../agents/emailAgent';
import { detectAndMarkOverdueTasks } from '../../agents/taskPriorityAgent';
import { env } from '../../config/env';
import { createRedisConnection, isRedisConfigured } from '../../config/redis';
import { EmailAccount } from '../../models/EmailAccount';
import { executeDocumentProcessingPipeline } from '../../services/documentService';
import { dispatchDueDailyTimetableSummaries } from '../../services/personalTimetableService';
import { processDueReminderJobs } from '../../services/reminderService';
import { getQueue, QUEUE_NAMES, QueueJobPayload, QueueName } from '../queueManager';

const activeWorkers: Worker<QueueJobPayload>[] = [];

async function handleQueueJob(queueName: QueueName, job: Job<QueueJobPayload>): Promise<void> {
  if (queueName === 'reminder-dispatch' && job.name === 'periodic-dispatch') {
    await Promise.all([
      dispatchDueDailyTimetableSummaries(),
      detectAndMarkOverdueTasks(),
      processDueReminderJobs(),
    ]);
    return;
  }

  if (queueName === 'email-sync' && job.name === 'periodic-email-poll') {
    const accounts = await EmailAccount.find({
      provider: 'GMAIL',
      connectionStatus: 'CONNECTED',
    }).select('teacherId');
    for (const acc of accounts) {
      await syncInstitutionalEmailsForTeacher(acc.teacherId).catch((err) => {
        console.error(`[Worker:email-sync] Background poll failed for teacher=${acc.teacherId}:`, err instanceof Error ? err.message : err);
      });
    }
    return;
  }

  if (queueName === 'reminder-dispatch' && job.data.notificationJobId) {
    await dispatchReminderForJob(String(job.data.notificationJobId));
    return;
  }

  if (queueName === 'email-sync' && job.data.teacherId) {
    await syncInstitutionalEmailsForTeacher(new Types.ObjectId(String(job.data.teacherId)));
    return;
  }

  if (queueName === 'calendar-sync' && job.data.calendarEntryId && job.data.teacherId) {
    await syncCalendarEntryToGoogle(
      new Types.ObjectId(String(job.data.calendarEntryId)),
      new Types.ObjectId(String(job.data.teacherId))
    );
    return;
  }

  if (queueName === 'document-intelligence' && job.data.documentId) {
    await executeDocumentProcessingPipeline(String(job.data.documentId), job.id ?? null);
    return;
  }

  console.log(`[Worker:${queueName}] Processed job ${job.id} (${job.name})`);
}

export function startAllWorkers(): Worker<QueueJobPayload>[] {
  if (!isRedisConfigured()) {
    throw new Error('REDIS_URL is not configured. Workers cannot start.');
  }
  if (activeWorkers.length > 0) {
    return activeWorkers;
  }

  for (const queueName of QUEUE_NAMES) {
    const worker = new Worker<QueueJobPayload>(
      queueName,
      async (job) => handleQueueJob(queueName, job),
      {
        connection: createRedisConnection(`worker:${queueName}`),
        concurrency: env.workerConcurrency,
      }
    );

    worker.on('failed', (job, err) => {
      console.error(
        `[Worker:${queueName}] Job ${job?.id ?? 'unknown'} failed (attempt ${job?.attemptsMade ?? 0}):`,
        err.message
      );
    });

    worker.on('error', (err) => {
      console.error(`[Worker:${queueName}] Worker error:`, err.message);
    });

    activeWorkers.push(worker);
  }

  console.log(
    `[Workers] Started ${activeWorkers.length} BullMQ workers (concurrency=${env.workerConcurrency})`
  );

  // Register persistent repeatable job schedulers for daily timetable summaries, deadline reminders, and email polling
  void Promise.all([
    getQueue('reminder-dispatch').upsertJobScheduler(
      'repeatable-periodic-dispatch',
      { every: 60_000 },
      { name: 'periodic-dispatch', data: {} }
    ),
    getQueue('email-sync').upsertJobScheduler(
      'repeatable-periodic-email-poll',
      { every: 5 * 60_000 },
      { name: 'periodic-email-poll', data: {} }
    ),
  ]).catch((err) => {
    console.error('[Workers] Failed to register repeatable jobs:', err instanceof Error ? err.message : err);
  });

  return activeWorkers;
}

export async function stopAllWorkers(): Promise<void> {
  await Promise.all(activeWorkers.map((w) => w.close()));
  activeWorkers.length = 0;
}
