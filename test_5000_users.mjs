// Comprehensive Feature, Persistence & Multi-Wave 5,000-User Load Test for STOIC
import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const TEST_PORT = Number(process.env.TEST_PORT) || 3099;
const BASE_URL = process.env.TEST_BASE_URL || `http://127.0.0.1:${TEST_PORT}`;
const VIRTUAL_USERS = Number(process.env.VIRTUAL_USERS) || 5000;
const CONCURRENCY = Number(process.env.CONCURRENCY) || 350;
const WAVES = Number(process.env.WAVES) || 3;
const REQUEST_TIMEOUT_MS = Number(process.env.REQUEST_TIMEOUT_MS) || 20000;

const featureResults = [];
let featurePassed = 0;
let featureFailed = 0;

function assertFeature(condition, name, details = '') {
  if (condition) {
    featurePassed++;
    featureResults.push({ name, status: 'PASS', details });
    console.log(`[PASS] ${name}`);
  } else {
    featureFailed++;
    featureResults.push({ name, status: 'FAIL', details });
    console.error(`[FAIL] ${name}${details ? `: ${details}` : ''}`);
  }
}

async function resolveServerPid(port, fallbackPid) {
  try {
    if (process.platform === 'win32') {
      const { stdout } = await execFileAsync('netstat', ['-ano', '-p', 'TCP'], { timeout: 5000 });
      const lines = stdout.split(/\r?\n/);
      for (const line of lines) {
        if (line.includes(`:${port} `) && line.includes('LISTENING')) {
          const parts = line.trim().split(/\s+/);
          const pid = parseInt(parts[parts.length - 1], 10);
          if (Number.isFinite(pid) && pid > 0) return pid;
        }
      }
    } else {
      const { stdout } = await execFileAsync('lsof', [`-tiTCP:${port}`, '-sTCP:LISTEN'], { timeout: 5000 });
      const pid = parseInt(stdout.trim().split(/\r?\n/)[0], 10);
      if (Number.isFinite(pid) && pid > 0) return pid;
    }
  } catch {}
  return fallbackPid;
}

async function getProcessMemoryMB(pid) {
  if (!pid) return null;
  try {
    if (process.platform === 'win32') {
      const { stdout } = await execFileAsync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], {
        timeout: 5000,
      });
      const line = stdout
        .trim()
        .split(/\r?\n/)
        .find((l) => l.includes(`"${pid}"`));
      if (!line) return null;
      // CSV format: "Image Name","PID","Session Name","Session#","Mem Usage"
      const cols = line.split('","');
      const memStr = (cols[4] || '').replace(/[^0-9]/g, '');
      const kb = parseInt(memStr, 10);
      return Number.isFinite(kb) ? Math.round((kb / 1024) * 10) / 10 : null;
    } else {
      const { stdout } = await execFileAsync('ps', ['-o', 'rss=', '-p', String(pid)], { timeout: 5000 });
      const kb = parseInt(stdout.trim(), 10);
      return Number.isFinite(kb) ? Math.round((kb / 1024) * 10) / 10 : null;
    }
  } catch {
    return null;
  }
}

async function fetchWithTiming(url, options = {}) {
  const start = performance.now();
  try {
    const res = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    // Consume body so sockets are released cleanly
    const text = await res.text();
    const durationMs = performance.now() - start;
    return { ok: true, status: res.status, text, headers: res.headers, durationMs };
  } catch (err) {
    const durationMs = performance.now() - start;
    return {
      ok: false,
      status: 0,
      error: `${err?.name || 'Error'}: ${err?.cause?.code || err?.message || err}`,
      durationMs,
    };
  }
}

function parseJsonSafe(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx] * 100) / 100;
}

