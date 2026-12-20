import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';
import {
  type StoicProfile,
  type SubscriptionTier,
  type SharedQuestionRow,
  createGuestProfile,
  loadCachedProfile,
  saveCachedProfile,
  loadCachedQuestionBank,
  saveCachedQuestionBank,
  loadPendingQuestions,
  clearPendingQuestions,
  loadAttemptAnalytics,
  clearAttemptAnalytics,
  mergeQuestionBanks,
} from './stoicOfflineStore';
import {
  DEFAULT_SUPABASE_PROJECT_URL,
  SUPABASE_SCHEMA_MISSING_MESSAGE,
  normalizeSupabaseProjectUrl,
  isValidSupabaseAnonKey,
  describeSupabaseKeyIssue,
  isMissingSupabaseSchemaError,
  formatSupabaseError,
} from './stoicSupabaseConfig';

// Uses VITE_SUPABASE_URL (bridged from .env SUPABASE_URL in vite.config.ts), falling back to jcobmmvwuaxzggzlobbc.
// Never exposes secret keys to the browser; only the Publishable/Anon Key is used here.
export const SUPABASE_URL =
  normalizeSupabaseProjectUrl(import.meta.env?.VITE_SUPABASE_URL) || DEFAULT_SUPABASE_PROJECT_URL;

const RAW_SUPABASE_ANON_KEY = (import.meta.env?.VITE_SUPABASE_ANON_KEY || '').trim();
const SUPABASE_ANON_KEY = isValidSupabaseAnonKey(RAW_SUPABASE_ANON_KEY, SUPABASE_URL)
  ? RAW_SUPABASE_ANON_KEY
  : '';

export function getSupabaseConfigStatus(): {
  configured: boolean;
  url: string;
  issue: string | null;
} {
  const issue = describeSupabaseKeyIssue(RAW_SUPABASE_ANON_KEY, SUPABASE_URL);
  return {
    configured: Boolean(SUPABASE_URL) && issue === null,
    url: SUPABASE_URL,
    issue,
  };
}

export function isSupabaseClientConfigured(): boolean {
  return Boolean(SUPABASE_URL) && Boolean(SUPABASE_ANON_KEY);
}

let cachedClient: SupabaseClient | null = null;

export function getStoicSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseClientConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}

function normalizeTier(raw: unknown): SubscriptionTier {
  if (raw === '1st_year_pro' || raw === 'all_access' || raw === 'free') {
    return raw;
  }
  return 'free';
}

export interface StudyNoteRow {
  id: string;
  user_id: string;
  title: string;
  content: string;
  system_tag: string;
  created_at: string;
  updated_at: string;
}

export interface StudyProgressRow {
  id: string;
  user_id: string;
  topic: string;
  score: number;
  total_questions: number;
  recorded_at: string;
}

export interface TutorHistoryRow {
  id: string;
  user_id: string;
  mode: 'first_principles' | 'simple' | 'podcast' | 'faqs' | 'qa';
  system_tag: string;
  prompt_text: string;
  response_text: string;
  created_at: string;
}

export function subscribeToAuthChanges(
  onSessionChange: (session: Session | null) => void
): () => void {
  const client = getStoicSupabaseClient();
  if (!client) return () => {};
  const { data } = client.auth.onAuthStateChange((_event, session) => {
    onSessionChange(session);
  });
  return () => data.subscription.unsubscribe();
}

