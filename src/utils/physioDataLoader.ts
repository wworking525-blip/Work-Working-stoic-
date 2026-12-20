import type { PhysioRegionId } from './physioFilter';

export interface PhysioSpecialTest {
  name: string;
  purpose: string;
}

export interface PhysioStructureEntry {
  id: string;
  name: string;
  aliases: string[];
  system: 'bones' | 'muscles' | 'joints' | 'nerves';
  region: Exclude<PhysioRegionId, 'all'>;
  origin: string;
  insertion: string;
  innervation: string;
  bloodSupply: string;
  actions: {
    primary: string;
    secondary: string;
    agonists: string[];
    antagonists: string[];
  };
  romReference: string;
  palpation: string;
  injuriesAndRedFlags: string[];
  specialTests: PhysioSpecialTest[];
  rehabProgression: {
    acute: string;
    mobility: string;
    strengthening: string;
  };
  linkedRoots: string[];
}

export interface NeuroRootEntry {
  root: string;
  region: Exclude<PhysioRegionId, 'all'>;
  dermatome: string;
  myotome: string;
  myotomeTest: string;
  reflex: string;
  nerves: string[];
  clinicalNote: string;
}

export interface PhysioQuizCard {
  id: string;
  category: 'Muscle Actions' | 'Special Tests' | 'Nerves & Roots' | 'Injuries & Red Flags';
  region: Exclude<PhysioRegionId, 'all'>;
  question: string;
  options: string[];
  answerIndex: number;
  pearl: string;
}

let structuresPromise: Promise<PhysioStructureEntry[]> | null = null;
let neuroRootsPromise: Promise<NeuroRootEntry[]> | null = null;
let quizCardsPromise: Promise<PhysioQuizCard[]> | null = null;

/** Lazy-loaded via dynamic import() so static physio JSON never bloats the initial bundle. */
export function loadPhysioStructures(): Promise<PhysioStructureEntry[]> {
  if (!structuresPromise) {
    structuresPromise = import('../data/physio/structures.json').then(
      (mod) => mod.default as PhysioStructureEntry[]
    );
  }
  return structuresPromise;
}

export function loadNeuroRoots(): Promise<NeuroRootEntry[]> {
  if (!neuroRootsPromise) {
    neuroRootsPromise = import('../data/physio/neuro_roots.json').then(
      (mod) => mod.default as NeuroRootEntry[]
    );
  }
  return neuroRootsPromise;
}

export function loadPhysioQuizCards(): Promise<PhysioQuizCard[]> {
  if (!quizCardsPromise) {
    quizCardsPromise = import('../data/physio/quiz_cards.json').then(
      (mod) => mod.default as PhysioQuizCard[]
    );
  }
  return quizCardsPromise;
}

function normalizeTerm(str: string): string {
  return str
    .toLowerCase()
    .replace(/\.(l|r)$/i, '')
    .replace(/\((left|right)\)/gi, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export async function findPhysioStructureForPart(
  partId: string,
  partName: string
): Promise<PhysioStructureEntry | null> {
  const entries = await loadPhysioStructures();
  const normId = normalizeTerm(partId);
  const normName = normalizeTerm(partName);

  // 1. Exact ID / name / alias match
  for (const entry of entries) {
    const eName = normalizeTerm(entry.name);
    if (normId === normalizeTerm(entry.id) || normName === eName) return entry;
    for (const alias of entry.aliases) {
      const nAlias = normalizeTerm(alias);
      if (normId === nAlias || normName === nAlias) return entry;
    }
  }

  // 2. Substring match favoring longer (more specific) aliases
  let bestMatch: PhysioStructureEntry | null = null;
  let bestScore = 0;

  for (const entry of entries) {
    const candidates = [entry.name, ...entry.aliases];
    for (const cand of candidates) {
      const nCand = normalizeTerm(cand);
      if (nCand.length < 3) continue;
      if (
        normName.includes(nCand) ||
        normId.includes(nCand) ||
        (normName.length >= 5 && nCand.includes(normName))
      ) {
        const score = nCand.length;
        if (score > bestScore) {
          bestScore = score;
          bestMatch = entry;
        }
      }
    }
  }

  return bestMatch;
}
