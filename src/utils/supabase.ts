import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { safeFetchJson } from './safeFetch';
import { safeGetStorageItem, safeSetStorageItem } from './userStore';

// Environment credentials with fallback placeholders
const SUPABASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) ||
  (typeof process !== 'undefined' && process.env?.SUPABASE_URL) ||
  'https://hkmvmsjovkwhlpxvzkou.supabase.co';

const SUPABASE_ANON_KEY =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) ||
  (typeof process !== 'undefined' && process.env?.SUPABASE_ANON_KEY) ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhrbXZtc2pvdmt3aGxweHZ6a291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3MDk4NTYwMDAsImV4cCI6MjAyNTQzMjAwMH0.placeholder';

export interface SupabaseStudyNote {
  id: string;
  title: string;
  content: string;
  category: 'Anatomy' | 'Physiology' | 'Pathology' | 'Pharmacology' | 'High-Yield';
  system?: string;
  tags?: string[];
  pinned?: boolean;
  color?: string;
  created_at?: string;
  updated_at?: string;
}

export interface SupabaseQuizRecord {
  id: string;
  topic: string;
  system: string;
  score: number;
  total_questions: number;
  percentage: number;
  details?: any;
  created_at?: string;
}

export interface SupabaseBookmark {
  id: string;
  part_id: string;
  part_name: string;
  system: string;
  notes?: string;
  created_at?: string;
}

export interface SupabaseStatus {
  isConfigured: boolean;
  connected: boolean;
  url: string;
  mode: 'cloud' | 'local_fallback';
  lastSyncTime?: string;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    SUPABASE_URL &&
      SUPABASE_ANON_KEY &&
      !SUPABASE_ANON_KEY.includes('placeholder') &&
      !SUPABASE_URL.includes('placeholder')
  );
}

// Global Supabase Client
let clientInstance: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (clientInstance) return clientInstance;

  try {
    const isBrowser = typeof window !== 'undefined';
    clientInstance = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: isBrowser,
        autoRefreshToken: isBrowser,
      },
    });
  } catch (err) {
    console.warn('[STOIC Supabase] Client init fallback mode:', err);
  }

  return clientInstance;
}

// Safe storage helper for both browser and Node.js testing environments
const memoryStore: Record<string, string> = {};

function safeGetItem(key: string): string | null {
  const val = safeGetStorageItem(key);
  if (val !== null) return val;
  return memoryStore[key] || null;
}

function safeSetItem(key: string, value: string): void {
  safeSetStorageItem(key, value);
  memoryStore[key] = value;
}

