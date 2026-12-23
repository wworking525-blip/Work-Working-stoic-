import { getSupabaseClient, isSupabaseConfigured } from './supabase';
import {
  UserProfile,
  safeGetStorageItem,
  safeSetStorageItem,
  saveUserToStorage,
} from './userStore';

export type SyncSource = 'app' | 'anatomy_3d' | 'quiz' | 'study_card' | 'tutor' | 'papers';

export interface CheckinEventPayload {
  client_event_id: string;
  study_date: string; // YYYY-MM-DD
  source: SyncSource;
  points_awarded: number;
}

export interface QuizAttemptEventPayload {
  attempt_id: string;
  topic: string;
  system_tag: string;
  score: number;
  total_questions: number;
  percentage: number;
  details?: Record<string, unknown>;
  completed_at: string;
}

export interface ProfilePatchPayload {
  display_name?: string;
  full_name?: string;
  instagram_handle?: string;
  year_of_study?: string;
  onboarding_answers?: Record<string, string>;
  streak_days?: number;
  longest_streak?: number;
  last_study_date?: string;
  points?: number;
  updated_at: string;
}

export type OutboxEvent =
  | { id: string; type: 'checkin'; payload: CheckinEventPayload; createdAt: string }
  | { id: string; type: 'quiz_attempt'; payload: QuizAttemptEventPayload; createdAt: string }
  | { id: string; type: 'profile_patch'; payload: ProfilePatchPayload; createdAt: string };

export interface SyncResult {
  mode: 'cloud' | 'local_fallback';
  synced: number;
  pending: number;
  message: string;
}

const OUTBOX_KEY = 'stoic_sync_outbox_v1';
const CHECKINS_KEY = 'stoic_study_checkins_v1';
const QUIZZES_KEY = 'stoic_supabase_quizzes';
const LOCAL_PROFILE_KEY = 'stoic_local_preview_profile_v1';

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Safe RFC4122-v4 style fallback for older mobile webviews
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function normalizeInstagramHandle(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .replace(/[^A-Za-z0-9._]/g, '')
    .slice(0, 30);
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeStreakFromDates(
  dates: string[],
  todayIso = getTodayIsoDate()
): { streakDays: number; longestStreak: number; lastStudyDate?: string } {
  const unique = Array.from(
    new Set(dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)))
  ).sort();

  if (unique.length === 0) {
    return { streakDays: 0, longestStreak: 0, lastStudyDate: undefined };
  }

  const toDayNum = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
  };

  let longest = 1;
  let run = 1;
  for (let i = 1; i < unique.length; i++) {
    const diff = toDayNum(unique[i]) - toDayNum(unique[i - 1]);
    if (diff === 1) {
      run += 1;
      if (run > longest) longest = run;
    } else if (diff > 1) {
      run = 1;
    }
  }

  const lastDate = unique[unique.length - 1];
  const todayNum = toDayNum(todayIso);
  const lastNum = toDayNum(lastDate);

  // Streak stays active if studied today or yesterday
  let current = 0;
  if (todayNum - lastNum <= 1) {
    current = 1;
    for (let i = unique.length - 1; i > 0; i--) {
      if (toDayNum(unique[i]) - toDayNum(unique[i - 1]) === 1) {
        current += 1;
      } else {
        break;
      }
    }
  }

  return {
    streakDays: current,
    longestStreak: longest,
    lastStudyDate: lastDate,
  };
}

