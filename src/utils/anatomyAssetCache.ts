import { safeFetchJson } from './safeFetch';
import type { FemaleCatalogEntry } from './femaleAnatomyCatalog';

export type Ta2DictionaryMap = Record<
  string,
  { id?: string; en?: string; la?: string; fr?: string; es?: string; pt?: string; it?: string }
>;

export type LexiconMap = Record<string, { la?: string; official?: boolean }>;
export type SystemsMap = Record<string, string[]>;
export type DefinitionsMap = Record<string, string>;

// Module-level shared promise cache so AnatomyExplorer and AnatomyCanvas3D
// never double-fetch the same JSON datasets or re-parse megabytes of data.
const cache = new Map<string, Promise<unknown>>();

function fetchCachedJson<T>(url: string, timeoutMs = 15000): Promise<T | null> {
  const existing = cache.get(url);
  if (existing) return existing as Promise<T | null>;

  const promise = safeFetchJson<T>(url, { timeoutMs })
    .then((res) => (res.ok && res.data ? res.data : null))
    .catch(() => null)
    .then((data) => {
      // Allow retrying later if a transient network failure returned null
      if (data === null) cache.delete(url);
      return data;
    });

  cache.set(url, promise);
  return promise;
}

export function loadSystemsMap(): Promise<SystemsMap | null> {
  return fetchCachedJson<SystemsMap>('/data/systems.json', 12000);
}

export function loadLexiconMap(): Promise<LexiconMap | null> {
  return fetchCachedJson<LexiconMap>('/data/lexicon.json', 12000);
}

export function loadDefinitionsMap(): Promise<DefinitionsMap | null> {
  return fetchCachedJson<DefinitionsMap>('/data/definitions.json', 15000);
}

export function loadTa2Dictionary(): Promise<Ta2DictionaryMap | null> {
  return fetchCachedJson<Ta2DictionaryMap>('/data/ta2_dictionary.json', 20000);
}

export function loadFemaleCatalog(): Promise<FemaleCatalogEntry[] | null> {
  return fetchCachedJson<FemaleCatalogEntry[]>('/models/female/catalog.json', 12000);
}
