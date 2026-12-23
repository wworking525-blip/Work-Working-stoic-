import { safeGetStorageItem, safeSetStorageItem } from './userStore';

export type PhysioCardColor = 'sky' | 'emerald' | 'amber' | 'rose' | 'violet';

export interface PhysioStudyCard {
  id: string;
  structureId: string;
  structureName: string;
  region: string;
  color: PhysioCardColor;
  origin?: string;
  insertion?: string;
  nerve?: string;
  action?: string;
  specialTest?: string;
  notes: string;
  tags: string[];
  updatedAt: string;
}

export interface StudyCardSaveResult {
  cards: PhysioStudyCard[];
  saved: boolean;
  error?: string;
}

const STORAGE_KEY = 'stoic_physio_study_cards_v1';
const VALID_COLORS = new Set<PhysioCardColor>(['sky', 'emerald', 'amber', 'rose', 'violet']);

export const MAX_STUDY_CARDS = 200;
export const MAX_FIELD_LENGTH = 240;
export const MAX_NOTES_LENGTH = 2000;
export const MAX_TAGS = 12;
export const MAX_TAG_LENGTH = 40;

export const CARD_COLOR_STYLES: Record<
  PhysioCardColor,
  { bg: string; border: string; badge: string; dot: string; label: string }
> = {
  sky: { bg: 'bg-sky-50', border: 'border-sky-200', badge: 'bg-sky-100 text-sky-900', dot: 'bg-sky-500', label: 'Blue' },
  emerald: { bg: 'bg-emerald-50', border: 'border-emerald-200', badge: 'bg-emerald-100 text-emerald-900', dot: 'bg-emerald-500', label: 'Mint' },
  amber: { bg: 'bg-amber-50', border: 'border-amber-200', badge: 'bg-amber-100 text-amber-900', dot: 'bg-amber-500', label: 'Amber' },
  rose: { bg: 'bg-rose-50', border: 'border-rose-200', badge: 'bg-rose-100 text-rose-900', dot: 'bg-rose-500', label: 'Coral' },
  violet: { bg: 'bg-violet-50', border: 'border-violet-200', badge: 'bg-violet-100 text-violet-900', dot: 'bg-violet-500', label: 'Lavender' },
};

function sanitizeOptionalText(value: unknown, maxLen = MAX_FIELD_LENGTH): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : undefined;
}

function sanitizeTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const tag = item.trim().slice(0, MAX_TAG_LENGTH);
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
    if (out.length >= MAX_TAGS) break;
  }
  return out;
}

function parseStudyCard(raw: unknown): PhysioStudyCard | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id = sanitizeOptionalText(obj.id, 120);
  const structureName = sanitizeOptionalText(obj.structureName, MAX_FIELD_LENGTH);
  if (!id || !structureName) return null;

  const structureId =
    sanitizeOptionalText(obj.structureId, 160) ||
    structureName.toLowerCase().replace(/\s+/g, '_');
  const region = sanitizeOptionalText(obj.region, 60) || 'general';
  const color: PhysioCardColor =
    typeof obj.color === 'string' && VALID_COLORS.has(obj.color as PhysioCardColor)
      ? (obj.color as PhysioCardColor)
      : 'sky';
  const notes = typeof obj.notes === 'string' ? obj.notes.trim().slice(0, MAX_NOTES_LENGTH) : '';
  const updatedAt = sanitizeOptionalText(obj.updatedAt, 64) || new Date().toISOString();

  return {
    id,
    structureId,
    structureName,
    region,
    color,
    origin: sanitizeOptionalText(obj.origin),
    insertion: sanitizeOptionalText(obj.insertion),
    nerve: sanitizeOptionalText(obj.nerve),
    action: sanitizeOptionalText(obj.action),
    specialTest: sanitizeOptionalText(obj.specialTest),
    notes,
    tags: sanitizeTags(obj.tags),
    updatedAt,
  };
}

export function loadPhysioStudyCards(): PhysioStudyCard[] {
  const raw = safeGetStorageItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: PhysioStudyCard[] = [];
    for (const item of parsed) {
      const card = parseStudyCard(item);
      if (card) valid.push(card);
      if (valid.length >= MAX_STUDY_CARDS) break;
    }
    return valid;
  } catch {
    return [];
  }
}

export function savePhysioStudyCards(cards: PhysioStudyCard[]): boolean {
  try {
    return safeSetStorageItem(STORAGE_KEY, JSON.stringify(cards.slice(0, MAX_STUDY_CARDS)));
  } catch {
    return false;
  }
}

export async function addPhysioStudyCard(
  card: Omit<PhysioStudyCard, 'id' | 'updatedAt'>,
  _syncToCloud = false
): Promise<StudyCardSaveResult> {
  const existing = loadPhysioStudyCards();
  if (existing.length >= MAX_STUDY_CARDS) {
    return {
      cards: existing,
      saved: false,
      error: `Study card limit reached (${MAX_STUDY_CARDS}). Delete an older card before adding a new one.`,
    };
  }

  const structureName = sanitizeOptionalText(card.structureName, MAX_FIELD_LENGTH);
  if (!structureName) {
    return {
      cards: existing,
      saved: false,
      error: 'Structure name is required.',
    };
  }

  const next: PhysioStudyCard = {
    id: `pcard-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    structureId:
      sanitizeOptionalText(card.structureId, 160) ||
      structureName.toLowerCase().replace(/\s+/g, '_'),
    structureName,
    region: sanitizeOptionalText(card.region, 60) || 'general',
    color: VALID_COLORS.has(card.color) ? card.color : 'sky',
    origin: sanitizeOptionalText(card.origin),
    insertion: sanitizeOptionalText(card.insertion),
    nerve: sanitizeOptionalText(card.nerve),
    action: sanitizeOptionalText(card.action),
    specialTest: sanitizeOptionalText(card.specialTest),
    notes: typeof card.notes === 'string' ? card.notes.trim().slice(0, MAX_NOTES_LENGTH) : '',
    tags: sanitizeTags(card.tags),
    updatedAt: new Date().toISOString(),
  };

  const updated = [next, ...existing];
  const saved = savePhysioStudyCards(updated);
  if (!saved) {
    return {
      cards: existing,
      saved: false,
      error: 'Could not save to browser storage (quota full or storage blocked).',
    };
  }

  return { cards: updated, saved: true };
}

export function deletePhysioStudyCard(cardId: string): StudyCardSaveResult {
  const existing = loadPhysioStudyCards();
  const updated = existing.filter((c) => c.id !== cardId);
  const saved = savePhysioStudyCards(updated);
  if (!saved) {
    return {
      cards: existing,
      saved: false,
      error: 'Could not update browser storage. Please check storage permissions.',
    };
  }
  return { cards: updated, saved: true };
}