function readJsonArray<T>(key: string): T[] {
  const raw = safeGetStorageItem(key);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function getOutboxEvents(): OutboxEvent[] {
  return readJsonArray<OutboxEvent>(OUTBOX_KEY);
}

export function getPendingSyncCount(): number {
  return getOutboxEvents().length;
}

function saveOutboxEvents(events: OutboxEvent[]): void {
  // Keep queue bounded while never dropping the newest unsynced events
  safeSetStorageItem(OUTBOX_KEY, JSON.stringify(events.slice(-250)));
}

function appendOutboxEvent(event: OutboxEvent): void {
  const existing = getOutboxEvents();
  if (event.type === 'profile_patch') {
    // Coalesce profile patches while keeping merged onboarding keys & highest numbers
    const prevIdx = existing.findIndex((e) => e.type === 'profile_patch');
    if (prevIdx >= 0) {
      const prev = existing[prevIdx] as Extract<OutboxEvent, { type: 'profile_patch' }>;
      const mergedPatch: ProfilePatchPayload = {
        ...prev.payload,
        ...event.payload,
        onboarding_answers: {
          ...(prev.payload.onboarding_answers || {}),
          ...(event.payload.onboarding_answers || {}),
        },
        points: Math.max(prev.payload.points || 0, event.payload.points || 0) || undefined,
        streak_days:
          Math.max(prev.payload.streak_days || 0, event.payload.streak_days || 0) || undefined,
        longest_streak:
          Math.max(prev.payload.longest_streak || 0, event.payload.longest_streak || 0) || undefined,
      };
      existing[prevIdx] = { ...event, payload: mergedPatch };
      saveOutboxEvents(existing);
      return;
    }
  } else if (existing.some((e) => e.id === event.id)) {
    return;
  }
  existing.push(event);
  saveOutboxEvents(existing);
}

export function getLocalCheckins(): CheckinEventPayload[] {
  return readJsonArray<CheckinEventPayload>(CHECKINS_KEY);
}

function saveLocalCheckin(checkin: CheckinEventPayload): CheckinEventPayload[] {
  const existing = getLocalCheckins();
  if (existing.some((c) => c.client_event_id === checkin.client_event_id)) {
    return existing;
  }
  const updated = [...existing, checkin].slice(-400);
  safeSetStorageItem(CHECKINS_KEY, JSON.stringify(updated));
  return updated;
}

/**
 * Safely merges local and remote user profiles without blindly overwriting progress.
 * Always keeps the higher XP/streak/quiz count and preserves onboarding keys.
 */
export function mergeUserProfiles(
  local: UserProfile,
  remote: Partial<UserProfile>,
  remoteQuizCount = 0
): UserProfile {
  const localTs = local.profileUpdatedAt ? Date.parse(local.profileUpdatedAt) : 0;
  const remoteTs = remote.profileUpdatedAt ? Date.parse(remote.profileUpdatedAt) : 0;
  const preferRemoteText = remoteTs >= localTs;

  const mergedInstagram = preferRemoteText
    ? remote.instagramHandle ?? local.instagramHandle ?? ''
    : local.instagramHandle ?? remote.instagramHandle ?? '';

  const mergedName = preferRemoteText
    ? remote.name || local.name || 'Medical Scholar'
    : local.name || remote.name || 'Medical Scholar';

  const mergedOnboarding = {
    ...(remote.onboardingAnswers || {}),
    ...(local.onboardingAnswers || {}),
    ...(preferRemoteText ? remote.onboardingAnswers || {} : {}),
  };

  const streakDays = Math.max(local.streakDays || 0, remote.streakDays || 0);
  const longestStreak = Math.max(
    local.longestStreak || 0,
    remote.longestStreak || 0,
    streakDays
  );

  const lastStudyDate =
    local.lastStudyDate && remote.lastStudyDate
      ? local.lastStudyDate > remote.lastStudyDate
        ? local.lastStudyDate
        : remote.lastStudyDate
      : remote.lastStudyDate || local.lastStudyDate;

  return {
    ...local,
    ...remote,
    id: remote.id || local.id,
    name: mergedName,
    email: remote.email || local.email,
    avatar: remote.avatar || local.avatar,
    instagramHandle: normalizeInstagramHandle(mergedInstagram),
    onboardingAnswers: mergedOnboarding,
    points: Math.max(local.points || 0, remote.points || 0),
    streakDays,
    longestStreak,
    lastStudyDate,
    completedQuizzes: Math.max(
      local.completedQuizzes || 0,
      remote.completedQuizzes || 0,
      remoteQuizCount
    ),
    studyHoursTotal: Math.max(local.studyHoursTotal || 0, remote.studyHoursTotal || 0),
    accuracyRate: Math.max(local.accuracyRate || 0, remote.accuracyRate || 0),
    profileUpdatedAt: new Date(Math.max(localTs, remoteTs, Date.now())).toISOString(),
  };
}

function isMissingSchemaError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === 'PGRST205' ||
    err.code === '42P01' ||
    err.code === '42703' ||
    Boolean(err.message && /does not exist|schema cache/i.test(err.message))
  );
}

/**
 * Flush queued append-only events to Supabase. Safe to retry anytime.
 * Never throws or drops events when offline or before SQL migration is run.
 */
