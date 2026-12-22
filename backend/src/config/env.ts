import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const optionalString = z.string().trim().optional().default('');

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z
    .string()
    .trim()
    .min(1)
    .default('mongodb://127.0.0.1:27017/teacher_workflow_db'),
  JWT_ACCESS_SECRET: z.string().trim().min(16, 'JWT_ACCESS_SECRET must be at least 16 chars'),
  JWT_REFRESH_SECRET: z.string().trim().min(16, 'JWT_REFRESH_SECRET must be at least 16 chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().trim().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().trim().default('7d'),
  ENCRYPTION_KEY: optionalString,
  FRONTEND_URL: z.string().trim().url().default('http://localhost:5173'),
  DEFAULT_TIMEZONE: z.string().trim().default('Asia/Kolkata'),
  REDIS_URL: optionalString,
  UPSTASH_REDIS_REST_URL: optionalString,
  UPSTASH_REDIS_REST_TOKEN: optionalString,
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(50).default(5),
  GEMINI_API_KEY: optionalString,
  GEMINI_MODEL: z.string().trim().default('gemini-3.5-flash-lite'),
  GEMINI_FALLBACK_MODEL: z.string().trim().default('gemini-3.5-flash'),
  GEMINI_MAX_RETRIES: z.coerce.number().int().min(0).max(6).default(3),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  LLM_PROVIDER: z.string().trim().default('gemini'),
  AI_PROVIDER: z.string().trim().default('none'),
  AI_API_KEY: optionalString,
  GMAIL_CLIENT_ID: optionalString,
  GMAIL_CLIENT_SECRET: optionalString,
  GOOGLE_REDIRECT_URI: optionalString,
  MICROSOFT_CLIENT_ID: optionalString,
  MICROSOFT_CLIENT_SECRET: optionalString,
  WHATSAPP_API_TOKEN: optionalString,
  WHATSAPP_PHONE_NUMBER_ID: optionalString,
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: optionalString,
});

export interface AppEnv {
  port: number;
  nodeEnv: 'development' | 'test' | 'production';
  mongodbUri: string;
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  jwtAccessExpiresIn: string;
  jwtRefreshExpiresIn: string;
  encryptionKey: string;
  frontendUrl: string;
  defaultTimezone: string;
  redisUrl: string;
  upstashRedisRestUrl: string;
  upstashRedisRestToken: string;
  workerConcurrency: number;
  geminiApiKey: string;
  geminiModel: string;
  geminiFallbackModel: string;
  geminiMaxRetries: number;
  geminiTimeoutMs: number;
  llmProvider: string;
  aiProvider: string;
  aiApiKey: string;
  gmailClientId: string;
  gmailClientSecret: string;
  googleRedirectUri: string;
  microsoftClientId: string;
  microsoftClientSecret: string;
  whatsappApiToken: string;
  whatsappPhoneNumberId: string;
  whatsappWebhookVerifyToken: string;
}

export function parseEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  const data = parsed.data;
  if (data.NODE_ENV === 'production' && !data.ENCRYPTION_KEY) {
    throw new Error('ENCRYPTION_KEY is required in production');
  }

  return {
    port: data.PORT,
    nodeEnv: data.NODE_ENV,
    mongodbUri: data.MONGODB_URI,
    jwtAccessSecret: data.JWT_ACCESS_SECRET,
    jwtRefreshSecret: data.JWT_REFRESH_SECRET,
    jwtAccessExpiresIn: data.JWT_ACCESS_EXPIRES_IN,
    jwtRefreshExpiresIn: data.JWT_REFRESH_EXPIRES_IN,
    encryptionKey: data.ENCRYPTION_KEY,
    frontendUrl: data.FRONTEND_URL,
    defaultTimezone: data.DEFAULT_TIMEZONE,
    redisUrl: data.REDIS_URL,
    upstashRedisRestUrl: data.UPSTASH_REDIS_REST_URL,
    upstashRedisRestToken: data.UPSTASH_REDIS_REST_TOKEN,
    workerConcurrency: data.WORKER_CONCURRENCY,
    geminiApiKey: data.GEMINI_API_KEY,
    geminiModel: data.GEMINI_MODEL,
    geminiFallbackModel: data.GEMINI_FALLBACK_MODEL,
    geminiMaxRetries: data.GEMINI_MAX_RETRIES,
    geminiTimeoutMs: data.GEMINI_TIMEOUT_MS,
    llmProvider: data.LLM_PROVIDER,
    aiProvider: data.AI_PROVIDER,
    aiApiKey: data.AI_API_KEY,
    gmailClientId: data.GMAIL_CLIENT_ID,
    gmailClientSecret: data.GMAIL_CLIENT_SECRET,
    googleRedirectUri: data.GOOGLE_REDIRECT_URI,
    microsoftClientId: data.MICROSOFT_CLIENT_ID,
    microsoftClientSecret: data.MICROSOFT_CLIENT_SECRET,
    whatsappApiToken: data.WHATSAPP_API_TOKEN,
    whatsappPhoneNumberId: data.WHATSAPP_PHONE_NUMBER_ID,
    whatsappWebhookVerifyToken: data.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
  };
}

export const env: AppEnv = parseEnv();
