import IORedis from 'ioredis';
import { env } from './env';

let sharedClient: IORedis | null = null;
const managedConnections = new Set<IORedis>();

export function isRedisConfigured(): boolean {
  return Boolean(env.redisUrl && env.redisUrl.trim().length > 0);
}

/**
 * Creates a BullMQ-compatible ioredis connection (maxRetriesPerRequest: null).
 * Each BullMQ Worker/QueueEvents should use a dedicated connection or shared client
 * managed cleanly for graceful shutdown.
 */
export function createRedisConnection(label = 'default'): IORedis {
  if (!isRedisConfigured()) {
    throw new Error('REDIS_URL is not configured. Cannot initialize Redis connection.');
  }

  const client = new IORedis(env.redisUrl, {
    maxRetriesPerRequest: null,
    enableReadyCheck: true,
    lazyConnect: false,
    retryStrategy(times) {
      const delay = Math.min(times * 250, 5000);
      return delay;
    },
  });

  client.on('error', (err) => {
    console.error(`[Redis:${label}] Connection error:`, err.message);
  });

  managedConnections.add(client);
  return client;
}

export function getSharedRedisConnection(): IORedis {
  if (!sharedClient) {
    sharedClient = createRedisConnection('shared');
  }
  return sharedClient;
}

export async function checkRedisHealth(): Promise<{
  configured: boolean;
  connected: boolean;
  latencyMs?: number;
  error?: string;
}> {
  if (!isRedisConfigured()) {
    return { configured: false, connected: false, error: 'REDIS_URL not configured' };
  }
  const startedAt = Date.now();
  try {
    const client = getSharedRedisConnection();
    const pong = await client.ping();
    return {
      configured: true,
      connected: pong === 'PONG',
      latencyMs: Date.now() - startedAt,
    };
  } catch (err) {
    return {
      configured: true,
      connected: false,
      error: err instanceof Error ? err.message : 'Redis ping failed',
    };
  }
}

export async function closeRedisConnections(): Promise<void> {
  const closeTasks = Array.from(managedConnections).map(async (conn) => {
    try {
      await conn.quit();
    } catch {
      conn.disconnect();
    }
  });
  await Promise.all(closeTasks);
  managedConnections.clear();
  sharedClient = null;
}
