import crypto from 'node:crypto';
import { z } from 'zod';

/**
 * Generates a signed HMAC-SHA256 workspace ownership token bound to a specific envId.
 */
export function createWorkspaceToken(envId: string, secret: string): string {
  const cleanId = (envId || '').trim();
  if (!cleanId) {
    throw new Error('Cannot sign an empty environment ID.');
  }
  return crypto.createHmac('sha256', secret).update(`stoic-ws:${cleanId}`).digest('hex');
}

/**
 * Verifies a workspace ownership token using constant-time comparison to prevent timing leaks.
 */
export function verifyWorkspaceToken(envId: string, token: string | undefined, secret: string): boolean {
  if (!envId || !token || typeof token !== 'string') return false;
  const trimmed = token.trim();
  if (!/^[a-f0-9]{64}$/i.test(trimmed)) return false;

  const expected = createWorkspaceToken(envId, secret);
  const expectedBuf = Buffer.from(expected, 'hex');
  const receivedBuf = Buffer.from(trimmed, 'hex');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * Bounded async semaphore to protect CPU/memory from unbounded concurrent subprocesses (e.g., python3).
 */
export function createSemaphore(maxConcurrent: number) {
  const limit = Math.max(1, Math.floor(maxConcurrent));
  let active = 0;
  const waiters: Array<() => void> = [];

  async function withSlot<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) {
      throw new Error('Execution aborted before acquiring slot');
    }

    if (active >= limit) {
      await new Promise<void>((resolve, reject) => {
        const onAbort = () => {
          const idx = waiters.indexOf(grant);
          if (idx >= 0) waiters.splice(idx, 1);
          reject(new Error('Execution aborted while queued'));
        };
        const grant = () => {
          signal?.removeEventListener('abort', onAbort);
          resolve();
        };
        waiters.push(grant);
        signal?.addEventListener('abort', onAbort, { once: true });
      });
    }

    active += 1;
    try {
      return await fn();
    } finally {
      active -= 1;
      const next = waiters.shift();
      if (next) next();
    }
  }

  return {
    withSlot,
    getActiveCount: () => active,
    getQueueLength: () => waiters.length,
  };
}

/**
 * Memory-bounded sliding window rate limiter keyed by client IP / user identifier.
 * Drop-in interface compatible with Redis-backed adapters in multi-instance deployments.
 */
export class SlidingWindowRateLimiter {
  private readonly maxRequests: number;
  private readonly windowMs: number;
  private readonly maxKeys: number;
  private readonly buckets = new Map<string, number[]>();

  constructor(options: { maxRequests: number; windowMs: number; maxKeys?: number }) {
    this.maxRequests = Math.max(1, options.maxRequests);
    this.windowMs = Math.max(1000, options.windowMs);
    this.maxKeys = Math.max(100, options.maxKeys ?? 10_000);
  }

  check(key: string, nowMs = Date.now()): { allowed: boolean; remaining: number; retryAfterSec: number } {
    const safeKey = key || 'unknown';
    const existing = this.buckets.get(safeKey) || [];
    const recent = existing.filter((ts) => nowMs - ts < this.windowMs);

    if (recent.length >= this.maxRequests) {
      const oldest = recent[0];
      const retryAfterSec = Math.max(1, Math.ceil((this.windowMs - (nowMs - oldest)) / 1000));
      this.buckets.set(safeKey, recent);
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    recent.push(nowMs);
    this.buckets.set(safeKey, recent);

    if (this.buckets.size > this.maxKeys) {
      this.prune(nowMs);
      if (this.buckets.size > this.maxKeys) {
        const firstKey = this.buckets.keys().next().value;
        if (firstKey !== undefined) this.buckets.delete(firstKey);
      }
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - recent.length),
      retryAfterSec: 0,
    };
  }

  prune(nowMs = Date.now()): void {
    for (const [key, hits] of this.buckets.entries()) {
      const recent = hits.filter((ts) => nowMs - ts < this.windowMs);
      if (recent.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, recent);
      }
    }
  }

  getTrackedKeyCount(): number {
    return this.buckets.size;
  }
}

export function isTransientUpstreamError(err: unknown): boolean {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : JSON.stringify(err || '');
  const lower = raw.toLowerCase();
  return (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate limit') ||
    lower.includes('503') ||
    lower.includes('unavailable') ||
    lower.includes('overloaded') ||
    lower.includes('econnreset')
  );
}

/**
 * Retries transient upstream failures (429/503) using exponential backoff with jitter and AbortSignal support.
 */
export async function withRetryBackoff<T>(
  fn: () => Promise<T>,
  options: {
    signal?: AbortSignal;
    retries?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
  } = {}
): Promise<T> {
  const retries = options.retries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 350;
  const maxDelayMs = options.maxDelayMs ?? 2500;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (options.signal?.aborted) {
      throw new Error('Request aborted by client');
    }
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt >= retries || options.signal?.aborted || !isTransientUpstreamError(err)) {
        throw err;
      }
      const exp = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt));
      const jitter = Math.floor(Math.random() * Math.max(50, exp * 0.25));
      const delayMs = exp + jitter;
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          options.signal?.removeEventListener('abort', onAbort);
          resolve();
        }, delayMs);
        const onAbort = () => {
          clearTimeout(timer);
          reject(new Error('Request aborted by client'));
        };
        options.signal?.addEventListener('abort', onAbort, { once: true });
      });
    }
  }
  throw lastError;
}

/**
 * Deterministic SHA-256 cache key for study-mode tutor responses.
 */
export function normalizeTutorCacheKey(mode: string, question: string | undefined, material: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(String(mode || 'first_principles'))
    .update('\0')
    .update(String(question || '').trim().toLowerCase())
    .update('\0')
    .update(material.slice(0, 12_000).trim())
    .digest('hex');
  return `tutor:${hash}`;
}

