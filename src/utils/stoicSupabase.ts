import { createClient, type SupabaseClient } from '@supabase/supabase-js';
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

// Configure in .env (VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY)
const SUPABASE_URL = (import.meta.env?.VITE_SUPABASE_URL || '').trim() || 'YOUR_SUPABASE_URL';
const SUPABASE_ANON_KEY =
  (import.meta.env?.VITE_SUPABASE_ANON_KEY || '').trim() || 'YOUR_SUPABASE_ANON_KEY';

export function isSupabaseClientConfigured(): boolean {
  return (
    Boolean(SUPABASE_URL) &&
    Boolean(SUPABASE_ANON_KEY) &&
    SUPABASE_URL !== 'YOUR_SUPABASE_URL' &&
    SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY' &&
    SUPABASE_URL.startsWith('https://')
  );
}

let cachedClient: SupabaseClient | null = null;

export function getStoicSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseClientConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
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

export async function fetchAndCacheProfile(): Promise<{
  profile: StoicProfile;
  source: 'supabase' | 'offline-cache';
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
      return { profile: cached, source: 'offline-cache', error: error.message };
    }

    const freshProfile: StoicProfile = {
      id: user.id,
      email: data?.email || user.email || cached.email,
      year_of_study: data?.year_of_study || cached.year_of_study || '1st Year',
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
      error: err?.message || 'Offline cache active',
    };
  }
}

export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<{ profile?: StoicProfile; error?: string }> {
  const client = getStoicSupabaseClient();
  if (!client) {
    return {
      error:
        'Supabase client keys (VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY) are not configured yet. Use "Continue Offline / Guest Preview" or add your project credentials.',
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
  yearOfStudy = '1st Year'
): Promise<{ profile?: StoicProfile; needsEmailConfirm?: boolean; error?: string }> {
  const client = getStoicSupabaseClient();
  if (!client) {
    return {
      error:
        'Supabase client keys (VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY) are not configured yet. Use "Continue Offline / Guest Preview" or add your project credentials.',
    };
  }

  const { data, error } = await client.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: { year_of_study: yearOfStudy },
    },
  });

  if (error) {
    return { error: error.message };
  }

  if (data.user && data.session) {
    const profile: StoicProfile = {
      id: data.user.id,
      email: data.user.email || email.trim(),
      year_of_study: yearOfStudy,
      subscription_tier: 'free',
      subscription_expires_at: null,
      isGuest: false,
      cachedAt: new Date().toISOString(),
    };
    saveCachedProfile(profile);
    return { profile };
  }

  return { needsEmailConfirm: true };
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

export async function syncOfflineQuestionBank(): Promise<{
  syncedQuestions: number;
  syncedAttempts: number;
  totalBankCount: number;
  status: 'synced' | 'offline' | 'unauthenticated';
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
    if (!sessionRes?.session?.user) {
      return {
        syncedQuestions: 0,
        syncedAttempts: 0,
        totalBankCount: cachedBank.length,
        status: 'unauthenticated',
      };
    }

    let syncedQuestions = 0;
    let syncedAttempts = 0;

    // 1. Push queued offline-generated MCQs to public.question_bank
    const pending = loadPendingQuestions();
    if (pending.length > 0) {
      const payload = pending.map((q) => ({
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
      if (!insertErr) {
        syncedQuestions = payload.length;
        clearPendingQuestions();
      }
    }

    // 2. Push local attempt/wrong analytics counts for remote rows with IDs
    const analytics = loadAttemptAnalytics();
    const entries = Object.values(analytics);
    for (const delta of entries) {
      if (!delta.questionId || delta.questionId.startsWith('local-')) continue;
      const existing = cachedBank.find((row) => row.id === delta.questionId);
      const nextAttempted = (existing?.times_attempted || 0) + delta.times_attempted;
      const nextWrong = (existing?.times_wrong || 0) + delta.times_wrong;
      const { error: updErr } = await client
        .from('question_bank')
        .update({ times_attempted: nextAttempted, times_wrong: nextWrong })
        .eq('id', delta.questionId);
      if (!updErr) {
        syncedAttempts += delta.times_attempted;
      }
    }
    if (syncedAttempts > 0) {
      clearAttemptAnalytics();
    }

    // 3. Pull shared high-yield question bank for offline dissection-hall caching
    const { data: remoteRows } = await client
      .from('question_bank')
      .select(
        'id, year_tag, subject, question_text, options, correct_index, explanation, times_attempted, times_wrong, created_at'
      )
      .order('times_wrong', { ascending: false })
      .limit(150);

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