export async function fetchAndCacheProfile(): Promise<{
  profile: StoicProfile;
  source: 'supabase' | 'offline-cache';
  schemaMissing?: boolean;
  error?: string;
}> {
  const cached = loadCachedProfile();
  const client = getStoicSupabaseClient();

  if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { profile: cached, source: 'offline-cache' };
  }

  try {
    const { data: sessionRes } = await client.auth.getSession();
    const user = sessionRes?.session?.user;
    if (!user) {
      return { profile: cached, source: 'offline-cache' };
    }

    const { data, error } = await client
      .from('profiles')
      .select('id, email, year_of_study, subscription_tier, subscription_expires_at')
      .eq('id', user.id)
      .maybeSingle();

    if (error) {
      const schemaMissing = isMissingSupabaseSchemaError(error);
      return {
        profile: cached,
        source: 'offline-cache',
        schemaMissing,
        error: formatSupabaseError(error),
      };
    }

    const freshProfile: StoicProfile = {
      id: user.id,
      email: data?.email || user.email || cached.email,
      year_of_study:
        data?.year_of_study ||
        (user.user_metadata?.year_of_study as string) ||
        cached.year_of_study ||
        '1st Year',
      subscription_tier: normalizeTier(data?.subscription_tier),
      subscription_expires_at: data?.subscription_expires_at || null,
      isGuest: false,
      cachedAt: new Date().toISOString(),
    };

    saveCachedProfile(freshProfile);
    return { profile: freshProfile, source: 'supabase' };
  } catch (err: any) {
    return {
      profile: cached,
      source: 'offline-cache',
      schemaMissing: isMissingSupabaseSchemaError(err),
      error: formatSupabaseError(err, 'Unable to reach Supabase right now.'),
    };
  }
}

export async function updateProfileYearOfStudy(
  yearOfStudy: string
): Promise<{ ok: boolean; error?: string }> {
  const client = getStoicSupabaseClient();
  if (!client) return { ok: false, error: getSupabaseConfigStatus().issue || 'Supabase not configured.' };
  const { data: sessionRes } = await client.auth.getSession();
  const user = sessionRes?.session?.user;
  if (!user) return { ok: false, error: 'Sign in first to update your profile.' };

  const { error } = await client
    .from('profiles')
    .update({ year_of_study: yearOfStudy.trim() || '1st Year' })
    .eq('id', user.id);

  if (error) return { ok: false, error: formatSupabaseError(error) };
  return { ok: true };
}

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<{ profile?: StoicProfile; error?: string }> {
  const client = getStoicSupabaseClient();
  if (!client) {
    return {
      error:
        getSupabaseConfigStatus().issue ||
        'Add your Supabase Publishable/Anon Key (VITE_SUPABASE_ANON_KEY) to sign in.',
    };
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error || !data.user) {
    return { error: error?.message || 'Invalid email or password.' };
  }

  const fetched = await fetchAndCacheProfile();
  return { profile: fetched.profile };
}

export async function signUpWithEmailPassword(
  email: string,
  password: string,
  yearOfStudy = '1st Year',
  fullName = ''
): Promise<{ profile?: StoicProfile; needsEmailConfirm?: boolean; error?: string }> {
  const client = getStoicSupabaseClient();
  if (!client) {
    return {
      error:
        getSupabaseConfigStatus().issue ||
        'Add your Supabase Publishable/Anon Key (VITE_SUPABASE_ANON_KEY) to create an account.',
    };
  }

  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        year_of_study: yearOfStudy,
        ...(fullName.trim() ? { full_name: fullName.trim() } : {}),
      },
    },
  });

  if (error) {
    return { error: error.message };
  }

  if (data.user && data.session) {
    const fetched = await fetchAndCacheProfile();
    return { profile: fetched.profile };
  }

  return { needsEmailConfirm: true };
}

export async function signInWithGoogleOAuth(): Promise<{ error?: string }> {
  const client = getStoicSupabaseClient();
  if (!client) {
    return {
      error:
        getSupabaseConfigStatus().issue ||
        'Add your Supabase Publishable/Anon Key (VITE_SUPABASE_ANON_KEY) before using Google sign-in.',
    };
  }

  const redirectTo = typeof window !== 'undefined' ? window.location.origin : undefined;
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: redirectTo ? { redirectTo } : undefined,
  });

  return error ? { error: error.message } : {};
}

