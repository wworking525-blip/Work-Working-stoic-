export type SubscriptionTier = 'free' | '1st_year_pro' | 'all_access';

export interface StoicProfile {
  id: string;
  email: string;
  year_of_study: string;
  subscription_tier: SubscriptionTier;
  subscription_expires_at: string | null;
  isGuest?: boolean;
  cachedAt: string;
}

export interface SharedQuestionRow {
  id: string;
  year_tag: string;
  subject: string;
  question_text: string;
  options: string[];
  correct_index: number;
  explanation: string;
  times_attempted: number;
  times_wrong: number;
  created_at?: string;
  synced?: boolean;
}

export interface LocalAttemptDelta {
  questionKey: string;
  questionId?: string;
  subject: string;
  year_tag: string;
  times_attempted: number;
  times_wrong: number;
  updatedAt: string;
}

export interface DailyUploadQuotaState {
  dateKey: string; // YYYY-MM-DD
  count: number;
}

export const FREE_DAILY_UPLOAD_LIMIT = 2;

const STORAGE_KEYS = {
  PROFILE: 'stoic_cached_profile_v1',
  QUESTION_BANK: 'stoic_cached_question_bank_v1',
  PENDING_QUESTIONS: 'stoic_pending_question_uploads_v1',
  ATTEMPT_ANALYTICS: 'stoic_attempt_analytics_v1',
  DAILY_UPLOADS: 'stoic_daily_upload_quota_v1',
} as const;

const IDB_NAME = 'stoic_offline_db_v1';
const IDB_STORE = 'kv';

export function getTodayDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function createGuestProfile(yearOfStudy = '1st Year'): StoicProfile {
  return {
    id: 'guest-offline',
    email: 'guest@stoic.local',
    year_of_study: yearOfStudy,
    subscription_tier: 'free',
    subscription_expires_at: null,
    isGuest: true,
    cachedAt: new Date().toISOString(),
  };
}

/**
 * Resolves the effective offline-capable tier from a cached or live profile.
 * Paid users keep 100% offline Pro access until `subscription_expires_at`.
 */
export function resolveEffectiveTier(
  profile: StoicProfile | null | undefined,
  nowMs: number = Date.now()
): SubscriptionTier {
  if (!profile) return 'free';
  if (profile.subscription_tier === 'free') return 'free';
  if (!profile.subscription_expires_at) {
    return profile.subscription_tier;
  }
  const expiryMs = Date.parse(profile.subscription_expires_at);
  if (Number.isNaN(expiryMs)) return 'free';
  return expiryMs > nowMs ? profile.subscription_tier : 'free';
}

export function isProTier(tier: SubscriptionTier): boolean {
  return tier === '1st_year_pro' || tier === 'all_access';
}

export function formatTierLabel(tier: SubscriptionTier): string {
  if (tier === 'all_access') return 'All Access Pro';
  if (tier === '1st_year_pro') return '1st Year Pro';
  return 'Free Tier';
}

export function canPerformNoteToMcqUpload(
  tier: SubscriptionTier,
  quota: DailyUploadQuotaState | null,
  todayKey: string = getTodayDateKey()
): { allowed: boolean; remaining: number | 'unlimited'; usedToday: number } {
  if (isProTier(tier)) {
    return { allowed: true, remaining: 'unlimited', usedToday: quota?.dateKey === todayKey ? quota.count : 0 };
  }
  const usedToday = quota && quota.dateKey === todayKey ? quota.count : 0;
  const remaining = Math.max(0, FREE_DAILY_UPLOAD_LIMIT - usedToday);
  return {
    allowed: usedToday < FREE_DAILY_UPLOAD_LIMIT,
    remaining,
    usedToday,
  };
}

export function normalizeQuestionKey(questionText: string): string {
  return questionText
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

export function mergeQuestionBanks(
  existing: SharedQuestionRow[],
  incoming: SharedQuestionRow[]
): SharedQuestionRow[] {
  const byKey = new Map<string, SharedQuestionRow>();
  for (const row of existing) {
    const key = normalizeQuestionKey(row.question_text);
    if (!key) continue;
    byKey.set(key, row);
  }
  for (const row of incoming) {
    const key = normalizeQuestionKey(row.question_text);
    if (!key) continue;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, row);
    } else {
      byKey.set(key, {
        ...prev,
        ...row,
        times_attempted: Math.max(prev.times_attempted || 0, row.times_attempted || 0),
        times_wrong: Math.max(prev.times_wrong || 0, row.times_wrong || 0),
        synced: Boolean(prev.synced || row.synced),
      });
    }
  }
  return Array.from(byKey.values());
}

export function computeTopicDifficultyRanking(
  questions: SharedQuestionRow[],
  attemptsMap: Record<string, LocalAttemptDelta>
): Array<{ subject: string; attempts: number; wrong: number; difficultyPercent: number }> {
  const buckets = new Map<string, { attempts: number; wrong: number }>();

  for (const q of questions) {
    const subj = (q.subject || 'General Medicine').trim();
    const cur = buckets.get(subj) || { attempts: 0, wrong: 0 };
    cur.attempts += Number(q.times_attempted || 0);
    cur.wrong += Number(q.times_wrong || 0);
    buckets.set(subj, cur);
  }

  for (const delta of Object.values(attemptsMap)) {
    const subj = (delta.subject || 'General Medicine').trim();
    const cur = buckets.get(subj) || { attempts: 0, wrong: 0 };
    cur.attempts += Number(delta.times_attempted || 0);
    cur.wrong += Number(delta.times_wrong || 0);
    buckets.set(subj, cur);
  }

  return Array.from(buckets.entries())
    .map(([subject, stats]) => ({
      subject,
      attempts: stats.attempts,
      wrong: stats.wrong,
      difficultyPercent: stats.attempts > 0 ? Math.round((stats.wrong / stats.attempts) * 100) : 0,
    }))
    .filter((entry) => entry.attempts > 0)
    .sort((a, b) => b.difficultyPercent - a.difficultyPercent || b.attempts - a.attempts);
}

