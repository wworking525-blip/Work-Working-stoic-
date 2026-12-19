import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'path';
import {
  INTERACTIONS_FREE_MODEL,
  SANDBOX_PRESET_PROMPTS,
  sanitizeEnvironmentId,
  resolveSandboxFilePath,
  validatePublicFetchUrl,
  stripHtmlToText,
  buildMinimalPdfBuffer,
  buildAgentSandboxTools,
  extractThoughtText,
  collectInteractionOutputText,
  formatInteractionErrorMessage,
} from './interactionsSandbox.ts';

test('INTERACTIONS_FREE_MODEL enforces free-tier gemini-4-hydrogen model and presets', () => {
  assert.equal(INTERACTIONS_FREE_MODEL, 'gemini-4-hydrogen');
  assert.ok(SANDBOX_PRESET_PROMPTS.length >= 4);
  assert.ok(SANDBOX_PRESET_PROMPTS.some((p) => p.prompt.includes('Fibonacci')));
  assert.ok(SANDBOX_PRESET_PROMPTS.some((p) => p.prompt.includes('Hacker News')));
});

test('sanitizeEnvironmentId strips unsafe characters and generates unique fallback IDs', () => {
  assert.equal(sanitizeEnvironmentId('env_abc-123'), 'env_abc-123');
  assert.equal(sanitizeEnvironmentId('../../bad/env!@#'), 'badenv');
  const generatedA = sanitizeEnvironmentId('');
  const generatedB = sanitizeEnvironmentId('');
  assert.ok(generatedA.startsWith('env_'));
  assert.ok(generatedA.length >= 24);
  assert.notEqual(generatedA, generatedB);
  assert.ok(/^[a-zA-Z0-9_-]+$/.test(generatedA));
});

test('resolveSandboxFilePath allows valid workspace paths and blocks traversal or hidden files', () => {
  const root = path.resolve('/tmp/stoic-env-test');
  const ok = resolveSandboxFilePath(root, 'scripts/fibonacci.py');
  assert.equal(ok.safeRelativePath, 'scripts/fibonacci.py');
  assert.equal(ok.absolutePath, path.join(root, 'scripts', 'fibonacci.py'));

  assert.throws(() => resolveSandboxFilePath(root, ''), /empty/);
  assert.throws(() => resolveSandboxFilePath(root, '../etc/passwd'), /traversal/);
  assert.throws(() => resolveSandboxFilePath(root, 'a/../../secret.txt'), /traversal/);
  assert.throws(() => resolveSandboxFilePath(root, '/etc/passwd'), /Absolute/);
  assert.throws(() => resolveSandboxFilePath(root, '.env'), /Hidden/);
  assert.throws(() => resolveSandboxFilePath(root, 'foo/.git/config'), /Hidden/);
});

test('validatePublicFetchUrl accepts public URLs and blocks loopback/private network targets', () => {
  const hn = validatePublicFetchUrl('https://hacker-news.firebaseio.com/v0/topstories.json');
  assert.equal(hn.hostname, 'hacker-news.firebaseio.com');

  assert.throws(() => validatePublicFetchUrl('file:///etc/passwd'), /http/);
  assert.throws(() => validatePublicFetchUrl('http://localhost:3000/api'), /Private network/);
  assert.throws(() => validatePublicFetchUrl('http://127.0.0.1:8080'), /Private network/);
  assert.throws(() => validatePublicFetchUrl('http://169.254.169.254/latest'), /Private network/);
  assert.throws(() => validatePublicFetchUrl('http://192.168.1.10'), /Private network/);
});

test('stripHtmlToText removes scripts/styles and preserves readable JSON or prose', () => {
  assert.equal(
    stripHtmlToText('<html><head><style>body{}</style><script>alert(1)</script></head><body><h1>Top Story</h1><p>Hello &amp; welcome</p></body></html>'),
    'Top Story Hello & welcome'
  );
  assert.equal(stripHtmlToText('[101, 102]', 'application/json'), '[101, 102]');
});

test('buildMinimalPdfBuffer creates a valid multi-line PDF document buffer', () => {
  const buf = buildMinimalPdfBuffer('Hacker News Top 5', '1. First story summary\n2. Second story summary');
  const text = buf.toString('utf8');
  assert.ok(text.startsWith('%PDF-1.4\n'));
  assert.ok(text.includes('/Type /Catalog'));
  assert.ok(text.includes('/BaseFont /Helvetica'));
  assert.ok(text.includes('HACKER NEWS TOP 5'));
  assert.ok(text.includes('1. First story summary'));
  assert.ok(text.trimEnd().endsWith('%%EOF'));
});

test('buildAgentSandboxTools uses lowercase JSON Schema types and includes fetch_url + write_pdf', () => {
  const baseTools = buildAgentSandboxTools({ enableGoogleSearch: false });
  assert.equal(baseTools.length, 6);
  const names = baseTools.map((t) => t.name);
  assert.ok(names.includes('fetch_url'));
  assert.ok(names.includes('write_pdf'));
  assert.ok(names.includes('run_python'));
  for (const t of baseTools) {
    assert.equal(t.type, 'function');
    const params = t.parameters as { type?: string };
    assert.equal(params.type, 'object');
  }

  const withSearch = buildAgentSandboxTools({ enableGoogleSearch: true });
  assert.equal(withSearch.length, 7);
  assert.deepEqual(withSearch[6], { type: 'google_search' });
});

test('extractThoughtText safely pulls text summaries without crashing on empty fields', () => {
  assert.equal(extractThoughtText(null), '');
  assert.equal(extractThoughtText({ type: 'thought', summary: [] }), '');
  assert.equal(
    extractThoughtText({
      type: 'thought',
      summary: [
        { type: 'text', text: 'Plan: write fibonacci.py ' },
        { type: 'other', text: 'ignored' },
        { type: 'text', text: 'and verify output.' },
      ],
    }),
    'Plan: write fibonacci.py and verify output.'
  );
});

test('collectInteractionOutputText combines all model_output steps before falling back', () => {
  const multiStep = [
    { type: 'thought', summary: [{ type: 'text', text: 'Thinking' }] },
    { type: 'model_output', content: [{ type: 'text', text: 'First paragraph.' }] },
    { type: 'function_call', name: 'read_file' },
    { type: 'model_output', content: [{ type: 'text', text: 'Verified file output.' }] },
  ];

  assert.equal(
    collectInteractionOutputText(multiStep, 'Only second step'),
    'First paragraph.\n\nVerified file output.'
  );
  assert.equal(collectInteractionOutputText([], 'Fallback answer'), 'Fallback answer');
});

test('formatInteractionErrorMessage maps rate limits, permissions, and missing keys honestly', () => {
  assert.equal(formatInteractionErrorMessage(new Error('429 RESOURCE_EXHAUSTED')).status, 429);
  assert.equal(formatInteractionErrorMessage(new Error('403 PERMISSION_DENIED')).status, 403);
  assert.equal(formatInteractionErrorMessage(new Error('400 INVALID_ARGUMENT bad field')).status, 400);
  assert.equal(formatInteractionErrorMessage(new Error('GEMINI_API_KEY is not configured')).status, 503);
});