async function waitForServerReady(url, childRef, maxWaitMs = 30000) {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    if (childRef.crashed) {
      throw new Error(`Server child exited early with code ${childRef.exitCode}`);
    }
    const res = await fetchWithTiming(`${url}/api/health`);
    if (res.ok && res.status === 200) {
      return;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Server did not become ready at ${url}/api/health within ${maxWaitMs}ms`);
}

async function runFeatureSuite() {
  console.log('\n=== PHASE 1: ALL FEATURE ENDPOINTS & EDGE-CASE CHECKS ===\n');

  // 1. Health & Supabase Status
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/health`);
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.status === 'ok', 'GET /api/health', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/supabase/status`);
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.status === 'ok', 'GET /api/supabase/status', `status=${r.status}`);
  }

  // 2. Supabase Notes GET / POST / DELETE
  let createdNoteId = '';
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/supabase/notes`);
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && Array.isArray(j?.notes), 'GET /api/supabase/notes', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/supabase/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'QA Test Note: Brachial Plexus',
        content: 'Roots C5-T1 form trunks, divisions, cords, and terminal branches.',
        category: 'Anatomy',
        system: 'nervous',
      }),
    });
    const j = parseJsonSafe(r.text);
    createdNoteId = j?.note?.id || '';
    assertFeature(r.status === 200 && j?.success === true && Boolean(createdNoteId), 'POST /api/supabase/notes', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/supabase/notes/${encodeURIComponent(createdNoteId || 'nonexistent')}`, {
      method: 'DELETE',
    });
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.success === true, 'DELETE /api/supabase/notes/:id', `status=${r.status}`);
  }

  // 3. Quizzes & Bookmarks
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/supabase/quizzes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: 'Cardiac Physiology', system: 'cardiovascular', score: 8, total_questions: 10, percentage: 80 }),
    });
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.success === true && Boolean(j?.quiz?.id), 'POST /api/supabase/quizzes', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/supabase/quizzes`);
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && Array.isArray(j?.quizzes), 'GET /api/supabase/quizzes', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/supabase/bookmarks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ part_id: 'aorta_arch', part_name: 'Aortic Arch', system: 'cardiovascular' }),
    });
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.success === true && Boolean(j?.bookmark?.id), 'POST /api/supabase/bookmarks', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/supabase/bookmarks`);
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && Array.isArray(j?.bookmarks), 'GET /api/supabase/bookmarks', `status=${r.status}`);
  }

  // 4. Auth & Subscription lifecycle
  const testEmail = 'qa-student@stoic.med';
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/auth/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user: { id: 'qa-usr-1', email: testEmail, name: 'QA Student' } }),
    });
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.success === true && j?.user?.email === testEmail, 'POST /api/auth/session', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/subscription/status?email=${encodeURIComponent(testEmail)}`);
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.success === true, 'GET /api/subscription/status', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/subscription/upgrade`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'qa-usr-1', email: testEmail, tier: 'pro', billingCycle: 'yearly' }),
    });
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.success === true && j?.subscription?.isPro === true, 'POST /api/subscription/upgrade', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/subscription/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'qa-usr-1', email: testEmail }),
    });
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.success === true, 'POST /api/subscription/cancel', `status=${r.status}`);
  }

  // 5. Adaptive KI Endpoints
  let adaptiveResourceId = '';
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/adaptive/resources`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: 'qa-usr-1',
        topic: 'Cardiac Hemodynamics',
        content: 'The Frank-Starling mechanism states that stroke volume increases with end-diastolic volume. Left ventricular preload stretches sarcomeres for optimal actin-myosin overlap.',
      }),
    });
    const j = parseJsonSafe(r.text);
    adaptiveResourceId = j?.resourceId || '';
    assertFeature(r.status === 200 && j?.success === true && Boolean(adaptiveResourceId), 'POST /api/adaptive/resources', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/adaptive/resources/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resourceId: adaptiveResourceId }),
    });
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.success === true && j?.approved === true, 'POST /api/adaptive/resources/approve', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/adaptive/resources?userId=qa-usr-1`);
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.success === true && Array.isArray(j?.resources), 'GET /api/adaptive/resources', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/adaptive/retrieve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'qa-usr-1', topic: 'Cardiac Hemodynamics', query: 'Frank-Starling stroke volume', limit: 3 }),
    });
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.success === true && Array.isArray(j?.chunks), 'POST /api/adaptive/retrieve', `status=${r.status}, keys=${Object.keys(j || {}).join(',')}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/adaptive/learning-plan?userId=qa-usr-1&topic=${encodeURIComponent('Cardiac Hemodynamics')}`);
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.success === true && Boolean(j?.learningPlan), 'GET /api/adaptive/learning-plan', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/adaptive/record-answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'qa-usr-1', topic: 'Cardiac Hemodynamics', correct: true }),
    });
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.success === true && Boolean(j?.learningPlan), 'POST /api/adaptive/record-answer', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/adaptive/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: 'qa-usr-1', topic: 'Cardiac Hemodynamics', question: 'How does preload affect stroke volume?', mode: 'tutor' }),
    });
    const j = parseJsonSafe(r.text);
    const valid = r.status === 200 && ((j?.success === true && Boolean(j?.result)) || j?.status === 'needs_resources');
    assertFeature(valid, 'POST /api/adaptive/generate (tutor)', `status=${r.status}, body=${r.text.slice(0, 140)}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/adaptive/anatomy-labels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        resourceId: adaptiveResourceId,
        modelId: 'skeletal',
        meshName: 'Femur_L',
        label: 'Left Femur',
        description: 'Longest weight-bearing bone of the lower extremity.',
      }),
    });
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.success === true, 'POST /api/adaptive/anatomy-labels', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/adaptive/anatomy-labels?userId=qa-usr-1&modelId=skeletal`);
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.success === true && Array.isArray(j?.labels), 'GET /api/adaptive/anatomy-labels', `status=${r.status}`);
  }

  // 6. Gemini Endpoints (with local deterministic fallback)
  const sampleMaterial = 'The Frank-Starling law states that stroke volume of the left ventricle increases as end-diastolic volume rises due to optimal sarcomere stretch. Type II pneumocytes secrete pulmonary surfactant to decrease alveolar surface tension according to Laplace law.';
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/gemini/tutor`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ material: sampleMaterial, question: 'Explain Frank-Starling', mode: 'first_principles' }),
    });
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && typeof j?.result === 'string' && j.result.length > 20, 'POST /api/gemini/tutor', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/gemini/tutor/qa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ material: sampleMaterial, question: 'What do Type II pneumocytes secrete?' }),
    });
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && typeof j?.answer === 'string' && j.answer.length > 10, 'POST /api/gemini/tutor/qa', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/gemini/mcq`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ material: sampleMaterial, count: 3, level: 'clinical', systemName: 'Cardiovascular' }),
    });
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && Array.isArray(j?.questions) && j.questions.length > 0, 'POST /api/gemini/mcq', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/gemini/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'Explain preload vs afterload' }], contextSystem: 'cardiovascular' }),
    });
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && typeof j?.reply === 'string' && j.reply.length > 20, 'POST /api/gemini/chat', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/gemini/video-generation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ material: sampleMaterial, topic: 'Cardiac Preload', model: 'cogvideox-5b' }),
    });
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.success === true && Array.isArray(j?.storyboard?.scenes), 'POST /api/gemini/video-generation', `status=${r.status}`);
  }

  // 7. Models, Literature, Agent, Z-Anatomy
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/video/models`);
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && Array.isArray(j?.models) && j.models.length > 0, 'GET /api/video/models', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/tts/models`);
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && Array.isArray(j?.models) && j.models.length > 0, 'GET /api/tts/models', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/literature/search?q=cardiac&pageSize=3`);
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && Array.isArray(j?.results) && j.results.length > 0, 'GET /api/literature/search', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/agent/status`);
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && j?.status === 'active' && typeof j?.healthScore === 'number', 'GET /api/agent/status', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/z-anatomy/files`);
    const j = parseJsonSafe(r.text);
    assertFeature(r.status === 200 && Array.isArray(j?.files) && j.files.length >= 8, 'GET /api/z-anatomy/files', `status=${r.status}`);
  }

  // 8. Static Assets (HEAD, byte-Range 206, and GET checks)
  for (const staticPath of [
    '/models/female/anatomy-female.glb',
    '/models/skeletal.glb',
    '/models/muscular.glb',
    '/draco/draco_decoder.wasm',
    '/data/ta2_dictionary.json',
  ]) {
    const r = await fetchWithTiming(`${BASE_URL}${staticPath}`, { method: 'HEAD' });
    assertFeature(r.status === 200, `HEAD ${staticPath}`, `status=${r.status}`);
  }

  for (const glbPath of ['/models/female/anatomy-female.glb', '/models/skeletal.glb']) {
    const r = await fetchWithTiming(`${BASE_URL}${glbPath}`, {
      method: 'GET',
      headers: { Range: 'bytes=0-65535' },
    });
    assertFeature(
      r.status === 206 && Boolean(r.headers?.get('content-range')),
      `Range GET ${glbPath} returns 206 Partial Content`,
      `status=${r.status}, range=${r.headers?.get('content-range')}`
    );
  }

  // 9. Malformed JSON, Invalid Input & Oversized (>1MB) Payload Stress
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/supabase/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"title": "broken',
    });
    assertFeature(r.status === 400, 'Malformed JSON POST /api/supabase/notes returns 400 (no 500)', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/gemini/tutor/qa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '[bad json',
    });
    assertFeature(r.status === 400, 'Malformed JSON POST /api/gemini/tutor/qa returns 400 (no 500)', `status=${r.status}`);
  }
  {
    const oversizedPayload = JSON.stringify({ title: 'Huge Note', content: 'A'.repeat(1_200_000) });
    const r = await fetchWithTiming(`${BASE_URL}/api/supabase/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: oversizedPayload,
    });
    assertFeature(r.status === 413, 'Oversized (>1MB) POST /api/supabase/notes returns 413 Payload Too Large', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/supabase/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: 'Missing title' }),
    });
    assertFeature(r.status === 400, 'Invalid input POST /api/supabase/notes missing title -> 400', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/adaptive/record-answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: 'Cardiac', correct: 'not-a-boolean' }),
    });
    assertFeature(r.status === 400, 'Invalid input POST /api/adaptive/record-answer -> 400', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/adaptive/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ topic: 'Cardiac', question: 'Test?', mode: 'invalid-mode' }),
    });
    assertFeature(r.status === 400, 'Invalid input POST /api/adaptive/generate -> 400', `status=${r.status}`);
  }
  {
    const r = await fetchWithTiming(`${BASE_URL}/api/gemini/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [] }),
    });
    assertFeature(r.status === 400, 'Invalid input POST /api/gemini/chat -> 400', `status=${r.status}`);
  }

  // 10. Verify Single-IP 429 Rate Limit & Retry-After Enforcement
  {
    const fixedIp = '198.51.100.77';
    let got429 = false;
    let hasRetryAfter = false;
    const burst = await Promise.all(
      Array.from({ length: 135 }, () =>
        fetchWithTiming(`${BASE_URL}/api/gemini/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': fixedIp },
          body: JSON.stringify({ messages: [{ role: 'user', content: 'Rate check' }] }),
        })
      )
    );
    for (const r of burst) {
      if (r.status === 429) {
        got429 = true;
        if (r.headers?.get('retry-after')) hasRetryAfter = true;
      }
    }
    assertFeature(
      got429 && hasRetryAfter,
      'Single-IP AI burst triggers 429 with Retry-After header',
      `got429=${got429}, hasRetryAfter=${hasRetryAfter}`
    );
  }
}

function buildVirtualUserRequest(userIndex, waveNumber) {
  const uid = `w${waveNumber}-usr-${userIndex}`;
  const email = `w${waveNumber}-usr-${userIndex}@stoic.med`;
  // Spread across 5,000 distinct virtual student IPs so single-IP 429 limits don't mask per-route failures
  const o2 = (userIndex >> 16) & 255;
  const o3 = (userIndex >> 8) & 255;
  const o4 = (userIndex % 250) + 1;
  const studentIp = `10.${o2}.${o3}.${o4}`;
  const baseHeaders = {
    'X-Forwarded-For': studentIp,
    Authorization: `Bearer stoic-load-w${waveNumber}-u${userIndex}`,
  };
  const bucket = userIndex % 22;

  switch (bucket) {
    case 0:
      return {
        label: 'health',
        expected: [200],
        url: `${BASE_URL}/api/health`,
        options: { method: 'GET', headers: baseHeaders },
      };
    case 1:
      return {
        label: 'auth-session',
        expected: [200],
        url: `${BASE_URL}/api/auth/session`,
        options: {
          method: 'POST',
          headers: { ...baseHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ user: { id: uid, email, name: `Student ${userIndex}` } }),
        },
      };
    case 2:
      return {
        label: 'subscription-upgrade',
        expected: [200],
        url: `${BASE_URL}/api/subscription/upgrade`,
        options: {
          method: 'POST',
          headers: { ...baseHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: uid, email, tier: 'pro', billingCycle: 'monthly' }),
        },
      };
    case 3:
      return {
        label: 'subscription-status',
        expected: [200],
        url: `${BASE_URL}/api/subscription/status?email=${encodeURIComponent(email)}`,
        options: { method: 'GET', headers: baseHeaders },
      };
    case 4:
      return {
        label: 'notes-post',
        expected: [200],
        url: `${BASE_URL}/api/supabase/notes`,
        options: {
          method: 'POST',
          headers: { ...baseHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: `Wave ${waveNumber} Note ${userIndex}`,
            content: 'Aortic arch branches: brachiocephalic, left common carotid, left subclavian.',
            system: 'cardiovascular',
          }),
        },
      };
    case 5:
      return {
        label: 'notes-get',
        expected: [200],
        url: `${BASE_URL}/api/supabase/notes`,
        options: { method: 'GET', headers: baseHeaders },
      };
    case 6:
      return {
        label: 'quizzes-post',
        expected: [200],
        url: `${BASE_URL}/api/supabase/quizzes`,
        options: {
          method: 'POST',
          headers: { ...baseHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ topic: 'Thorax', system: 'skeletal', score: 9, total_questions: 10, percentage: 90 }),
        },
      };
    case 7:
      return {
        label: 'bookmarks-post',
        expected: [200],
        url: `${BASE_URL}/api/supabase/bookmarks`,
        options: {
          method: 'POST',
          headers: { ...baseHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ part_id: `part_${userIndex % 50}`, part_name: 'Sternum', system: 'skeletal' }),
        },
      };
    case 8:
      return {
        label: 'adaptive-learning-plan',
        expected: [200],
        url: `${BASE_URL}/api/adaptive/learning-plan?userId=${uid}&topic=${encodeURIComponent('Cardiac Hemodynamics')}`,
        options: { method: 'GET', headers: baseHeaders },
      };
    case 9:
      return {
        label: 'adaptive-record-answer',
        expected: [200],
        url: `${BASE_URL}/api/adaptive/record-answer`,
        options: {
          method: 'POST',
          headers: { ...baseHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: uid, topic: 'Cardiac Hemodynamics', correct: userIndex % 2 === 0 }),
        },
      };
    case 10:
      return {
        label: 'adaptive-retrieve',
        expected: [200],
        url: `${BASE_URL}/api/adaptive/retrieve`,
        options: {
          method: 'POST',
          headers: { ...baseHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: uid, topic: 'Cardiac Hemodynamics', query: 'Frank-Starling', limit: 3 }),
        },
      };
    case 11:
      return {
        label: 'adaptive-generate',
        expected: [200, 429, 503],
        url: `${BASE_URL}/api/adaptive/generate`,
        options: {
          method: 'POST',
          headers: { ...baseHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: uid, topic: 'Cardiac Hemodynamics', question: 'What increases stroke volume?', mode: 'tutor' }),
        },
      };
    case 12: {
      // Mix cached vs uncached tutor prompts
      const promptNote =
        userIndex % 4 === 0
          ? 'Stroke volume increases with preload via sarcomere stretch.'
          : `Unique physiology vignette ${waveNumber}-${userIndex}: Poiseuille resistance varies inversely with radius^4.`;
      return {
        label: 'gemini-tutor',
        expected: [200, 429, 503],
        url: `${BASE_URL}/api/gemini/tutor`,
        options: {
          method: 'POST',
          headers: { ...baseHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ material: promptNote, mode: 'simple' }),
        },
      };
    }
    case 13: {
      const mcqMaterial =
        userIndex % 4 === 0
          ? 'The diaphragm is innervated by the phrenic nerve (C3, C4, C5).'
          : `Unique anatomy vignette ${waveNumber}-${userIndex}: Median nerve compression in carpal tunnel causes thenar atrophy.`;
      return {
        label: 'gemini-mcq',
        expected: [200, 429, 503],
        url: `${BASE_URL}/api/gemini/mcq`,
        options: {
          method: 'POST',
          headers: { ...baseHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ material: mcqMaterial, count: 2 }),
        },
      };
    }
    case 14:
      return {
        label: 'gemini-chat',
        expected: [200, 429, 503],
        url: `${BASE_URL}/api/gemini/chat`,
        options: {
          method: 'POST',
          headers: { ...baseHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: [{ role: 'user', content: `Innervation check ${userIndex % 10}` }] }),
        },
      };
    case 15: {
      // Cached query ('cardiac') vs uncached curated fallback query
      const q = userIndex % 2 === 0 ? 'cardiac' : `femoral_topic_${userIndex % 25}`;
      return {
        label: 'literature-search',
        expected: [200, 429, 503],
        url: `${BASE_URL}/api/literature/search?q=${encodeURIComponent(q)}&pageSize=3`,
        options: { method: 'GET', headers: baseHeaders },
      };
    }
    case 16:
      return {
        label: 'agent-status',
        expected: [200, 429, 503],
        url: `${BASE_URL}/api/agent/status`,
        options: { method: 'GET', headers: baseHeaders },
      };
    case 17:
      return {
        label: 'static-models-range-head',
        expected: [200, 206],
        url:
          userIndex % 3 === 0
            ? `${BASE_URL}/models/skeletal.glb`
            : userIndex % 3 === 1
            ? `${BASE_URL}/models/muscular.glb`
            : `${BASE_URL}/models/female/anatomy-female.glb`,
        options:
          userIndex % 2 === 0
            ? { method: 'HEAD', headers: baseHeaders }
            : { method: 'GET', headers: { ...baseHeaders, Range: 'bytes=0-16383' } },
      };
    case 18:
      return {
        label: 'static-draco-ta2-get-head',
        expected: [200],
        url: userIndex % 2 === 0 ? `${BASE_URL}/draco/draco_decoder.wasm` : `${BASE_URL}/data/ta2_dictionary.json`,
        options: { method: userIndex % 10 === 0 ? 'GET' : 'HEAD', headers: baseHeaders },
      };
    case 19:
      return {
        label: 'malformed-json-stress',
        expected: [400],
        url: `${BASE_URL}/api/supabase/notes`,
        options: {
          method: 'POST',
          headers: { ...baseHeaders, 'Content-Type': 'application/json' },
          body: '{"bad": ',
        },
      };
    case 20:
      return {
        label: 'oversized-payload-stress',
        expected: [413],
        url: `${BASE_URL}/api/supabase/notes`,
        options: {
          method: 'POST',
          headers: { ...baseHeaders, 'Content-Type': 'application/json' },
          body: `{"title":"oversized","content":"${'X'.repeat(1_100_000)}"}`,
        },
      };
    case 21:
    default:
      return {
        label: 'tutor-qa-cached-or-uncached',
        expected: [200, 429, 503],
        url: `${BASE_URL}/api/gemini/tutor/qa`,
        options: {
          method: 'POST',
          headers: { ...baseHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            material: 'The phrenic nerve originates from C3, C4, and C5 spinal roots and innervates the diaphragm.',
            question: 'Which nerve roots form the phrenic nerve?',
          }),
        },
      };
  }
}

async function runLoadStorm(serverPid, waveNumber) {
  console.log(`\n=== WAVE ${waveNumber}/${WAVES}: ${VIRTUAL_USERS}-USER CONCURRENT STORM (CONCURRENCY=${CONCURRENCY}) ===\n`);

  const statusCounts = new Map();
  const errorCounts = new Map();
  const routeStats = new Map();
  const latencies = [];
  let unexpectedStatuses = 0;
  let networkErrors = 0;
  let server500s = 0;
  let completed = 0;

  const rssBeforeMB = await getProcessMemoryMB(serverPid);
  let rssMidMB = null;
  let peakRssMB = rssBeforeMB || 0;

  const stormStart = performance.now();
  let nextUser = 0;

  async function worker() {
    while (true) {
      const idx = nextUser++;
      if (idx >= VIRTUAL_USERS) break;

      const reqSpec = buildVirtualUserRequest(idx, waveNumber);
      const res = await fetchWithTiming(reqSpec.url, reqSpec.options);
      latencies.push(res.durationMs);

      const stat = routeStats.get(reqSpec.label) || { count: 0, maxMs: 0, non2xx: 0 };
      stat.count++;
      if (res.durationMs > stat.maxMs) stat.maxMs = Math.round(res.durationMs * 10) / 10;

      if (!res.ok) {
        networkErrors++;
        stat.non2xx++;
        errorCounts.set(res.error, (errorCounts.get(res.error) || 0) + 1);
      } else {
        statusCounts.set(res.status, (statusCounts.get(res.status) || 0) + 1);
        if (res.status >= 400) stat.non2xx++;
        if (res.status >= 500 && res.status !== 503) {
          server500s++;
        }
        if (!reqSpec.expected.includes(res.status)) {
          unexpectedStatuses++;
        }
      }
      routeStats.set(reqSpec.label, stat);

      completed++;
      if (completed === Math.floor(VIRTUAL_USERS / 2)) {
        rssMidMB = await getProcessMemoryMB(serverPid);
        if (rssMidMB && rssMidMB > peakRssMB) peakRssMB = rssMidMB;
      }
      if (completed % 1000 === 0) {
        const elapsedSec = ((performance.now() - stormStart) / 1000).toFixed(1);
        console.log(`Wave ${waveNumber} Progress: ${completed}/${VIRTUAL_USERS} virtual users (${elapsedSec}s)`);
      }
    }
  }

  const workers = Array.from({ length: CONCURRENCY }, () => worker());
  await Promise.all(workers);

  const stormElapsedMs = performance.now() - stormStart;
  const rssAfterMB = await getProcessMemoryMB(serverPid);
  if (rssAfterMB && rssAfterMB > peakRssMB) peakRssMB = rssAfterMB;

  await new Promise((r) => setTimeout(r, 800));
  const rssSettledMB = await getProcessMemoryMB(serverPid);
  if (rssSettledMB && rssSettledMB > peakRssMB) peakRssMB = rssSettledMB;

  latencies.sort((a, b) => a - b);
  const sumLat = latencies.reduce((a, b) => a + b, 0);

  return {
    wave: waveNumber,
    totalUsers: VIRTUAL_USERS,
    concurrency: CONCURRENCY,
    elapsedSec: Math.round((stormElapsedMs / 1000) * 100) / 100,
    rps: Math.round((VIRTUAL_USERS / (stormElapsedMs / 1000)) * 10) / 10,
    statusCounts: Object.fromEntries(statusCounts),
    errorCounts: Object.fromEntries(errorCounts),
    networkErrors,
    server500s,
    unexpectedStatuses,
    latencyMs: {
      min: Math.round((latencies[0] || 0) * 100) / 100,
      avg: latencies.length ? Math.round((sumLat / latencies.length) * 100) / 100 : 0,
      p50: percentile(latencies, 50),
      p95: percentile(latencies, 95),
      p99: percentile(latencies, 99),
      max: Math.round((latencies[latencies.length - 1] || 0) * 100) / 100,
    },
    memoryMB: {
      beforeStorm: rssBeforeMB,
      midStorm: rssMidMB,
      afterStorm: rssAfterMB,
      settled: rssSettledMB,
      peak: peakRssMB || null,
    },
    slowestRoutes: Array.from(routeStats.entries())
      .sort((a, b) => b[1].maxMs - a[1].maxMs)
      .slice(0, 5)
      .map(([route, s]) => ({ route, ...s })),
  };
}

async function runSupabaseTimeoutAndSqliteAudit() {
  console.log('\n=== PHASE 3: SUPABASE HANG/TIMEOUT FAILOVER & SQLITE PERSISTENCE AUDIT ===\n');
  const openSockets = new Set();
  const blackholeServer = net.createServer((socket) => {
    openSockets.add(socket);
    socket.on('close', () => openSockets.delete(socket));
    // Intentionally never respond so Supabase fetch hits timeout
  });

  await new Promise((resolve) => blackholeServer.listen(0, '127.0.0.1', resolve));
  const stallPort = blackholeServer.address().port;
  const dbCheckPort = TEST_PORT + 1;
  const timeoutTempDb = path.join(os.tmpdir(), `stoic-timeout-audit-${Date.now()}.db`);
  const compiledServer = path.join(process.cwd(), 'dist', 'server.mjs');
  const spawnArgs = fs.existsSync(compiledServer)
    ? [compiledServer]
    : [path.join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs'), 'server.ts'];

  const childState = { crashed: false, exitCode: null };
  const serverChild = spawn(process.execPath, spawnArgs, {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(dbCheckPort),
      NODE_ENV: 'production',
      LEARNING_DB: timeoutTempDb,
      GEMINI_API_KEY: '',
      SUPABASE_URL: `http://127.0.0.1:${stallPort}`,
      SUPABASE_ANON_KEY: 'test-configured-non-placeholder-key',
      SUPABASE_TIMEOUT_MS: '1000',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  serverChild.on('exit', (code) => {
    childState.exitCode = code;
    if (code !== null && code !== 0) childState.crashed = true;
  });

  const auditResults = [];
  try {
    await waitForServerReady(`http://127.0.0.1:${dbCheckPort}`, childState, 20000);
    const checks = [
      { name: 'GET /api/supabase/status on hanging DB', path: '/api/supabase/status', method: 'GET' },
      { name: 'GET /api/supabase/notes on hanging DB', path: '/api/supabase/notes', method: 'GET' },
      {
        name: 'POST /api/supabase/notes fallback on hanging DB',
        path: '/api/supabase/notes',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: 'Timeout Resilience Note', content: 'Verify fallback' }),
      },
      { name: 'GET /api/supabase/quizzes fallback on hanging DB', path: '/api/supabase/quizzes', method: 'GET' },
      { name: 'GET /api/subscription/status fallback on hanging DB', path: '/api/subscription/status?email=test@stoic.med', method: 'GET' },
    ];

    for (const c of checks) {
      const r = await fetchWithTiming(`http://127.0.0.1:${dbCheckPort}${c.path}`, {
        method: c.method,
        headers: c.headers,
        body: c.body,
      });
      const passed = r.status === 200 && r.durationMs < 3500;
      assertFeature(passed, c.name, `status=${r.status}, duration=${Math.round(r.durationMs)}ms`);
      auditResults.push({ name: c.name, status: r.status, durationMs: Math.round(r.durationMs) });
    }
  } finally {
    if (serverChild.exitCode === null) {
      serverChild.kill('SIGTERM');
      await new Promise((r) => setTimeout(r, 200));
      if (serverChild.exitCode === null) serverChild.kill('SIGKILL');
    }
    for (const sock of openSockets) sock.destroy();
    await new Promise((r) => blackholeServer.close(r));
    try {
      if (fs.existsSync(timeoutTempDb)) fs.unlinkSync(timeoutTempDb);
    } catch {}
  }

  return auditResults;
}

async function main() {
  const manageServer = !process.env.TEST_BASE_URL;
  let serverChild = null;
  const childState = { crashed: false, exitCode: null };
  const tempDbPath = path.join(os.tmpdir(), `stoic-qa-${Date.now()}.db`);

  try {
    if (manageServer) {
      const compiledServer = path.join(process.cwd(), 'dist', 'server.mjs');
      const hasCompiledServer = fs.existsSync(compiledServer);
      const tsxCli = path.join(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
      const hasDist = fs.existsSync(path.join(process.cwd(), 'dist', 'index.html'));
      const serverMode = hasCompiledServer ? 'production (dist/server.mjs)' : (hasDist ? 'production (tsx)' : 'development');
      console.log(`Spawning isolated STOIC server on port ${TEST_PORT} (${serverMode})...`);

      const spawnArgs = hasCompiledServer ? [compiledServer] : [tsxCli, 'server.ts'];
      serverChild = spawn(process.execPath, spawnArgs, {
        cwd: process.cwd(),
        env: {
          ...process.env,
          PORT: String(TEST_PORT),
          NODE_ENV: hasDist ? 'production' : 'development',
          LEARNING_DB: tempDbPath,
          // Avoid burning external paid APIs during 5,000-user load storm
          GEMINI_API_KEY: process.env.LOAD_TEST_USE_REAL_KEYS ? process.env.GEMINI_API_KEY : '',
          SUPABASE_ANON_KEY: process.env.LOAD_TEST_USE_REAL_KEYS ? process.env.SUPABASE_ANON_KEY : 'placeholder',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      serverChild.stdout.on('data', (chunk) => {
        const line = chunk.toString();
        if (line.includes('running on')) {
          console.log(`[Server] ${line.trim()}`);
        }
      });
      serverChild.stderr.on('data', (chunk) => {
        const text = chunk.toString().trim();
        if (text) console.error(`[Server stderr] ${text.slice(0, 300)}`);
      });
      serverChild.on('exit', (code) => {
        childState.exitCode = code;
        if (code !== null && code !== 0) {
          childState.crashed = true;
        }
      });

      await waitForServerReady(BASE_URL, childState, 30000);
    }

    const pid = await resolveServerPid(TEST_PORT, serverChild?.pid || null);
    const rssInitialMB = await getProcessMemoryMB(pid);

    await runFeatureSuite();

    const waves = [];
    for (let w = 1; w <= WAVES; w++) {
      waves.push(await runLoadStorm(pid, w));
    }

    // Post-storm liveness check
    const postHealth = await fetchWithTiming(`${BASE_URL}/api/health`);
    const postHealthJson = parseJsonSafe(postHealth.text);
    const serverAliveAfterStorm =
      !childState.crashed &&
      (serverChild ? serverChild.exitCode === null : true) &&
      postHealth.status === 200 &&
      postHealthJson?.status === 'ok';

    const peakAcrossWaves = Math.max(...waves.map((w) => w.memoryMB.peak || 0));
    const memoryBounded = peakAcrossWaves < 250;
    const wave1Settled = waves[0]?.memoryMB?.settled;
    const waveLastSettled = waves[waves.length - 1]?.memoryMB?.settled;
    const rssGrowthAfterWave1 =
      typeof wave1Settled === 'number' && typeof waveLastSettled === 'number'
        ? Math.round((waveLastSettled - wave1Settled) * 10) / 10
        : null;
    const noMemoryLeakAcrossWaves = rssGrowthAfterWave1 === null || rssGrowthAfterWave1 <= 64;

    const supabaseTimeoutAudit = await runSupabaseTimeoutAndSqliteAudit();
    const localSqliteExistsInRoot = fs.existsSync(path.join(process.cwd(), 'learning.db'));
    const tempSqliteTouched = fs.existsSync(tempDbPath);

    const totalNetworkErrors = waves.reduce((s, w) => s + w.networkErrors, 0);
    const totalServer500s = waves.reduce((s, w) => s + w.server500s, 0);
    const totalUnexpectedStatuses = waves.reduce((s, w) => s + w.unexpectedStatuses, 0);

    console.log('\n=== MULTI-WAVE LOAD & PERSISTENCE READINESS SUMMARY ===');
    console.log(JSON.stringify({
      featureTests: { total: featurePassed + featureFailed, passed: featurePassed, failed: featureFailed },
      serverMemoryInitialMB: rssInitialMB,
      waves,
      peakAcrossWavesMB: peakAcrossWaves,
      rssGrowthWave1ToLastMB: rssGrowthAfterWave1,
      memoryBounded,
      noMemoryLeakAcrossWaves,
      serverAliveAfterStorm,
      persistenceAudit: {
        localSqliteExistsInRoot,
        tempSqliteTouchedByAdaptivePython: tempSqliteTouched,
        supabaseTimeoutAudit,
      },
    }, null, 2));

    const allPassed =
      featureFailed === 0 &&
      serverAliveAfterStorm &&
      totalNetworkErrors === 0 &&
      totalServer500s === 0 &&
      totalUnexpectedStatuses === 0 &&
      memoryBounded &&
      noMemoryLeakAcrossWaves;

    if (!allPassed) {
      console.error('\n[FAIL] Readiness assertions did not all pass.');
      process.exitCode = 1;
    } else {
      console.log('\n[PASS] All feature tests, Supabase timeout failover, and multi-wave 5,000-user load assertions passed!');
    }
  } finally {
    if (serverChild && serverChild.exitCode === null) {
      serverChild.kill('SIGTERM');
      await new Promise((r) => setTimeout(r, 300));
      if (serverChild.exitCode === null) {
        serverChild.kill('SIGKILL');
      }
    }
    try {
      if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
      if (fs.existsSync(`${tempDbPath}-wal`)) fs.unlinkSync(`${tempDbPath}-wal`);
      if (fs.existsSync(`${tempDbPath}-shm`)) fs.unlinkSync(`${tempDbPath}-shm`);
    } catch {}
  }
}

main().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
