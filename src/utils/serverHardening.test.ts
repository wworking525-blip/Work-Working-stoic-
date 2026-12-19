import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createWorkspaceToken,
  verifyWorkspaceToken,
  createSemaphore,
  SlidingWindowRateLimiter,
  withRetryBackoff,
  normalizeTutorCacheKey,
  parseMcqListWithZod,
  parseAllowedOrigins,
  isAllowedOrigin,
  TutorModeRequestSchema,
  AgentStreamRequestSchema,
} from './serverHardening.ts';

test('HMAC workspace tokens validate exact envId and reject tampering', () => {
  const secret = 'test-signing-secret-key-123';
  const token = createWorkspaceToken('env_alpha', secret);
  assert.equal(verifyWorkspaceToken('env_alpha', token, secret), true);
  assert.equal(verifyWorkspaceToken('env_beta', token, secret), false);
  assert.equal(verifyWorkspaceToken('env_alpha', token.slice(0, -1) + (token.endsWith('0') ? '1' : '0'), secret), false);
  assert.equal(verifyWorkspaceToken('env_alpha', undefined, secret), false);
  assert.equal(verifyWorkspaceToken('env_alpha', 'not-a-hex-token', secret), false);
  assert.equal(verifyWorkspaceToken('env_alpha', token, 'wrong-secret'), false);
});

test('createSemaphore caps concurrency and supports AbortSignal while queued', async () => {
  const sem = createSemaphore(2);
  let peak = 0;
  let running = 0;

  const job = async (delayMs: number) =>
    sem.withSlot(async () => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, delayMs));
      running--;
      return true;
    });

  const results = await Promise.all([job(25), job(25), job(25), job(25)]);
  assert.equal(results.length, 4);
  assert.equal(peak, 2);
  assert.equal(sem.getActiveCount(), 0);
  assert.equal(sem.getQueueLength(), 0);

  const ac = new AbortController();
  ac.abort();
  await assert.rejects(() => sem.withSlot(async () => 'nope', ac.signal), /aborted/);
});

test('SlidingWindowRateLimiter enforces window cap and prunes expired keys', () => {
  const limiter = new SlidingWindowRateLimiter({ maxRequests: 2, windowMs: 1000, maxKeys: 100 });
  assert.equal(limiter.check('ip1', 1000).allowed, true);
  assert.equal(limiter.check('ip1', 1200).allowed, true);
  const blocked = limiter.check('ip1', 1300);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);

  assert.equal(limiter.check('ip2', 1300).allowed, true);
  assert.equal(limiter.check('ip1', 2100).allowed, true);

  limiter.prune(5000);
  assert.equal(limiter.getTrackedKeyCount(), 0);
});

test('withRetryBackoff retries transient 429 errors and skips non-transient errors', async () => {
  let calls = 0;
  const ok = await withRetryBackoff(
    async () => {
      calls++;
      if (calls < 2) throw new Error('429 RESOURCE_EXHAUSTED');
      return 'recovered';
    },
    { retries: 2, baseDelayMs: 10, maxDelayMs: 30 }
  );
  assert.equal(ok, 'recovered');
  assert.equal(calls, 2);

  let nonTransientCalls = 0;
  await assert.rejects(
    () =>
      withRetryBackoff(
        async () => {
          nonTransientCalls++;
          throw new Error('400 Bad Request');
        },
        { retries: 3, baseDelayMs: 10 }
      ),
    /400 Bad Request/
  );
  assert.equal(nonTransientCalls, 1);
});

test('parseMcqListWithZod validates items and ignores malformed entries', () => {
  const raw = JSON.stringify({
    questions: [
      {
        question: 'Which vessel supplies the uterus?',
        options: ['Uterine artery', 'Ovarian vein', 'Internal pudendal', 'Femoral artery'],
        correct: 'A',
        why: 'Branch of internal iliac artery.',
      },
      {
        question: 'Broken item with no options',
      },
    ],
  });
  const parsed = parseMcqListWithZod(raw, 'clinical', 'Anatomy notes');
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].answer, 0);
  assert.equal(parsed[0].correct, 'A');

  assert.deepEqual(parseMcqListWithZod('{not-json', 'clinical', 'fallback'), []);
});

test('normalizeTutorCacheKey is deterministic and sensitive to mode/question', () => {
  const k1 = normalizeTutorCacheKey('simple', 'What is preload?', 'Preload is end-diastolic volume.');
  const k2 = normalizeTutorCacheKey('simple', 'what is preload?  ', 'Preload is end-diastolic volume.');
  const k3 = normalizeTutorCacheKey('podcast', 'What is preload?', 'Preload is end-diastolic volume.');
  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
});

test('Zod request schemas reject invalid payloads cleanly', () => {
  assert.equal(TutorModeRequestSchema.safeParse({ material: '' }).success, false);
  assert.equal(
    TutorModeRequestSchema.safeParse({ material: 'Heart notes', mode: 'first_principles' }).success,
    true
  );
  assert.equal(AgentStreamRequestSchema.safeParse({ input: '' }).success, false);
  assert.equal(
    AgentStreamRequestSchema.safeParse({ input: 'Compute primes', persona: 'fibonacci-analyst' }).success,
    true
  );
});

test('CORS allowlist allows same-origin, configured origins, dev localhost, and rejects unknown origins', () => {
  const allowed = parseAllowedOrigins('https://stoicmed.example.com, https://app.stoicmed.example.com/');
  assert.equal(isAllowedOrigin(undefined, allowed), true);
  assert.equal(isAllowedOrigin('https://stoicmed.example.com', allowed, { isProd: true }), true);
  assert.equal(isAllowedOrigin('https://app.stoicmed.example.com', allowed, { isProd: true }), true);
  assert.equal(isAllowedOrigin('http://localhost:3000', allowed, { isProd: false }), true);
  assert.equal(isAllowedOrigin('http://localhost:3000', allowed, { isProd: true }), false);
  assert.equal(isAllowedOrigin('https://evil.example.org', allowed, { isProd: true }), false);
  assert.equal(isAllowedOrigin('https://evil.example.org', allowed, { isProd: false }), false);
});
