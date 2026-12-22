import { GoogleGenAI, Schema } from '@google/genai';
import { z } from 'zod';
import { env } from './env';

export class GeminiError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly retryable: boolean;

  constructor(message: string, code = 'GEMINI_ERROR', statusCode = 502, retryable = false) {
    super(message);
    this.name = 'GeminiError';
    this.code = code;
    this.statusCode = statusCode;
    this.retryable = retryable;
  }
}

const TRANSIENT_HTTP_CODES = new Set([429, 500, 502, 503, 504]);
const PERMANENT_HTTP_CODES = new Set([400, 401, 403, 404, 422]);

let cachedClient: GoogleGenAI | null = null;

export function isGeminiConfigured(): boolean {
  return Boolean(env.geminiApiKey && env.geminiApiKey.trim().length > 0);
}

export function getGeminiClient(): GoogleGenAI {
  if (!isGeminiConfigured()) {
    throw new GeminiError(
      'GEMINI_API_KEY is not configured.',
      'GEMINI_NOT_CONFIGURED',
      503,
      false
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
  }
  return cachedClient;
}

export function getDefaultGeminiModel(): string {
  return env.geminiModel || 'gemini-3.5-flash-lite';
}

export function getFallbackGeminiModel(): string | null {
  const primary = getDefaultGeminiModel();
  const fallback = env.geminiFallbackModel?.trim();
  if (!fallback || fallback === primary) return null;
  return fallback;
}

export function stripMarkdownJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*\r?\n?([\s\S]*?)\r?\n?```$/i);
  if (fenceMatch && fenceMatch[1] !== undefined) {
    return fenceMatch[1].trim();
  }
  return trimmed;
}

export function formatZodIssues(err: z.ZodError): string {
  return err.issues
    .map((issue) => {
      const pathStr = issue.path.length > 0 ? issue.path.join('.') : '<root>';
      return `${pathStr} (${issue.message})`;
    })
    .join('; ');
}

export function extractGeminiStatusCode(err: unknown): number | undefined {
  const e = err as { status?: number; statusCode?: number; code?: number };
  if (typeof e?.status === 'number') return e.status;
  if (typeof e?.statusCode === 'number') return e.statusCode;
  if (typeof e?.code === 'number') return e.code;

  if (err instanceof Error) {
    const match = err.message.match(/"code"\s*:\s*(\d{3})/);
    if (match) return parseInt(match[1], 10);
  }
  return undefined;
}

export function isRetryableGeminiError(err: unknown): boolean {
  if (err instanceof z.ZodError) return false;
  if (err instanceof GeminiError && !err.retryable) return false;

  const status = extractGeminiStatusCode(err);
  if (status !== undefined) {
    if (PERMANENT_HTTP_CODES.has(status)) return false;
    if (TRANSIENT_HTTP_CODES.has(status)) return true;
  }

  const msg = err instanceof Error ? err.message.toLowerCase() : '';
  if (
    msg.includes('api key not valid') ||
    msg.includes('permission_denied') ||
    msg.includes('unauthenticated') ||
    msg.includes('invalid_argument')
  ) {
    return false;
  }

  return (
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('timeout') ||
    msg.includes('network') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout')
  );
}

export function computeBackoffWithJitter(
  attempt: number,
  baseDelayMs = 1000,
  maxDelayMs = 15000
): number {
  const exp = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt));
  const jitter = Math.floor(Math.random() * Math.min(1000, exp * 0.4));
  return exp + jitter;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(
        new GeminiError(
          `Gemini request timed out after ${timeoutMs}ms`,
          'GEMINI_TIMEOUT',
          504,
          true
        )
      );
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface GeminiStructuredOptions<T> {
  agentName?: string;
  systemInstruction: string;
  userPrompt: string;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  responseSchema?: Schema;
  model?: string;
  fallbackModel?: string | null;
  temperature?: number;
  timeoutMs?: number;
  maxRetries?: number;
  maxSchemaRetries?: number;
  inlineParts?: Array<{ mimeType: string; dataBase64: string }>;
  /** Internal/test hook for injecting a custom model invoker */
  _invokeModel?: (modelName: string, correctionHint?: string) => Promise<string | undefined>;
}

async function executeWithRetries<T>(params: {
  agentName: string;
  model: string;
  maxRetries: number;
  maxSchemaRetries: number;
  timeoutMs: number;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  invoke: (modelName: string, correctionHint?: string) => Promise<string | undefined>;
}): Promise<{ data: T; model: string }> {
  let lastError: unknown;
  let schemaAttempts = 0;
  let correctionHint: string | undefined;

  for (let attempt = 0; attempt <= params.maxRetries + params.maxSchemaRetries; attempt++) {
    try {
      const rawText = await withTimeout(
        params.invoke(params.model, correctionHint),
        params.timeoutMs
      );
      const cleaned = rawText ? stripMarkdownJsonFences(rawText) : '';
      if (!cleaned) {
        throw new GeminiError(
          `Gemini returned an empty response (${params.agentName})`,
          'GEMINI_EMPTY_RESPONSE',
          502,
          true
        );
      }

      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(cleaned);
      } catch (parseErr) {
        const parseMsg = parseErr instanceof Error ? parseErr.message : 'Invalid JSON';
        if (schemaAttempts < params.maxSchemaRetries) {
          schemaAttempts++;
          correctionHint = `Your previous response was not valid JSON (${parseMsg}). Return ONLY a complete, valid JSON object matching the schema without markdown fences.`;
          console.warn(
            `[Gemini:${params.agentName}] Malformed/truncated JSON on model=${params.model}; schema retry ${schemaAttempts}/${params.maxSchemaRetries}`
          );
          continue;
        }
        throw new GeminiError(
          `Gemini returned malformed JSON (${params.agentName}): ${parseMsg}`,
          'GEMINI_SCHEMA_ERROR',
          502,
          false
        );
      }

      const validation = params.schema.safeParse(parsedJson);
      if (!validation.success) {
        const details = formatZodIssues(validation.error);
        if (schemaAttempts < params.maxSchemaRetries) {
          schemaAttempts++;
          correctionHint = `Your previous JSON failed schema validation at: ${details}. Fix those exact fields and return ONLY valid JSON.`;
          console.warn(
            `[Gemini:${params.agentName}] Schema validation failed on model=${params.model} [${details}]; schema retry ${schemaAttempts}/${params.maxSchemaRetries}`
          );
          continue;
        }
        console.error(
          `[Gemini:${params.agentName}] Schema validation exhausted on model=${params.model}: ${details}`
        );
        throw new GeminiError(
          `Gemini output failed schema validation (${params.agentName}): ${details}`,
          'GEMINI_SCHEMA_ERROR',
          502,
          false
        );
      }

      return { data: validation.data, model: params.model };
    } catch (err) {
      lastError = err;
      if (err instanceof GeminiError && err.code === 'GEMINI_SCHEMA_ERROR') {
        throw err;
      }

      const retryable = isRetryableGeminiError(err);
      const status = extractGeminiStatusCode(err);

      if (attempt < params.maxRetries && retryable) {
        const delayMs = computeBackoffWithJitter(attempt);
        console.warn(
          `[Gemini:${params.agentName}] Transient error (status=${status ?? 'unknown'}) on model=${params.model}; retrying attempt ${attempt + 1}/${params.maxRetries} in ${delayMs}ms`
        );
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }

      console.error(
        `[Gemini:${params.agentName}] Request failed on model=${params.model} (status=${status ?? 'unknown'}, retryable=${retryable}, attempts=${attempt + 1})`
      );
      break;
    }
  }

  if (lastError instanceof GeminiError) {
    throw lastError;
  }

  const status = extractGeminiStatusCode(lastError);
  const retryable = isRetryableGeminiError(lastError);
  const safeMsg = lastError instanceof Error ? lastError.message : 'Unknown Gemini failure';
  throw new GeminiError(
    safeMsg,
    status === 503 ? 'GEMINI_UNAVAILABLE' : 'GEMINI_REQUEST_FAILED',
    status ?? 502,
    retryable
  );
}

/**
 * Reusable structured JSON generation helper for all five FacultyOS AI agents.
 * Supports Gemini responseSchema, markdown fence stripping, constrained schema-correction
 * retries, exponential backoff with jitter, request timeouts, and fallback model.
 * Never logs API keys or untrusted prompt content.
 */
export async function generateStructuredJson<T>(
  options: GeminiStructuredOptions<T>
): Promise<{ data: T; model: string; durationMs: number }> {
  const agentName = options.agentName ?? 'GeminiAgent';
  const primaryModel = options.model ?? getDefaultGeminiModel();
  const fallbackModel =
    options.fallbackModel !== undefined ? options.fallbackModel : getFallbackGeminiModel();
  const timeoutMs = options.timeoutMs ?? env.geminiTimeoutMs;
  const maxRetries = options.maxRetries ?? env.geminiMaxRetries;
  const maxSchemaRetries = options.maxSchemaRetries ?? 2;
  const startedAt = Date.now();

  const invoke =
    options._invokeModel ??
    (async (modelName: string, correctionHint?: string) => {
      const client = getGeminiClient();
      const promptText = correctionHint
        ? `${options.userPrompt}\n\n[CORRECTION_REQUIRED]: ${correctionHint}`
        : options.userPrompt;

      const parts: Array<
        { text: string } | { inlineData: { mimeType: string; data: string } }
      > = [{ text: promptText }];

      if (options.inlineParts?.length) {
        for (const part of options.inlineParts) {
          parts.push({
            inlineData: {
              mimeType: part.mimeType,
              data: part.dataBase64,
            },
          });
        }
      }

      const response = await client.models.generateContent({
        model: modelName,
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction: options.systemInstruction,
          temperature: options.temperature ?? 0.1,
          responseMimeType: 'application/json',
          ...(options.responseSchema ? { responseSchema: options.responseSchema } : {}),
        },
      });
      return response.text;
    });

  try {
    const res = await executeWithRetries({
      agentName,
      model: primaryModel,
      maxRetries,
      maxSchemaRetries,
      timeoutMs,
      schema: options.schema,
      invoke,
    });
    return { ...res, durationMs: Date.now() - startedAt };
  } catch (primaryErr) {
    const shouldFallback =
      Boolean(fallbackModel) &&
      fallbackModel !== primaryModel &&
      primaryErr instanceof GeminiError &&
      primaryErr.retryable;

    if (!shouldFallback || !fallbackModel) {
      throw primaryErr;
    }

    console.warn(
      `[Gemini:${agentName}] Primary model=${primaryModel} exhausted retries (status=${primaryErr.statusCode}). Falling back to model=${fallbackModel}.`
    );

    const fallbackRes = await executeWithRetries({
      agentName,
      model: fallbackModel,
      maxRetries: Math.min(2, maxRetries),
      maxSchemaRetries,
      timeoutMs,
      schema: options.schema,
      invoke,
    });
    return { ...fallbackRes, durationMs: Date.now() - startedAt };
  }
}
