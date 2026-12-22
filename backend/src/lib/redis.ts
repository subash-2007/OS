import { Redis } from '@upstash/redis';
import { env } from '../config/env';

let upstashClient: Redis | null = null;

export function isUpstashRestConfigured(): boolean {
  return Boolean(env.upstashRedisRestUrl && env.upstashRedisRestToken);
}

/**
 * Singleton Upstash REST Redis client for lightweight serverless/API operations.
 * Reads UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN from validated env.
 */
export function getUpstashRedis(): Redis {
  if (!isUpstashRestConfigured()) {
    throw new Error(
      'UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are not configured.'
    );
  }
  if (!upstashClient) {
    upstashClient = new Redis({
      url: env.upstashRedisRestUrl,
      token: env.upstashRedisRestToken,
    });
  }
  return upstashClient;
}