function safeParseArray<T>(raw: string | null): T[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

// Local Storage Fallback Keys
const STORAGE_KEYS = {
  NOTES: 'stoic_supabase_notes',
  QUIZZES: 'stoic_supabase_quizzes',
  BOOKMARKS: 'stoic_supabase_bookmarks',
};

// Check connectivity & status
export async function checkSupabaseStatus(): Promise<SupabaseStatus> {
  if (!isSupabaseConfigured()) {
    return {
      isConfigured: false,
      connected: false,
      url: SUPABASE_URL,
      mode: 'local_fallback',
      lastSyncTime: new Date().toISOString(),
    };
  }

  try {
    const client = getSupabaseClient();
    if (!client) throw new Error('Client unavailable');

    // Quick lightweight ping
    const { error } = await client.from('study_notes').select('id').limit(1);
    if (error && error.code !== 'PGRST116') {
      return {
        isConfigured: true,
        connected: false,
        url: SUPABASE_URL,
        mode: 'local_fallback',
        lastSyncTime: new Date().toISOString(),
      };
    }

    return {
      isConfigured: true,
      connected: true,
      url: SUPABASE_URL,
      mode: 'cloud',
      lastSyncTime: new Date().toISOString(),
    };
  } catch {
    return {
      isConfigured: true,
      connected: false,
      url: SUPABASE_URL,
      mode: 'local_fallback',
      lastSyncTime: new Date().toISOString(),
    };
  }
}

// ==========================================
// STUDY NOTES API (Supabase + Local Cache)
// ==========================================

async function getBrowserAuthHeaders(): Promise<Record<string, string>> {
  if (typeof window === 'undefined') return {};
  try {
    const { getAuthHeaders } = await import('./firebase');
    return await getAuthHeaders();
  } catch {
    return {};
  }
}

export async function fetchSupabaseNotes(): Promise<SupabaseStudyNote[]> {
  if (typeof window !== 'undefined') {
    const authHeaders = await getBrowserAuthHeaders();
    if (authHeaders.Authorization) {
      const res = await safeFetchJson<{ notes?: SupabaseStudyNote[] }>('/api/supabase/notes', {
        headers: authHeaders,
        timeoutMs: 8000,
      });
      if (res.ok && res.data && Array.isArray(res.data.notes)) {
        safeSetItem(STORAGE_KEYS.NOTES, JSON.stringify(res.data.notes));
        return res.data.notes;
      }
    }
  }

  // 2. Try direct Supabase client
  try {
    const client = getSupabaseClient();
    if (client) {
      const { data, error } = await client
        .from('study_notes')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && data && data.length > 0) {
        safeSetItem(STORAGE_KEYS.NOTES, JSON.stringify(data));
        return data as SupabaseStudyNote[];
      }
    }
  } catch {
    // Proceed to storage
  }

  // 3. Fallback to safe storage
  return safeParseArray<SupabaseStudyNote>(safeGetItem(STORAGE_KEYS.NOTES));
}

export async function saveSupabaseNote(note: Partial<SupabaseStudyNote>): Promise<SupabaseStudyNote> {
  const newNote: SupabaseStudyNote = {
    id: note.id || `sn-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    title: note.title || 'Untitled Note',
    content: note.content || '',
    category: note.category || 'Anatomy',
    system: note.system || 'general',
    tags: note.tags || [],
    pinned: Boolean(note.pinned),
    color: note.color || '#e0e7ff',
    created_at: note.created_at || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  // 1. Save to local safe storage immediately without overwriting unsynced local notes
  try {
    const existing = safeParseArray<SupabaseStudyNote>(safeGetItem(STORAGE_KEYS.NOTES));
    const updated = [newNote, ...existing.filter((n) => n.id !== newNote.id)];
    safeSetItem(STORAGE_KEYS.NOTES, JSON.stringify(updated));
  } catch (err) {
    console.warn('[STOIC Supabase] Local save warning:', err);
  }

  // 2. Try saving to backend server proxy
  if (typeof window !== 'undefined') {
    const authHeaders = await getBrowserAuthHeaders();
    if (authHeaders.Authorization) {
      await safeFetchJson('/api/supabase/notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify(newNote),
        timeoutMs: 8000,
      });
    }
  }

  // 3. Try direct Supabase upsert
  try {
    const client = getSupabaseClient();
    if (client) {
      await client.from('study_notes').upsert(newNote);
    }
  } catch {
    // Ignore error in offline mode
  }

  return newNote;
}

export async function deleteSupabaseNote(id: string): Promise<boolean> {
  // Update safe storage
  const notes = safeParseArray<SupabaseStudyNote>(safeGetItem(STORAGE_KEYS.NOTES));
  if (notes.length > 0) {
    const filtered = notes.filter((n) => n.id !== id);
    safeSetItem(STORAGE_KEYS.NOTES, JSON.stringify(filtered));
  }

  // Proxy call
  if (typeof window !== 'undefined') {
    const authHeaders = await getBrowserAuthHeaders();
    if (authHeaders.Authorization) {
      await safeFetchJson(`/api/supabase/notes/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: authHeaders,
        timeoutMs: 8000,
      });
    }
  }

  // Supabase delete
  try {
    const client = getSupabaseClient();
    if (client) {
      await client.from('study_notes').delete().eq('id', id);
    }
  } catch {
    // ignore
  }

  return true;
}