export async function signOutStoic(): Promise<StoicProfile> {
  const client = getStoicSupabaseClient();
  if (client) {
    try {
      await client.auth.signOut();
    } catch {
      // ignore offline signout error
    }
  }
  const guest = createGuestProfile();
  saveCachedProfile(guest);
  return guest;
}

// ============================================================================
// Live Supabase Database CRUD (RLS-enforced: auth.uid() = user_id)
// ============================================================================

export async function fetchStudyNotes(limitCount = 50): Promise<{
  notes: StudyNoteRow[];
  error?: string;
}> {
  const client = getStoicSupabaseClient();
  if (!client) return { notes: [], error: getSupabaseConfigStatus().issue || 'Supabase not configured.' };
  const { data: sessionRes } = await client.auth.getSession();
  if (!sessionRes?.session?.user) return { notes: [], error: 'Sign in to load saved study notes.' };

  const { data, error } = await client
    .from('study_notes')
    .select('id, user_id, title, content, system_tag, created_at, updated_at')
    .order('updated_at', { ascending: false })
    .limit(limitCount);

  if (error) return { notes: [], error: formatSupabaseError(error) };
  return { notes: (data as StudyNoteRow[]) || [] };
}

export async function saveStudyNote(note: {
  id?: string;
  title: string;
  content: string;
  systemTag?: string;
}): Promise<{ note?: StudyNoteRow; error?: string }> {
  const client = getStoicSupabaseClient();
  if (!client) return { error: getSupabaseConfigStatus().issue || 'Supabase not configured.' };
  const { data: sessionRes } = await client.auth.getSession();
  const user = sessionRes?.session?.user;
  if (!user) return { error: 'Sign in to save study notes to Supabase.' };

  const payload = {
    user_id: user.id,
    title: note.title.trim().slice(0, 200) || 'Untitled Note',
    content: note.content.slice(0, 100_000),
    system_tag: (note.systemTag || 'general').slice(0, 80),
  };

  const query = note.id
    ? client.from('study_notes').update(payload).eq('id', note.id).eq('user_id', user.id)
    : client.from('study_notes').insert(payload);

  const { data, error } = await query
    .select('id, user_id, title, content, system_tag, created_at, updated_at')
    .single();

  if (error) return { error: formatSupabaseError(error) };
  return { note: data as StudyNoteRow };
}

export async function deleteStudyNote(noteId: string): Promise<{ ok: boolean; error?: string }> {
  const client = getStoicSupabaseClient();
  if (!client) return { ok: false, error: getSupabaseConfigStatus().issue || 'Supabase not configured.' };
  const { data: sessionRes } = await client.auth.getSession();
  const user = sessionRes?.session?.user;
  if (!user) return { ok: false, error: 'Sign in to delete study notes.' };

  const { error } = await client.from('study_notes').delete().eq('id', noteId).eq('user_id', user.id);
  return error ? { ok: false, error: formatSupabaseError(error) } : { ok: true };
}

export async function fetchStudyProgress(limitCount = 50): Promise<{
  entries: StudyProgressRow[];
  error?: string;
}> {
  const client = getStoicSupabaseClient();
  if (!client) return { entries: [], error: getSupabaseConfigStatus().issue || 'Supabase not configured.' };
  const { data: sessionRes } = await client.auth.getSession();
  if (!sessionRes?.session?.user) return { entries: [], error: 'Sign in to load quiz progress.' };

  const { data, error } = await client
    .from('study_progress')
    .select('id, user_id, topic, score, total_questions, recorded_at')
    .order('recorded_at', { ascending: false })
    .limit(limitCount);

  if (error) return { entries: [], error: formatSupabaseError(error) };
  return { entries: (data as StudyProgressRow[]) || [] };
}