export const TutorQaRequestSchema = z.object({
  material: z.string().min(1, 'Please provide study material first.').max(350_000),
  question: z.string().min(1, 'Please enter a question to analyze.').max(4_000),
  apiKey: z.string().max(300).optional(),
});

export const TutorModeRequestSchema = z.object({
  material: z.string().min(1, 'Please provide study material or notes.').max(350_000),
  question: z.string().max(4_000).optional(),
  mode: z.enum(['first_principles', 'simple', 'podcast', 'faq', 'faqs']).optional().default('first_principles'),
  apiKey: z.string().max(300).optional(),
});

export const McqRequestSchema = z.object({
  material: z.string().min(1, 'Please provide material to generate MCQs from.').max(150_000),
  count: z.union([z.number(), z.string()]).optional().default(25),
  level: z.string().max(64).optional().default('mixed'),
  systemName: z.string().max(120).optional().default('Human Anatomy'),
  apiKey: z.string().max(300).optional(),
});

export const AgentStreamRequestSchema = z.object({
  input: z.string().min(1, 'Prompt input cannot be empty.').max(20_000),
  previousInteractionId: z.string().max(200).optional(),
  environmentId: z.string().max(80).optional(),
  environmentToken: z.string().max(128).optional(),
  enableSearch: z.boolean().optional().default(false),
  material: z.string().max(1_048_576).optional(),
  persona: z
    .enum(['general-analyst', 'fibonacci-analyst', 'clinical-quant', 'research-synthesizer'])
    .optional(),
});

const RawMcqItemSchema = z.object({
  id: z.string().optional(),
  question: z.string().optional(),
  q: z.string().optional(),
  options: z.array(z.string()).min(2),
  correct: z.string().optional(),
  answer: z.number().int().min(0).optional(),
  level: z.string().optional(),
  why: z.string().optional(),
  evidence: z.string().optional(),
  pearl: z.string().optional(),
});

export interface NormalizedMcqItem {
  id: string;
  question: string;
  q: string;
  options: string[];
  correct: string;
  answer: number;
  level: string;
  why: string;
  evidence: string;
  pearl: string;
}

/**
 * Safely parses and validates LLM-generated MCQ JSON using zod.
 */
export function parseMcqListWithZod(
  rawJson: string,
  level: string,
  evidenceFallback: string
): NormalizedMcqItem[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson || '[]');
  } catch {
    return [];
  }

  let candidateArray: unknown[] = [];
  if (Array.isArray(parsed)) {
    candidateArray = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const record = parsed as Record<string, unknown>;
    if (Array.isArray(record.questions)) candidateArray = record.questions;
    else if (Array.isArray(record.quizzes)) candidateArray = record.quizzes;
  }

  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const normalized: NormalizedMcqItem[] = [];

  for (let idx = 0; idx < candidateArray.length; idx++) {
    const res = RawMcqItemSchema.safeParse(candidateArray[idx]);
    if (!res.success) continue;
    const item = res.data;
    const opts = item.options.slice(0, 6);
    const qText = (item.question || item.q || `Question ${idx + 1}`).trim();

    let answerIdx = 0;
    if (typeof item.answer === 'number' && item.answer >= 0 && item.answer < opts.length) {
      answerIdx = item.answer;
    } else if (typeof item.correct === 'string') {
      const c = item.correct.trim().toUpperCase();
      const letterIdx = letters.indexOf(c);
      if (letterIdx >= 0 && letterIdx < opts.length) {
        answerIdx = letterIdx;
      } else {
        const found = opts.findIndex((o) => o.toLowerCase().trim() === item.correct!.toLowerCase().trim());
        answerIdx = found >= 0 ? found : 0;
      }
    }

    const correctLetter = letters[answerIdx] || 'A';
    normalized.push({
      id: item.id || `q-${idx}`,
      question: qText,
      q: qText,
      options: opts,
      correct: correctLetter,
      answer: answerIdx,
      level: item.level || level || 'clinical',
      why:
        item.why ||
        `Option ${correctLetter} is the correct clinical answer based on anatomical principles.`,
      evidence: item.evidence || evidenceFallback.slice(0, 150),
      pearl: item.pearl || 'High-yield board examination pearl.',
    });
  }

  return normalized;
}

/**
 * Parses comma-separated ALLOWED_ORIGINS env value into normalized origin strings.
 */
export function parseAllowedOrigins(rawEnv?: string): string[] {
  if (!rawEnv || !rawEnv.trim()) return [];
  return rawEnv
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

/**
 * Checks whether an HTTP Origin header is permitted by the server CORS policy.
 * Always allows same-origin (no Origin header), localhost dev, and configured ALLOWED_ORIGINS.
 */
export function isAllowedOrigin(
  origin: string | undefined,
  allowedOrigins: string[],
  options: { isProd?: boolean; appUrl?: string } = {}
): boolean {
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/+$/, '');
  if (!normalized) return true;

  if (options.appUrl) {
    const cleanApp = options.appUrl.trim().replace(/\/+$/, '');
    if (cleanApp && normalized === cleanApp) return true;
  }

  if (allowedOrigins.includes(normalized)) return true;

  try {
    const parsed = new URL(normalized);
    if (
      !options.isProd &&
      (parsed.hostname === 'localhost' ||
        parsed.hostname === '127.0.0.1' ||
        parsed.hostname === '10.0.2.2')
    ) {
      return true;
    }
    if (
      parsed.protocol === 'https:' &&
      (parsed.hostname.endsWith('.run.app') ||
        parsed.hostname.endsWith('.aistudio.google.com') ||
        parsed.hostname.endsWith('.googleusercontent.com'))
    ) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}
