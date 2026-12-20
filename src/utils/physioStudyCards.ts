import { safeGetStorageItem, safeSetStorageItem } from './userStore';
import { getSupabaseClient, isSupabaseConfigured } from './supabase';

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

const STORAGE_KEY = 'stoic_physio_study_cards_v1';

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

export function loadPhysioStudyCards(): PhysioStudyCard[] {
  const raw = safeGetStorageItem(STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PhysioStudyCard[]) : [];
  } catch {
    return [];
  }
}

export function savePhysioStudyCards(cards: PhysioStudyCard[]): void {
  safeSetStorageItem(STORAGE_KEY, JSON.stringify(cards));
}

export async function addPhysioStudyCard(
  card: Omit<PhysioStudyCard, 'id' | 'updatedAt'>,
  syncToCloud = false
): Promise<PhysioStudyCard[]> {
  const existing = loadPhysioStudyCards();
  const next: PhysioStudyCard = {
    ...card,
    id: `pcard-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    updatedAt: new Date().toISOString(),
  };
  const updated = [next, ...existing];
  savePhysioStudyCards(updated);

  // Only sync lightweight text note to Supabase if explicitly configured and authenticated
  if (syncToCloud && isSupabaseConfigured()) {
    try {
      const client = getSupabaseClient();
      if (client) {
        const contentLines = [
          card.origin ? `Origin: ${card.origin}` : '',
          card.insertion ? `Insertion: ${card.insertion}` : '',
          card.nerve ? `Nerve: ${card.nerve}` : '',
          card.action ? `Action: ${card.action}` : '',
          card.specialTest ? `Special Test: ${card.specialTest}` : '',
          card.notes ? `Notes: ${card.notes}` : '',
        ].filter(Boolean);
        await client.from('study_notes').insert({
          id: next.id,
          title: `Physio Card: ${card.structureName}`,
          content: contentLines.join('\n'),
          category: 'Anatomy',
          tags: ['physio-card', card.region, ...card.tags],
        });
      }
    } catch {
      // Silently keep local copy if cloud table unavailable
    }
  }

  return updated;
}

export function deletePhysioStudyCard(cardId: string): PhysioStudyCard[] {
  const updated = loadPhysioStudyCards().filter((c) => c.id !== cardId);
  savePhysioStudyCards(updated);
  return updated;
}
