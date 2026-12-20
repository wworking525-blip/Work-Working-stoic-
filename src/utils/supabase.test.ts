import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';

if (typeof (globalThis as any).WebSocket === 'undefined') {
  (globalThis as any).WebSocket = WebSocket;
}

import {
  checkSupabaseStatus,
  saveSupabaseNote,
  fetchSupabaseNotes,
  deleteSupabaseNote,
  recordSupabaseQuiz,
  fetchSupabaseQuizzes,
  saveSupabaseBookmark,
  fetchSupabaseBookmarks,
} from './supabase.ts';

test('checkSupabaseStatus returns valid status object with fallback mode', async () => {
  const status = await checkSupabaseStatus();
  assert.ok(status);
  assert.equal(typeof status.url, 'string');
  assert.equal(status.mode === 'cloud' || status.mode === 'local_fallback', true);
});

test('saveSupabaseNote stores note and retrieves it via fetchSupabaseNotes', async () => {
  const testNote = await saveSupabaseNote({
    title: 'Biomechanical Levers of Human Skeleton',
    content: 'First-class levers: fulcrum between effort and load (e.g., atlanto-occipital joint).',
    category: 'Anatomy',
    system: 'skeletal',
    tags: ['Levers', 'Biomechanics', 'C1'],
  });

  assert.ok(testNote.id);
  assert.equal(testNote.title, 'Biomechanical Levers of Human Skeleton');
  assert.equal(testNote.system, 'skeletal');

  const notes = await fetchSupabaseNotes();
  assert.equal(Array.isArray(notes), true);
  const found = notes.find((n) => n.id === testNote.id);
  assert.ok(found);
  assert.equal(found.title, 'Biomechanical Levers of Human Skeleton');

  // Clean up
  await deleteSupabaseNote(testNote.id);
  const afterDelete = await fetchSupabaseNotes();
  assert.equal(afterDelete.some((n) => n.id === testNote.id), false);
});

test('recordSupabaseQuiz saves quiz attempt with score and percentage', async () => {
  const record = await recordSupabaseQuiz({
    topic: 'USMLE Step 1 Skeletal Pathology',
    system: 'skeletal',
    score: 9,
    total_questions: 10,
    percentage: 90,
  });

  assert.ok(record.id);
  assert.equal(record.score, 9);
  assert.equal(record.percentage, 90);
  assert.equal(record.system, 'skeletal');

  const allQuizzes = await fetchSupabaseQuizzes();
  assert.equal(Array.isArray(allQuizzes), true);
});

test('saveSupabaseBookmark saves anatomical structure bookmark', async () => {
  const bm = await saveSupabaseBookmark({
    part_id: 'femur_l',
    part_name: 'Femur (Left)',
    system: 'skeletal',
    notes: 'Longest bone in human body, high risk for avascular necrosis of femoral head.',
  });

  assert.ok(bm.id);
  assert.equal(bm.part_name, 'Femur (Left)');

  const bookmarks = await fetchSupabaseBookmarks();
  assert.equal(Array.isArray(bookmarks), true);
});
