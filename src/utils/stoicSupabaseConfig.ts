/**
 * Pure, dependency-free Supabase URL and publishable/anon key validators.
 * Keeps browser client initialization safe and catches common misconfigurations
 * (like pasting a bare project ref ID into the URL or Publishable/Anon Key field).
 */

export const DEFAULT_SUPABASE_PROJECT_REF = 'jcobmmvwuaxzggzlobbc';
export const DEFAULT_SUPABASE_PROJECT_URL = `https://${DEFAULT_SUPABASE_PROJECT_REF}.supabase.co`;

export const SUPABASE_SCHEMA_MISSING_MESSAGE =
  'Supabase tables are not created yet on this project. Run db/supabase_schema.sql in Supabase Dashboard -> SQL Editor to enable cloud sync.';

const SUPABASE_REF_REGEX = /^[a-z0-9]{20}$/i;
const LEGACY_JWT_REGEX = /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

/**
 * Normalizes a Supabase URL or bare 20-char project reference ID into an HTTPS origin.
 * Returns '' if the input is empty or a placeholder.
 */
export function normalizeSupabaseProjectUrl(raw?: string | null): string {
  const trimmed = (raw || '').trim().replace(/\/+$/, '');
  if (!trimmed || trimmed === 'YOUR_SUPABASE_URL' || trimmed === 'MY_SUPABASE_URL') {
    return '';
  }

  // Convert bare Supabase project ref ID (e.g. "huhzxxftqnuxjzskxkff") into full HTTPS URL
  if (SUPABASE_REF_REGEX.test(trimmed)) {
    return `https://${trimmed.toLowerCase()}.supabase.co`;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

/**
 * Extracts the Supabase project ref ID from a normalized https://<ref>.supabase.co URL.
 */
export function extractSupabaseProjectRef(normalizedUrl?: string | null): string {
  if (!normalizedUrl) return '';
  try {
    const host = new URL(normalizedUrl).hostname;
    const match = host.match(/^([a-z0-9]{20})\.supabase\.co$/i);
    return match ? match[1].toLowerCase() : '';
  } catch {
    return '';
  }
}

/**
 * Validates that a browser-side Supabase key is a real publishable/anon key
 * (either modern `sb_publishable_...` or legacy JWT `eyJ...`) and NEVER a secret key or project ref.
 */
export function isValidSupabaseAnonKey(rawKey?: string | null, projectUrl?: string | null): boolean {
  return describeSupabaseKeyIssue(rawKey, projectUrl) === null;
}

/**
 * Returns a human-readable setup message when the publishable/anon key is missing or malformed,
 * or null when the key is valid for browser use.
 */
export function describeSupabaseKeyIssue(
  rawKey?: string | null,
  projectUrl?: string | null
): string | null {
  const trimmed = (rawKey || '').trim();
  if (!trimmed || trimmed === 'YOUR_SUPABASE_ANON_KEY' || trimmed === 'MY_SUPABASE_ANON_KEY') {
    return 'Add your Supabase Publishable/Anon Key (VITE_SUPABASE_ANON_KEY) from Project Settings -> API.';
  }

  if (trimmed.startsWith('sb_secret_')) {
    return 'Never use a secret/service_role key in the browser. Use your Publishable (sb_publishable_...) or legacy anon key instead.';
  }

  const ref = extractSupabaseProjectRef(projectUrl);
  if (
    SUPABASE_REF_REGEX.test(trimmed) ||
    (ref && trimmed.toLowerCase() === ref.toLowerCase())
  ) {
    return `The value "${trimmed}" looks like a Supabase project ref ID, not a Publishable/Anon Key. Copy the key starting with "sb_publishable_" or "eyJ..." from Supabase Dashboard -> Project Settings -> API.`;
  }

  if (trimmed.startsWith('sb_publishable_') && trimmed.length >= 24) {
    return null;
  }

  if (LEGACY_JWT_REGEX.test(trimmed)) {
    return null;
  }

  return 'VITE_SUPABASE_ANON_KEY must be a valid Supabase Publishable key (sb_publishable_...) or legacy anon JWT (eyJ...).';
}

export interface SupabaseErrorLike {
  code?: string | null;
  message?: string | null;
  details?: string | null;
  hint?: string | null;
}

/**
 * Detects PostgREST / PostgreSQL errors caused by tables or RPC functions
 * not yet existing because db/supabase_schema.sql has not been run yet.
 */
export function isMissingSupabaseSchemaError(err?: SupabaseErrorLike | null): boolean {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  if (code === 'PGRST205' || code === 'PGRST202' || code === '42P01' || code === '42883') {
    return true;
  }
  const msg = String(err.message || '').toLowerCase();
  return (
    (msg.includes('could not find the table') && msg.includes('schema cache')) ||
    (msg.includes('could not find the function') && msg.includes('schema cache')) ||
    (msg.includes('relation') && msg.includes('does not exist'))
  );
}

/**
 * Returns a clear, actionable message for missing-table errors, or falls back to the original message.
 */
export function formatSupabaseError(
  err?: SupabaseErrorLike | null,
  fallback = 'Unable to reach Supabase right now.'
): string {
  if (isMissingSupabaseSchemaError(err)) {
    return SUPABASE_SCHEMA_MISSING_MESSAGE;
  }
  const msg = String(err?.message || '').trim();
  return msg || fallback;
}
