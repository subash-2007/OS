import { JobsOptions, Queue } from 'bullmq';
import { createRedisConnection, isRedisConfigured } from '../config/redis';

export const QUEUE_NAMES = [
  'email-sync',
  'document-intelligence',
  'agent-orchestrator',
  'calendar-sync',
  'reminder-dispatch',
] as const;

export type QueueName = (typeof QUEUE_NAMES)[number];

export interface QueueJobPayload {
  executionId?: string;
  teacherId?: string;
  departmentId?: string;
  sourceType?: string;
  sourceId?: string;
  [key: string]: unknown;
}

export interface QueueHealthSummary {
  name: QueueName;
  waiting: number;
  active: number;
  completed: number;
  failed: number;
  delayed: number;
  paused: boolean;
}

const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 5,
  backoff: {
    type: 'exponential',
    delay: 2000,
  },
  removeOnComplete: {
    count: 500,
    age: 24 * 3600,
  },
  removeOnFail: false,
};

const queues = new Map<QueueName, Queue<QueueJobPayload>>();

export function getQueue(name: QueueName): Queue<QueueJobPayload> {
  if (!isRedisConfigured()) {
    throw new Error(`Cannot open queue "${name}": REDIS_URL is not configured.`);
  }

  let queue = queues.get(name);
  if (!queue) {
    queue = new Queue<QueueJobPayload>(name, {
      connection: createRedisConnection(`queue:${name}`),
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    });
    queues.set(name, queue);
  }
  return queue;
}

export function sanitizeBullMqJobId(raw: string): string {
  // BullMQ v5 forbids ':' in custom job IDs
  return raw.replace(/:/g, '-');
}

/**
 * Enqueues a persistent, idempotent job.
 * Using `idempotencyKey` as BullMQ `jobId` prevents duplicate enqueueing while
 * the job is active, waiting, delayed, or retained.
 */
export async function enqueueJob(params: {
  queueName: QueueName;
  jobName: string;
  data: QueueJobPayload;
  idempotencyKey: string;
  delayMs?: number;
  attempts?: number;
}) {
  const queue = getQueue(params.queueName);
  return queue.add(params.jobName, params.data, {
    jobId: sanitizeBullMqJobId(params.idempotencyKey),
    delay: params.delayMs,
    attempts: params.attempts ?? DEFAULT_JOB_OPTIONS.attempts,
  });
}

export async function hasActiveQueueWorker(queueName: QueueName): Promise<boolean> {
  if (!isRedisConfigured()) return false;
  try {
    const queue = getQueue(queueName);
    const count = await queue.getWorkersCount();
    return count > 0;
  } catch {
    return false;
  }
}

export async function getQueuesHealth(): Promise<{
  configured: boolean;
  queues: QueueHealthSummary[];
}> {
  if (!isRedisConfigured()) {
    return { configured: false, queues: [] };
  }

  const summaries: QueueHealthSummary[] = [];
  for (const name of QUEUE_NAMES) {
    const q = getQueue(name);
    const [counts, paused] = await Promise.all([
      q.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed'),
      q.isPaused(),
    ]);
    summaries.push({
      name,
      waiting: counts.waiting ?? 0,
      active: counts.active ?? 0,
      completed: counts.completed ?? 0,
      failed: counts.failed ?? 0,
      delayed: counts.delayed ?? 0,
      paused,
    });
  }

  return { configured: true, queues: summaries };
}

export async function closeQueues(): Promise<void> {
  await Promise.all(Array.from(queues.values()).map((q) => q.close()));
  queues.clear();
}
