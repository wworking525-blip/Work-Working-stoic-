import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStreakFromDates,
  mergeUserProfiles,
  normalizeInstagramHandle,
} from './cloudSync.ts';
import type { UserProfile } from './userStore.ts';

test('normalizeInstagramHandle cleans @, spaces, and invalid symbols', () => {
  assert.equal(normalizeInstagramHandle('  @@Dr.Alex_99!  '), 'Dr.Alex_99');
  assert.equal(normalizeInstagramHandle('a'.repeat(45)).length, 30);
});

test('computeStreakFromDates handles consecutive days, duplicates, and active streak', () => {
  const result = computeStreakFromDates(
    ['2026-12-18', '2026-12-19', '2026-12-19', '2026-12-20', '2026-12-21'],
    '2026-12-21'
  );
  assert.equal(result.streakDays, 4);
  assert.equal(result.longestStreak, 4);
  assert.equal(result.lastStudyDate, '2026-12-21');
});

test('computeStreakFromDates preserves longestStreak after a missed day', () => {
  const result = computeStreakFromDates(
    ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-18'],
    '2026-12-21'
  );
  assert.equal(result.streakDays, 0);
  assert.equal(result.longestStreak, 3);
  assert.equal(result.lastStudyDate, '2026-12-18');
});

test('mergeUserProfiles never wipes higher progress or existing onboarding answers', () => {
  const local: UserProfile = {
    id: 'u1',
    name: 'Alex',
    email: 'alex@med.edu',
    avatar: '',
    title: 'Supabase Member',
    instagramHandle: 'alex_physio',
    points: 120,
    streakDays: 5,
    longestStreak: 7,
    studyHoursTotal: 10,
    completedQuizzes: 4,
    accuracyRate: 88,
    isAuthenticated: true,
    onboardingAnswers: { goal: 'exam_prep' },
    profileUpdatedAt: '2026-12-21T10:00:00.000Z',
  };

  const merged = mergeUserProfiles(
    local,
    {
      id: 'u1',
      name: 'Alex Chen',
      points: 40,
      streakDays: 2,
      longestStreak: 3,
      onboardingAnswers: { yearOfStudy: '2nd Year' },
      profileUpdatedAt: '2026-12-21T09:00:00.000Z',
    },
    6
  );

  assert.equal(merged.points, 120);
  assert.equal(merged.streakDays, 5);
  assert.equal(merged.longestStreak, 7);
  assert.equal(merged.completedQuizzes, 6);
  assert.equal(merged.instagramHandle, 'alex_physio');
  assert.equal(merged.onboardingAnswers?.goal, 'exam_prep');
  assert.equal(merged.onboardingAnswers?.yearOfStudy, '2nd Year');
});