export async function saveStudyProgress(entry: {
  topic: string;
  score: number;
  totalQuestions: number;
}): Promise<{ entry?: StudyProgressRow; error?: string }> {
  const client = getStoicSupabaseClient();
  if (!client) return { error: getSupabaseConfigStatus().issue || 'Supabase not configured.' };
  const { data: sessionRes } = await client.auth.getSession();
  const user = sessionRes?.session?.user;
  if (!user) return { error: 'Sign in to save quiz progress.' };

  const { data, error } = await client
    .from('study_progress')
    .insert({
      user_id: user.id,
      topic: entry.topic.trim().slice(0, 160) || 'General',
      score: Math.max(0, Math.round(entry.score)),
      total_questions: Math.max(1, Math.round(entry.totalQuestions)),
    })
    .select('id, user_id, topic, score, total_questions, recorded_at')
    .single();

  if (error) return { error: formatSupabaseError(error) };
  return { entry: data as StudyProgressRow };
}

export async function fetchTutorHistory(limitCount = 30): Promise<{
  history: TutorHistoryRow[];
  error?: string;
}> {
  const client = getStoicSupabaseClient();
  if (!client) return { history: [], error: getSupabaseConfigStatus().issue || 'Supabase not configured.' };
  const { data: sessionRes } = await client.auth.getSession();
  if (!sessionRes?.session?.user) return { history: [], error: 'Sign in to load tutor history.' };

  const { data, error } = await client
    .from('tutor_history')
    .select('id, user_id, mode, system_tag, prompt_text, response_text, created_at')
    .order('created_at', { ascending: false })
    .limit(limitCount);

  if (error) return { history: [], error: formatSupabaseError(error) };
  return { history: (data as TutorHistoryRow[]) || [] };
}

export async function saveTutorHistoryEntry(entry: {
  mode: TutorHistoryRow['mode'];
  systemTag?: string;
  promptText: string;
  responseText: string;
}): Promise<{ ok: boolean; error?: string }> {
  const client = getStoicSupabaseClient();
  if (!client) return { ok: false, error: getSupabaseConfigStatus().issue || 'Supabase not configured.' };
  const { data: sessionRes } = await client.auth.getSession();
  const user = sessionRes?.session?.user;
  if (!user) return { ok: false, error: 'Sign in to persist tutor history.' };

  const { error } = await client.from('tutor_history').insert({
    user_id: user.id,
    mode: entry.mode,
    system_tag: (entry.systemTag || 'general').slice(0, 80),
    prompt_text: entry.promptText.slice(0, 10_000),
    response_text: entry.responseText.slice(0, 50_000),
  });

  return error ? { ok: false, error: formatSupabaseError(error) } : { ok: true };
}

/**
 * Atomically increments MCQ attempt/wrong counters in Supabase using the
 * `record_question_attempt` SECURITY DEFINER RPC.
 */
export async function recordQuestionAttemptRemote(
  questionId: string,
  wasWrong: boolean
): Promise<boolean> {
  if (!questionId || questionId.startsWith('local-')) return false;
  const client = getStoicSupabaseClient();
  if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) return false;

  const { data: sessionRes } = await client.auth.getSession();
  if (!sessionRes?.session?.user) return false;

  const { error } = await client.rpc('record_question_attempt', {
    p_question_id: questionId,
    p_was_wrong: wasWrong,
  });
  return !error;
}