export async function flushSyncOutbox(supabaseUserId?: string): Promise<SyncResult> {
  const queue = getOutboxEvents();
  if (!isSupabaseConfigured()) {
    return {
      mode: 'local_fallback',
      synced: 0,
      pending: queue.length,
      message: 'Saved on this device (add Supabase keys to enable cloud sync).',
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return {
      mode: 'local_fallback',
      synced: 0,
      pending: queue.length,
      message: 'Saved on this device (offline fallback active).',
    };
  }

  let uid = supabaseUserId;
  if (!uid) {
    const { data } = await client.auth.getSession();
    uid = data.session?.user?.id;
  }

  if (!uid) {
    return {
      mode: 'local_fallback',
      synced: 0,
      pending: queue.length,
      message: 'Sign in to sync saved progress to the cloud.',
    };
  }

  if (queue.length === 0) {
    return {
      mode: 'cloud',
      synced: 0,
      pending: 0,
      message: 'All progress is safely synced to the cloud.',
    };
  }

  const remaining: OutboxEvent[] = [];
  let synced = 0;
  let schemaMissing = false;

  for (const event of queue) {
    try {
      if (event.type === 'checkin') {
        const { error } = await client.from('study_checkins').upsert(
          {
            user_id: uid,
            client_event_id: event.payload.client_event_id,
            study_date: event.payload.study_date,
            source: event.payload.source,
            points_awarded: event.payload.points_awarded,
          },
          { onConflict: 'client_event_id', ignoreDuplicates: true }
        );
        if (error) {
          if (isMissingSchemaError(error)) schemaMissing = true;
          remaining.push(event);
        } else {
          synced += 1;
        }
      } else if (event.type === 'quiz_attempt') {
        const { error } = await client.from('quiz_attempts').upsert(
          {
            user_id: uid,
            attempt_id: event.payload.attempt_id,
            topic: event.payload.topic,
            system_tag: event.payload.system_tag,
            score: event.payload.score,
            total_questions: event.payload.total_questions,
            percentage: event.payload.percentage,
            details: event.payload.details || {},
            completed_at: event.payload.completed_at,
          },
          { onConflict: 'attempt_id', ignoreDuplicates: true }
        );
        if (error) {
          if (isMissingSchemaError(error)) schemaMissing = true;
          remaining.push(event);
        } else {
          synced += 1;
        }
      } else if (event.type === 'profile_patch') {
        const patch: Record<string, unknown> = { id: uid, updated_at: event.payload.updated_at };
        if (event.payload.display_name !== undefined) {
          patch.display_name = event.payload.display_name;
          patch.full_name = event.payload.display_name;
        }
        if (event.payload.instagram_handle !== undefined) {
          patch.instagram_handle = normalizeInstagramHandle(event.payload.instagram_handle) || null;
        }
        if (event.payload.year_of_study !== undefined) {
          patch.year_of_study = event.payload.year_of_study;
        }
        if (event.payload.onboarding_answers !== undefined) {
          patch.onboarding_answers = event.payload.onboarding_answers;
        }
        if (event.payload.streak_days !== undefined) patch.streak_days = event.payload.streak_days;
        if (event.payload.longest_streak !== undefined) {
          patch.longest_streak = event.payload.longest_streak;
        }
        if (event.payload.last_study_date !== undefined) {
          patch.last_study_date = event.payload.last_study_date;
        }
        if (event.payload.points !== undefined) patch.points = event.payload.points;

        const { error } = await client.from('profiles').upsert(patch, { onConflict: 'id' });
        if (error) {
          if (isMissingSchemaError(error)) schemaMissing = true;
          remaining.push(event);
        } else {
          synced += 1;
        }
      }
    } catch {
      remaining.push(event);
    }
  }

  saveOutboxEvents(remaining);

  if (schemaMissing) {
    return {
      mode: 'local_fallback',
      synced,
      pending: remaining.length,
      message: 'Saved safely on this device. Run migration 002 in Supabase SQL Editor to turn on cloud sync.',
    };
  }

  return {
    mode: remaining.length === 0 ? 'cloud' : 'local_fallback',
    synced,
    pending: remaining.length,
    message:
      remaining.length === 0
        ? 'All progress is safely synced to the cloud.'
        : `Saved on this device (${remaining.length} waiting for connection).`,
  };
}

/**
 * Pull cloud profile + append-only check-ins + quiz mastery and merge safely with local device data.
 */
export async function pullAndMergeCloudState(
  currentUser: UserProfile
): Promise<{ user: UserProfile; result: SyncResult }> {
  if (!isSupabaseConfigured()) {
    return {
      user: currentUser,
      result: {
        mode: 'local_fallback',
        synced: 0,
        pending: getPendingSyncCount(),
        message: 'Device-only preview (add Supabase keys to sync across devices).',
      },
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return {
      user: currentUser,
      result: {
        mode: 'local_fallback',
        synced: 0,
        pending: getPendingSyncCount(),
        message: 'Saved on this device.',
      },
    };
  }

  const { data: sessionData } = await client.auth.getSession();
  const authUser = sessionData.session?.user;
  if (!authUser) {
    return {
      user: currentUser,
      result: {
        mode: 'local_fallback',
        synced: 0,
        pending: getPendingSyncCount(),
        message: 'Not signed in.',
      },
    };
  }

  // First flush any unsynced local events before reading back the merged truth
  const flushRes = await flushSyncOutbox(authUser.id);

  try {
    const [profileRes, checkinsRes, quizzesRes] = await Promise.all([
      client.from('profiles').select('*').eq('id', authUser.id).maybeSingle(),
      client
        .from('study_checkins')
        .select('client_event_id, study_date, source, points_awarded')
        .eq('user_id', authUser.id)
        .order('study_date', { ascending: true })
        .limit(400),
      client
        .from('quiz_attempts')
        .select('attempt_id, topic, system_tag, score, total_questions, percentage, details, completed_at')
        .eq('user_id', authUser.id)
        .order('completed_at', { ascending: false })
        .limit(200),
    ]);

    if (
      isMissingSchemaError(profileRes.error) ||
      isMissingSchemaError(checkinsRes.error) ||
      isMissingSchemaError(quizzesRes.error)
    ) {
      return {
        user: currentUser,
        result: {
          mode: 'local_fallback',
          synced: flushRes.synced,
          pending: getPendingSyncCount(),
          message: 'Saved safely on this device. Run migration 002 in Supabase SQL Editor to finish cloud setup.',
        },
      };
    }

    // Merge append-only check-ins by client_event_id
    const localCheckins = getLocalCheckins();
    const checkinMap = new Map<string, CheckinEventPayload>();
    for (const c of localCheckins) checkinMap.set(c.client_event_id, c);
    for (const r of (checkinsRes.data || []) as CheckinEventPayload[]) {
      if (r.client_event_id) checkinMap.set(r.client_event_id, r);
    }
    const mergedCheckins = Array.from(checkinMap.values());
    safeSetStorageItem(CHECKINS_KEY, JSON.stringify(mergedCheckins.slice(-400)));
    const streakInfo = computeStreakFromDates(mergedCheckins.map((c) => c.study_date));

    // Merge append-only quiz attempts by attempt_id (never erase local or cloud attempts)
    const localQuizzes = readJsonArray<Record<string, unknown>>(QUIZZES_KEY);
    const quizMap = new Map<string, Record<string, unknown>>();
    for (const q of localQuizzes) {
      const key = String(q.attempt_id || q.id || '');
      if (key) quizMap.set(key, q);
    }
    for (const rq of quizzesRes.data || []) {
      quizMap.set(rq.attempt_id, {
        id: rq.attempt_id,
        attempt_id: rq.attempt_id,
        topic: rq.topic,
        system: rq.system_tag,
        score: rq.score,
        total_questions: rq.total_questions,
        percentage: rq.percentage,
        details: rq.details,
        created_at: rq.completed_at,
      });
    }
    const mergedQuizzes = Array.from(quizMap.values());
    safeSetStorageItem(QUIZZES_KEY, JSON.stringify(mergedQuizzes.slice(0, 200)));

    const remoteRow = profileRes.data as Record<string, any> | null;
    const remotePartial: Partial<UserProfile> = {
      id: authUser.id,
      email: authUser.email || remoteRow?.email || currentUser.email,
      name:
        remoteRow?.display_name ||
        remoteRow?.full_name ||
        authUser.user_metadata?.display_name ||
        authUser.user_metadata?.full_name ||
        authUser.user_metadata?.name ||
        currentUser.name,
      avatar: authUser.user_metadata?.avatar_url || currentUser.avatar,
      instagramHandle:
        remoteRow?.instagram_handle ??
        authUser.user_metadata?.instagram_handle ??
        currentUser.instagramHandle ??
        '',
      onboardingAnswers: remoteRow?.onboarding_answers || {},
      streakDays: Math.max(Number(remoteRow?.streak_days || 0), streakInfo.streakDays),
      longestStreak: Math.max(Number(remoteRow?.longest_streak || 0), streakInfo.longestStreak),
      lastStudyDate: streakInfo.lastStudyDate || remoteRow?.last_study_date || undefined,
      points: Number(remoteRow?.points || 0),
      isAuthenticated: true,
      authProvider: 'supabase',
      profileUpdatedAt: remoteRow?.updated_at || undefined,
    };

    const mergedUser = mergeUserProfiles(currentUser, remotePartial, mergedQuizzes.length);
    saveUserToStorage(mergedUser);

    return {
      user: mergedUser,
      result: {
        mode: getPendingSyncCount() === 0 ? 'cloud' : 'local_fallback',
        synced: flushRes.synced,
        pending: getPendingSyncCount(),
        message:
          getPendingSyncCount() === 0
            ? 'Synced privately to Supabase (RLS protected).'
            : `Saved on device (${getPendingSyncCount()} waiting to sync).`,
      },
    };
  } catch {
    return {
      user: currentUser,
      result: {
        mode: 'local_fallback',
        synced: flushRes.synced,
        pending: getPendingSyncCount(),
        message: 'Offline mode — your changes are queued safely on this device.',
      },
    };
  }
}

export async function queueStudyCheckin(
  source: SyncSource,
  pointsAwarded = 10
): Promise<{ client_event_id: string; streakDays: number; longestStreak: number }> {
  const payload: CheckinEventPayload = {
    client_event_id: generateUuid(),
    study_date: getTodayIsoDate(),
    source,
    points_awarded: Math.max(0, Math.min(500, Math.round(pointsAwarded))),
  };

  const allCheckins = saveLocalCheckin(payload);
  const streakInfo = computeStreakFromDates(allCheckins.map((c) => c.study_date));

  appendOutboxEvent({
    id: payload.client_event_id,
    type: 'checkin',
    payload,
    createdAt: new Date().toISOString(),
  });

  if (typeof window !== 'undefined' && navigator.onLine !== false) {
    flushSyncOutbox().catch(() => {});
  }

  return {
    client_event_id: payload.client_event_id,
    streakDays: streakInfo.streakDays,
    longestStreak: streakInfo.longestStreak,
  };
}

export async function queueQuizAttempt(attempt: QuizAttemptEventPayload): Promise<void> {
  appendOutboxEvent({
    id: attempt.attempt_id,
    type: 'quiz_attempt',
    payload: attempt,
    createdAt: attempt.completed_at,
  });

  // Also record a daily check-in for the student's streak
  await queueStudyCheckin('quiz', Math.max(10, attempt.score * 5));
}

export async function saveProfileWithSync(
  currentUser: UserProfile,
  patch: {
    name?: string;
    instagramHandle?: string;
    yearOfStudy?: string;
    onboardingAnswers?: Record<string, string>;
  }
): Promise<{ user: UserProfile; result: SyncResult }> {
  const nowIso = new Date().toISOString();
  const cleanHandle =
    patch.instagramHandle !== undefined
      ? normalizeInstagramHandle(patch.instagramHandle)
      : currentUser.instagramHandle || '';

  const mergedOnboarding = {
    ...(currentUser.onboardingAnswers || {}),
    ...(patch.onboardingAnswers || {}),
    ...(patch.yearOfStudy ? { yearOfStudy: patch.yearOfStudy } : {}),
  };

  const updatedUser: UserProfile = {
    ...currentUser,
    name: patch.name !== undefined ? patch.name.trim() || currentUser.name : currentUser.name,
    instagramHandle: cleanHandle,
    onboardingAnswers: mergedOnboarding,
    profileUpdatedAt: nowIso,
  };

  // 1. Save immediately on device
  saveUserToStorage(updatedUser);
  if (updatedUser.authProvider === 'local_preview') {
    safeSetStorageItem(LOCAL_PROFILE_KEY, JSON.stringify(updatedUser));
  }

  // 2. Always keep an outbox patch so flaky mobile internet never drops edits
  appendOutboxEvent({
    id: `profile-${updatedUser.id}`,
    type: 'profile_patch',
    payload: {
      display_name: updatedUser.name,
      full_name: updatedUser.name,
      instagram_handle: cleanHandle,
      year_of_study: mergedOnboarding.yearOfStudy,
      onboarding_answers: mergedOnboarding,
      streak_days: updatedUser.streakDays,
      longest_streak: updatedUser.longestStreak,
      last_study_date: updatedUser.lastStudyDate,
      points: updatedUser.points,
      updated_at: nowIso,
    },
    createdAt: nowIso,
  });

  // 3. Flush to Supabase if signed in with Supabase Auth
  const result = await flushSyncOutbox(
    updatedUser.authProvider === 'supabase' ? updatedUser.id : undefined
  );
  return { user: updatedUser, result };
}