// ==========================================
// QUIZ ATTEMPTS API (Supabase + Local Cache)
// ==========================================

export async function recordSupabaseQuiz(record: Omit<SupabaseQuizRecord, 'id' | 'created_at'>): Promise<SupabaseQuizRecord> {
  const newRecord: SupabaseQuizRecord = {
    id: `qz-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    ...record,
    created_at: new Date().toISOString(),
  };

  // Safe storage
  const existing = safeParseArray<SupabaseQuizRecord>(safeGetItem(STORAGE_KEYS.QUIZZES));
  safeSetItem(STORAGE_KEYS.QUIZZES, JSON.stringify([newRecord, ...existing].slice(0, 100)));

  // Backend proxy
  if (typeof window !== 'undefined') {
    const authHeaders = await getBrowserAuthHeaders();
    if (authHeaders.Authorization) {
      await safeFetchJson('/api/supabase/quizzes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify(newRecord),
        timeoutMs: 8000,
      });
    }
  }

  // Supabase direct
  try {
    const client = getSupabaseClient();
    if (client) {
      await client.from('quiz_attempts').insert(newRecord);
    }
  } catch {
    // ignore
  }

  return newRecord;
}

export async function fetchSupabaseQuizzes(): Promise<SupabaseQuizRecord[]> {
  if (typeof window !== 'undefined') {
    const authHeaders = await getBrowserAuthHeaders();
    if (authHeaders.Authorization) {
      const res = await safeFetchJson<{ quizzes?: SupabaseQuizRecord[] }>('/api/supabase/quizzes', {
        headers: authHeaders,
        timeoutMs: 8000,
      });
      if (res.ok && res.data && Array.isArray(res.data.quizzes)) {
        safeSetItem(STORAGE_KEYS.QUIZZES, JSON.stringify(res.data.quizzes.slice(0, 100)));
        return res.data.quizzes;
      }
    }
  }

  return safeParseArray<SupabaseQuizRecord>(safeGetItem(STORAGE_KEYS.QUIZZES));
}

// ==========================================
// ANATOMICAL BOOKMARKS API
// ==========================================

export async function saveSupabaseBookmark(bookmark: Omit<SupabaseBookmark, 'id' | 'created_at'>): Promise<SupabaseBookmark> {
  const newBookmark: SupabaseBookmark = {
    id: `bm-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    ...bookmark,
    created_at: new Date().toISOString(),
  };

  const existing = safeParseArray<SupabaseBookmark>(safeGetItem(STORAGE_KEYS.BOOKMARKS));
  const filtered = existing.filter((b) => b.part_id !== newBookmark.part_id);
  safeSetItem(STORAGE_KEYS.BOOKMARKS, JSON.stringify([newBookmark, ...filtered].slice(0, 100)));

  if (typeof window !== 'undefined') {
    const authHeaders = await getBrowserAuthHeaders();
    if (authHeaders.Authorization) {
      await safeFetchJson('/api/supabase/bookmarks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify(newBookmark),
        timeoutMs: 8000,
      });
    }
  }

  return newBookmark;
}

export async function fetchSupabaseBookmarks(): Promise<SupabaseBookmark[]> {
  if (typeof window !== 'undefined') {
    const authHeaders = await getBrowserAuthHeaders();
    if (authHeaders.Authorization) {
      const res = await safeFetchJson<{ bookmarks?: SupabaseBookmark[] }>('/api/supabase/bookmarks', {
        headers: authHeaders,
        timeoutMs: 8000,
      });
      if (res.ok && res.data && Array.isArray(res.data.bookmarks)) {
        safeSetItem(STORAGE_KEYS.BOOKMARKS, JSON.stringify(res.data.bookmarks.slice(0, 100)));
        return res.data.bookmarks;
      }
    }
  }

  return safeParseArray<SupabaseBookmark>(safeGetItem(STORAGE_KEYS.BOOKMARKS));
}