export async function syncOfflineQuestionBank(): Promise<{
  syncedQuestions: number;
  syncedAttempts: number;
  totalBankCount: number;
  status: 'synced' | 'offline' | 'unauthenticated' | 'schema-missing';
  message?: string;
}> {
  const cachedBank = loadCachedQuestionBank();
  const client = getStoicSupabaseClient();

  if (!client || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return {
      syncedQuestions: 0,
      syncedAttempts: 0,
      totalBankCount: cachedBank.length,
      status: 'offline',
    };
  }

  try {
    const { data: sessionRes } = await client.auth.getSession();
    const user = sessionRes?.session?.user;
    if (!user) {
      return {
        syncedQuestions: 0,
        syncedAttempts: 0,
        totalBankCount: cachedBank.length,
        status: 'unauthenticated',
      };
    }

    let syncedQuestions = 0;
    let syncedAttempts = 0;

    // 1. Push queued MCQs to public.question_bank with authenticated created_by owner
    const pending = loadPendingQuestions();
    if (pending.length > 0) {
      const payload = pending.map((q) => ({
        created_by: user.id,
        year_tag: q.year_tag || '1st Year',
        subject: q.subject || 'General Medicine',
        question_text: q.question_text,
        options: q.options,
        correct_index: q.correct_index,
        explanation: q.explanation || '',
        times_attempted: q.times_attempted || 0,
        times_wrong: q.times_wrong || 0,
      }));
      const { error: insertErr } = await client.from('question_bank').insert(payload);
      if (isMissingSupabaseSchemaError(insertErr)) {
        return {
          syncedQuestions: 0,
          syncedAttempts: 0,
          totalBankCount: cachedBank.length,
          status: 'schema-missing',
          message: SUPABASE_SCHEMA_MISSING_MESSAGE,
        };
      }
      if (!insertErr) {
        syncedQuestions = payload.length;
        clearPendingQuestions();
      }
    }

    // 2. Push queued attempt/wrong deltas safely via atomic RPC
    const analytics = loadAttemptAnalytics();
    const entries = Object.values(analytics);
    for (const delta of entries) {
      if (!delta.questionId || delta.questionId.startsWith('local-')) continue;
      for (let i = 0; i < delta.times_attempted; i++) {
        const wasWrong = i < delta.times_wrong;
        const ok = await recordQuestionAttemptRemote(delta.questionId, wasWrong);
        if (ok) syncedAttempts += 1;
      }
    }
    if (syncedAttempts > 0) {
      clearAttemptAnalytics();
    }

    // 3. Pull shared high-yield question bank for local read cache
    const { data: remoteRows, error: pullErr } = await client
      .from('question_bank')
      .select(
        'id, year_tag, subject, question_text, options, correct_index, explanation, times_attempted, times_wrong, created_at'
      )
      .order('times_wrong', { ascending: false })
      .limit(150);

    if (isMissingSupabaseSchemaError(pullErr)) {
      return {
        syncedQuestions,
        syncedAttempts,
        totalBankCount: cachedBank.length,
        status: 'schema-missing',
        message: SUPABASE_SCHEMA_MISSING_MESSAGE,
      };
    }

    if (Array.isArray(remoteRows)) {
      const normalizedRemote: SharedQuestionRow[] = remoteRows.map((row: any) => ({
        id: String(row.id),
        year_tag: String(row.year_tag || '1st Year'),
        subject: String(row.subject || 'General Medicine'),
        question_text: String(row.question_text || ''),
        options: Array.isArray(row.options) ? row.options.map(String) : [],
        correct_index: Number(row.correct_index || 0),
        explanation: String(row.explanation || ''),
        times_attempted: Number(row.times_attempted || 0),
        times_wrong: Number(row.times_wrong || 0),
        created_at: row.created_at,
        synced: true,
      }));
      const merged = mergeQuestionBanks(cachedBank, normalizedRemote);
      saveCachedQuestionBank(merged);
      return {
        syncedQuestions,
        syncedAttempts,
        totalBankCount: merged.length,
        status: 'synced',
      };
    }

    return {
      syncedQuestions,
      syncedAttempts,
      totalBankCount: cachedBank.length,
      status: 'synced',
    };
  } catch {
    return {
      syncedQuestions: 0,
      syncedAttempts: 0,
      totalBankCount: cachedBank.length,
      status: 'offline',
    };
  }
}

export const RAZORPAY_PAYMENT_LINKS = {
  '1st_year_pro':
    (import.meta.env?.VITE_RAZORPAY_1ST_YEAR_URL || '').trim() ||
    'https://rzp.io/l/stoic-1st-year-pro',
  all_access:
    (import.meta.env?.VITE_RAZORPAY_ALL_ACCESS_URL || '').trim() ||
    'https://rzp.io/l/stoic-all-access',
} as const;
