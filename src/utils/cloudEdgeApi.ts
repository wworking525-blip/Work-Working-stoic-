/**
 * Pure helper utilities for Supabase REST/Storage APIs, Cloudflare Workers KV/R2 Edge APIs,
 * and bounded TTL Edge Caching (zero external dependencies, unit-testable).
 */

export interface EdgeCacheStats {
  size: number;
  maxEntries: number;
  hits: number;
  misses: number;
  hitRate: number;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export class EdgeCacheStore<T = unknown> {
  private readonly store = new Map<string, CacheEntry<T>>();
  private readonly maxEntries: number;
  private hits = 0;
  private misses = 0;

  constructor(maxEntries: number = 250) {
    this.maxEntries = Math.max(10, maxEntries);
  }

  get(key: string, now: number = Date.now()): T | undefined {
    const entry = this.store.get(key);
    if (!entry) {
      this.misses += 1;
      return undefined;
    }
    if (entry.expiresAt <= now) {
      this.store.delete(key);
      this.misses += 1;
      return undefined;
    }
    // Refresh LRU order
    this.store.delete(key);
    this.store.set(key, entry);
    this.hits += 1;
    return entry.value;
  }

  set(key: string, value: T, ttlMs: number = 300_000, now: number = Date.now()): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, {
      value,
      expiresAt: now + Math.max(1000, ttlMs),
    });
  }

  delete(key: string): boolean {
    return this.store.delete(key);
  }

  clear(): void {
    this.store.clear();
  }

  getStats(): EdgeCacheStats {
    const total = this.hits + this.misses;
    return {
      size: this.store.size,
      maxEntries: this.maxEntries,
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? Number(((this.hits / total) * 100).toFixed(1)) : 0,
    };
  }
}

export function normalizeBaseUrl(url?: string | null): string {
  if (!url) return '';
  return url.trim().replace(/\/+$/, '');
}

export function resolveCloudflareAssetUrl(
  assetPath: string,
  r2PublicUrl?: string | null
): string {
  const normalizedAsset = assetPath.startsWith('/') ? assetPath : `/${assetPath}`;
  const base = normalizeBaseUrl(r2PublicUrl);
  if (!base) return normalizedAsset;
  return `${base}${normalizedAsset}`;
}

export function buildSupabaseEndpointUrl(
  supabaseUrl: string,
  table: string,
  queryString: string = ''
): string {
  const base = normalizeBaseUrl(supabaseUrl);
  if (!base) return '';
  const cleanTable = table.replace(/[^a-zA-Z0-9_]/g, '');
  const cleanQuery = queryString ? (queryString.startsWith('?') ? queryString : `?${queryString}`) : '';
  return `${base}/rest/v1/${cleanTable}${cleanQuery}`;
}

export interface ResolvedSupabaseConfig {
  url: string;
  key: string;
  publishableKey: string;
  secretKey: string;
  jwksUrl: string;
  bucket: string;
  keyFormat: 'modern' | 'legacy' | 'none';
  configured: boolean;
}

export function resolveSupabaseConfig(
  env: Record<string, string | undefined>
): ResolvedSupabaseConfig {
  const rawUrl = normalizeBaseUrl(env.SUPABASE_URL);
  const url = /^[a-z0-9]{20}$/i.test(rawUrl)
    ? `https://${rawUrl.toLowerCase()}.supabase.co`
    : rawUrl;
  const secretKey = (env.SUPABASE_SECRET_KEY || '').trim();
  const rawPublishableKey = (env.SUPABASE_PUBLISHABLE_KEY || '').trim();
  const publishableIsRefOrSecret =
    /^[a-z0-9]{20}$/i.test(rawPublishableKey) || rawPublishableKey.startsWith('sb_secret_');
  const publishableKey = publishableIsRefOrSecret ? '' : rawPublishableKey;
  const key = secretKey || publishableKey;
  const bucket = (env.SUPABASE_STORAGE_BUCKET || 'stoic-study-assets').trim();
  const jwksUrl =
    (env.SUPABASE_JWKS_URL || '').trim() ||
    (url ? `${url}/auth/v1/.well-known/jwks.json` : '');

  const keyFormat: ResolvedSupabaseConfig['keyFormat'] = !key
    ? 'none'
    : key.startsWith('sb_secret_') || key.startsWith('sb_publishable_')
      ? 'modern'
      : 'legacy';

  return {
    url,
    key,
    publishableKey,
    secretKey,
    jwksUrl,
    bucket,
    keyFormat,
    configured: Boolean(url && key),
  };
}

export function buildSupabaseHeaders(
  apiKey: string,
  prefer?: string,
  userAccessToken?: string
): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: apiKey,
    'Content-Type': 'application/json',
  };
  if (userAccessToken) {
    headers.Authorization = `Bearer ${userAccessToken}`;
  } else if (apiKey && !apiKey.startsWith('sb_secret_') && !apiKey.startsWith('sb_publishable_')) {
    headers.Authorization = `Bearer ${apiKey}`;
  }
  if (prefer) {
    headers.Prefer = prefer;
  }
  return headers;
}

export function buildCloudflareKvUrl(
  accountId: string,
  namespaceId: string,
  key: string
): string {
  const acct = encodeURIComponent(accountId.trim());
  const ns = encodeURIComponent(namespaceId.trim());
  const encodedKey = encodeURIComponent(key);
  return `https://api.cloudflare.com/client/v4/accounts/${acct}/storage/kv/namespaces/${ns}/values/${encodedKey}`;
}

export function buildCloudflarePurgeUrl(zoneId: string): string {
  const zone = encodeURIComponent(zoneId.trim());
  return `https://api.cloudflare.com/client/v4/zones/${zone}/purge_cache`;
}