export function buildRazorpayCheckoutUrl(
  baseUrl: string,
  tier: '1st_year_pro' | 'all_access',
  email?: string
): string {
  const safeBase = baseUrl.trim();
  if (!safeBase) return '';
  try {
    const parsed = new URL(safeBase);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (email && email.includes('@') && !email.endsWith('.local')) {
      parsed.searchParams.set('prefill[email]', email);
    }
    parsed.searchParams.set('notes[tier]', tier);
    return parsed.toString();
  } catch {
    return '';
  }
}

// =========================================================================
// IndexedDB + localStorage Dual-Layer Offline Persistence (Browser Safe)
// =========================================================================

function hasWindowStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function openStoicIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function mirrorToIdb(key: string, value: unknown): Promise<void> {
  const db = await openStoicIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function readLocalJson<T>(key: string, fallback: T): T {
  if (!hasWindowStorage()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  if (!hasWindowStorage()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors gracefully
  }
  void mirrorToIdb(key, value);
}

export function loadCachedProfile(): StoicProfile {
  const cached = readLocalJson<StoicProfile | null>(STORAGE_KEYS.PROFILE, null);
  if (cached && cached.id && cached.subscription_tier) {
    return cached;
  }
  return createGuestProfile();
}

export function saveCachedProfile(profile: StoicProfile): void {
  writeLocalJson(STORAGE_KEYS.PROFILE, {
    ...profile,
    cachedAt: new Date().toISOString(),
  });
}

export function loadDailyUploadQuota(): DailyUploadQuotaState {
  const today = getTodayDateKey();
  const state = readLocalJson<DailyUploadQuotaState | null>(STORAGE_KEYS.DAILY_UPLOADS, null);
  if (!state || state.dateKey !== today) {
    return { dateKey: today, count: 0 };
  }
  return state;
}

export function incrementDailyUploadQuota(): DailyUploadQuotaState {
  const current = loadDailyUploadQuota();
  const next: DailyUploadQuotaState = {
    dateKey: getTodayDateKey(),
    count: current.count + 1,
  };
  writeLocalJson(STORAGE_KEYS.DAILY_UPLOADS, next);
  return next;
}

export function loadCachedQuestionBank(): SharedQuestionRow[] {
  return readLocalJson<SharedQuestionRow[]>(STORAGE_KEYS.QUESTION_BANK, []);
}

export function saveCachedQuestionBank(rows: SharedQuestionRow[]): void {
  writeLocalJson(STORAGE_KEYS.QUESTION_BANK, rows.slice(0, 400));
}

export function loadPendingQuestions(): SharedQuestionRow[] {
  return readLocalJson<SharedQuestionRow[]>(STORAGE_KEYS.PENDING_QUESTIONS, []);
}

export function queueOfflineQuestions(newQuestions: SharedQuestionRow[]): number {
  const existingPending = loadPendingQuestions();
  const mergedPending = mergeQuestionBanks(existingPending, newQuestions).slice(0, 200);
  writeLocalJson(STORAGE_KEYS.PENDING_QUESTIONS, mergedPending);

  const existingBank = loadCachedQuestionBank();
  saveCachedQuestionBank(mergeQuestionBanks(existingBank, newQuestions));
  return mergedPending.length;
}

export function clearPendingQuestions(): void {
  writeLocalJson(STORAGE_KEYS.PENDING_QUESTIONS, []);
}

export function loadAttemptAnalytics(): Record<string, LocalAttemptDelta> {
  return readLocalJson<Record<string, LocalAttemptDelta>>(STORAGE_KEYS.ATTEMPT_ANALYTICS, {});
}

export function recordLocalMcqAttempt(params: {
  questionText: string;
  questionId?: string;
  subject: string;
  yearTag: string;
  isWrong: boolean;
}): Record<string, LocalAttemptDelta> {
  const key = normalizeQuestionKey(params.questionText);
  if (!key) return loadAttemptAnalytics();
  const map = loadAttemptAnalytics();
  const prev = map[key] || {
    questionKey: key,
    questionId: params.questionId,
    subject: params.subject,
    year_tag: params.yearTag,
    times_attempted: 0,
    times_wrong: 0,
    updatedAt: new Date().toISOString(),
  };

  map[key] = {
    ...prev,
    questionId: params.questionId || prev.questionId,
    times_attempted: prev.times_attempted + 1,
    times_wrong: prev.times_wrong + (params.isWrong ? 1 : 0),
    updatedAt: new Date().toISOString(),
  };

  writeLocalJson(STORAGE_KEYS.ATTEMPT_ANALYTICS, map);
  return map;
}

export function clearAttemptAnalytics(): void {
  writeLocalJson(STORAGE_KEYS.ATTEMPT_ANALYTICS, {});
}

export function getPendingSyncCount(): number {
  const pendingQ = loadPendingQuestions().length;
  const pendingAttempts = Object.keys(loadAttemptAnalytics()).length;
  return pendingQ + pendingAttempts;
}
