/**
 * TA2 dictionary alias mappings for male Z-Anatomy meshes whose raw mesh names
 * differ slightly in spelling or phrasing from `public/data/ta2_dictionary.json`.
 */
export const MALE_TA2_ALIAS_MAP: Record<string, string> = {
  'subfacial prepatellar bursa': 'subfascial prepatellar bursa',
  'trochanteric bursa of gluteus medius muscle': 'trochanteric bursae of gluteus medius muscle',
  'tendon sheath of tibialis anterior': 'tendon sheath of tibialis anterior muscle',
  'tendon sheath of extensors carpi radialis': 'tendon sheath of extensor carpi radialis',
  'cruciform part of fibrous sheath of digit of hand': 'cruciform part of fibrous sheath',
};

export interface TA2Entry {
  id?: string;
  en?: string;
  la?: string;
  fr?: string;
  es?: string;
  pt?: string;
  it?: string;
}

/**
 * Resolves a male Z-Anatomy mesh name against `ta2_dictionary.json`, handling
 * `.l` / `.r` lateral suffixes, parentheses, and spelling/phrasing aliases.
 */
export function lookupMaleTa2Entry(
  meshName: string,
  cleanedName: string,
  ta2Dictionary: Record<string, TA2Entry>
): TA2Entry | undefined {
  const bareName = meshName.replace(/\.[lr]$/i, '').replace(/^\(|\)$/g, '').trim();
  const lowerCleaned = cleanedName.toLowerCase();
  const lowerBare = bareName.toLowerCase();
  const alias = MALE_TA2_ALIAS_MAP[lowerBare];

  return (
    ta2Dictionary[lowerCleaned] ||
    ta2Dictionary[lowerBare] ||
    (alias ? ta2Dictionary[alias] : undefined) ||
    ta2Dictionary[cleanedName] ||
    ta2Dictionary[bareName] ||
    ta2Dictionary[meshName.toLowerCase()]
  );
}
