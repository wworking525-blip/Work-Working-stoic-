import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  EdgeCacheStore,
  resolveCloudflareAssetUrl,
  resolveSupabaseConfig,
  buildSupabaseEndpointUrl,
  buildSupabaseHeaders,
  buildCloudflareKvUrl,
  buildCloudflarePurgeUrl,
} from './cloudEdgeApi';

describe('cloudEdgeApi & EdgeCacheStore', () => {
  it('stores, retrieves, expires, and evicts entries with LRU semantics', () => {
    const cache = new EdgeCacheStore<string>(10);
    cache.set('k1', 'v1', 5000, 1000);
    assert.equal(cache.get('k1', 2000), 'v1');
    assert.equal(cache.get('missing', 2000), undefined);
    // Expired
    assert.equal(cache.get('k1', 7000), undefined);

    const stats = cache.getStats();
    assert.equal(stats.hits, 1);
    assert.equal(stats.misses, 2);
  });

  it('evicts the oldest key when capacity is reached', () => {
    const cache = new EdgeCacheStore<number>(10);
    for (let i = 0; i < 11; i++) {
      cache.set(`item-${i}`, i, 60_000, 1000 + i);
    }
    assert.equal(cache.get('item-0', 2000), undefined);
    assert.equal(cache.get('item-10', 2000), 10);
  });

  it('resolves Cloudflare R2 asset URLs and falls back safely to local path', () => {
    assert.equal(
      resolveCloudflareAssetUrl('/models/muscles.glb', 'https://cdn.example.r2.dev/'),
      'https://cdn.example.r2.dev/models/muscles.glb'
    );
    assert.equal(
      resolveCloudflareAssetUrl('models/skeleton.glb', ''),
      '/models/skeleton.glb'
    );
  });

  it('builds sanitized Supabase PostgREST endpoint URLs and auth headers', () => {
    const url = buildSupabaseEndpointUrl(
      'https://xyz.supabase.co/',
      'study_notes',
      'select=*&limit=20'
    );
    assert.equal(url, 'https://xyz.supabase.co/rest/v1/study_notes?select=*&limit=20');

    const modernHeaders = buildSupabaseHeaders('sb_secret_test123', 'return=representation');
    assert.equal(modernHeaders.apikey, 'sb_secret_test123');
    assert.equal(modernHeaders.Authorization, undefined);
    assert.equal(modernHeaders.Prefer, 'return=representation');

    const modernWithUserToken = buildSupabaseHeaders('sb_publishable_test', undefined, 'user.jwt.token');
    assert.equal(modernWithUserToken.apikey, 'sb_publishable_test');
    assert.equal(modernWithUserToken.Authorization, 'Bearer user.jwt.token');
  });

  it('resolves modern Supabase keys and derives JWKS URL fallback', () => {
    const resolved = resolveSupabaseConfig({
      SUPABASE_URL: 'https://demo.supabase.co/',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abc',
      SUPABASE_SECRET_KEY: 'sb_secret_xyz',
    });
    assert.equal(resolved.configured, true);
    assert.equal(resolved.key, 'sb_secret_xyz');
    assert.equal(resolved.keyFormat, 'modern');
    assert.equal(resolved.jwksUrl, 'https://demo.supabase.co/auth/v1/.well-known/jwks.json');
  });

  it('builds Cloudflare KV and Zone Cache Purge URLs cleanly', () => {
    assert.equal(
      buildCloudflareKvUrl('acct1', 'ns1', 'pubmed:cardiac biomechanics'),
      'https://api.cloudflare.com/client/v4/accounts/acct1/storage/kv/namespaces/ns1/values/pubmed%3Acardiac%20biomechanics'
    );
    assert.equal(
      buildCloudflarePurgeUrl('zone-99'),
      'https://api.cloudflare.com/client/v4/zones/zone-99/purge_cache'
    );
  });
});
