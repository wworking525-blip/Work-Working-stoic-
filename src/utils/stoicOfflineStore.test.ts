import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveEffectiveTier,
  canPerformNoteToMcqUpload,
  mergeQuestionBanks,
  computeTopicDifficultyRanking,
  buildRazorpayCheckoutUrl,
  FREE_DAILY_UPLOAD_LIMIT,
  type StoicProfile,
  type SharedQuestionRow,
} from './stoicOfflineStore.ts';

test('resolveEffectiveTier preserves offline Pro access until expiry and downgrades after expiry', () => {
  const now = Date.parse('2026-12-05T12:00:00Z');

  const activePro: StoicProfile = {
    id: 'u1',
    email: 'student@rguhs.edu',
    year_of_study: '1st Year',
    subscription_tier: '1st_year_pro',
    subscription_expires_at: '2026-12-30T00:00:00Z',
    cachedAt: '2026-12-01T00:00:00Z',
  };
  assert.equal(resolveEffectiveTier(activePro, now), '1st_year_pro');

  const expiredPro: StoicProfile = {
    ...activePro,
    subscription_tier: 'all_access',
    subscription_expires_at: '2026-11-30T00:00:00Z',
  };
  assert.equal(resolveEffectiveTier(expiredPro, now), 'free');

  const freeUser: StoicProfile = {
    ...activePro,
    subscription_tier: 'free',
    subscription_expires_at: null,
  };
  assert.equal(resolveEffectiveTier(freeUser, now), 'free');
});

test('canPerformNoteToMcqUpload enforces 2/day free limit and resets on a new day', () => {
  const today = '2026-12-05';
  assert.equal(FREE_DAILY_UPLOAD_LIMIT, 2);

  const check0 = canPerformNoteToMcqUpload('free', { dateKey: today, count: 0 }, today);
  assert.equal(check0.allowed, true);
  assert.equal(check0.remaining, 2);

  const check2 = canPerformNoteToMcqUpload('free', { dateKey: today, count: 2 }, today);
  assert.equal(check2.allowed, false);
  assert.equal(check2.remaining, 0);

  const nextDay = canPerformNoteToMcqUpload('free', { dateKey: '2026-12-04', count: 2 }, today);
  assert.equal(nextDay.allowed, true);
  assert.equal(nextDay.remaining, 2);

  const proCheck = canPerformNoteToMcqUpload('all_access', { dateKey: today, count: 99 }, today);
  assert.equal(proCheck.allowed, true);
  assert.equal(proCheck.remaining, 'unlimited');
});

test('mergeQuestionBanks deduplicates by normalized question text and keeps highest attempt counts', () => {
  const q1: SharedQuestionRow = {
    id: 'local-1',
    year_tag: '1st Year',
    subject: 'Anatomy',
    question_text: 'Which nerve innervates the deltoid muscle?',
    options: ['Axillary', 'Radial', 'Median', 'Ulnar'],
    correct_index: 0,
    explanation: 'Axillary nerve (C5-C6) supplies deltoid and teres minor.',
    times_attempted: 3,
    times_wrong: 1,
  };
  const q1Dup: SharedQuestionRow = {
    ...q1,
    id: 'remote-1',
    question_text: 'which nerve innervates the deltoid muscle',
    times_attempted: 10,
    times_wrong: 4,
    synced: true,
  };

  const merged = mergeQuestionBanks([q1], [q1Dup]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].times_attempted, 10);
  assert.equal(merged[0].times_wrong, 4);
  assert.equal(merged[0].synced, true);
});

test('computeTopicDifficultyRanking orders subjects by highest error rate', () => {
  const ranking = computeTopicDifficultyRanking(
    [
      {
        id: '1',
        year_tag: '1st Year',
        subject: 'Neuroanatomy',
        question_text: 'Q1',
        options: ['A', 'B', 'C', 'D'],
        correct_index: 0,
        explanation: '',
        times_attempted: 10,
        times_wrong: 8,
      },
      {
        id: '2',
        year_tag: '1st Year',
        subject: 'Osteology',
        question_text: 'Q2',
        options: ['A', 'B', 'C', 'D'],
        correct_index: 0,
        explanation: '',
        times_attempted: 10,
        times_wrong: 2,
      },
    ],
    {}
  );

  assert.equal(ranking[0].subject, 'Neuroanatomy');
  assert.equal(ranking[0].difficultyPercent, 80);
  assert.equal(ranking[1].subject, 'Osteology');
  assert.equal(ranking[1].difficultyPercent, 20);
});

test('buildRazorpayCheckoutUrl attaches email prefill and tier note safely and rejects javascript: URLs', () => {
  const url = buildRazorpayCheckoutUrl('https://rzp.io/l/stoic-pro', '1st_year_pro', 'doc@med.edu');
  assert.match(url, /prefill%5Bemail%5D=doc%40med\.edu/);
  assert.match(url, /notes%5Btier%5D=1st_year_pro/);
  assert.equal(buildRazorpayCheckoutUrl('javascript:alert(1)', 'all_access', 'doc@med.edu'), '');
});
