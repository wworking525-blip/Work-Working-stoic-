export type PhysioSystemFilter = 'all' | 'bones' | 'muscles' | 'joints' | 'nerves';

export type PhysioRegionFilter =
  | 'all'
  | 'cervical-spine'
  | 'shoulder'
  | 'elbow-wrist'
  | 'hip-pelvis'
  | 'knee'
  | 'ankle-foot';

export interface PhysioRehabProgression {
  acute: string;
  mobility: string;
  strengthening: string;
}

export interface PhysioStructureEntry {
  id: string;
  name: string;
  aliases: string[];
  system: Exclude<PhysioSystemFilter, 'all'>;
  region: Exclude<PhysioRegionFilter, 'all'>;
  depth: 'superficial' | 'deep';
  origin: string;
  insertion: string;
  innervation: string;
  roots: string[];
  bloodSupply: string;
  primaryAction: string;
  secondaryAction: string;
  agonist: string;
  antagonist: string;
  normalRom: string;
  palpation: string;
  injuries: string[];
  redFlags: string[];
  specialTests: string[];
  rehab: PhysioRehabProgression;
  tags: string[];
}

export interface DermatomeEntry {
  root: string;
  region: Exclude<PhysioRegionFilter, 'all'>;
  dermatome: string;
  myotome: string;
  reflex: string;
  peripheralNerves: string[];
  clinicalNote: string;
}

export interface PhysioQuizQuestion {
  id: string;
  category: string;
  region: Exclude<PhysioRegionFilter, 'all'>;
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
}

export type StudyCardColor = 'amber' | 'sky' | 'emerald' | 'rose' | 'violet';

export interface PhysioStudyCard {
  id: string;
  title: string;
  structureName: string;
  region: PhysioRegionFilter;
  system: PhysioSystemFilter;
  color: StudyCardColor;
  keyAction: string;
  innervation: string;
  clinicalNote: string;
  specialTests: string[];
  createdAt: string;
}

export interface ScreenLabelItem {
  id: string;
  label: string;
  x: number;
  y: number;
  priority?: number;
}

const STUDY_CARDS_STORAGE_KEY = 'stoic_physio_study_cards_v1';

// Lazy cached JSON loaders so static physio metadata stays out of initial bundle
let structuresCache: Promise<PhysioStructureEntry[]> | null = null;
let dermatomesCache: Promise<DermatomeEntry[]> | null = null;
let quizBankCache: Promise<PhysioQuizQuestion[]> | null = null;

export function loadPhysioStructures(): Promise<PhysioStructureEntry[]> {
  if (!structuresCache) {
    structuresCache = import('../data/physio/structures.json').then(
      (m) => (m.default || m) as PhysioStructureEntry[]
    );
  }
  return structuresCache;
}

export function loadDermatomes(): Promise<DermatomeEntry[]> {
  if (!dermatomesCache) {
    dermatomesCache = import('../data/physio/dermatomes.json').then(
      (m) => (m.default || m) as DermatomeEntry[]
    );
  }
  return dermatomesCache;
}

export function loadPhysioQuizBank(): Promise<PhysioQuizQuestion[]> {
  if (!quizBankCache) {
    quizBankCache = import('../data/physio/quiz-bank.json').then(
      (m) => (m.default || m) as PhysioQuizQuestion[]
    );
  }
  return quizBankCache;
}

export const PHYSIO_SYSTEM_OPTIONS: { id: PhysioSystemFilter; label: string }[] = [
  { id: 'all', label: 'All MSK' },
  { id: 'bones', label: 'Bones' },
  { id: 'muscles', label: 'Muscles' },
  { id: 'joints', label: 'Joints & Ligaments' },
  { id: 'nerves', label: 'Nerves' },
];

export const PHYSIO_REGION_OPTIONS: { id: PhysioRegionFilter; label: string }[] = [
  { id: 'all', label: 'Full Body' },
  { id: 'cervical-spine', label: 'Cervical/Spine' },
  { id: 'shoulder', label: 'Shoulder' },
  { id: 'elbow-wrist', label: 'Elbow/Wrist' },
  { id: 'hip-pelvis', label: 'Hip/Pelvis' },
  { id: 'knee', label: 'Knee' },
  { id: 'ankle-foot', label: 'Ankle/Foot' },
];

export const PHYSIO_REGION_FOCUS_TARGETS: Record<
  Exclude<PhysioRegionFilter, 'all'>,
  { rawName: string; layer: 'skeleton' | 'muscles' | 'joints' | 'nervous' }
> = {
  'cervical-spine': { rawName: 'Atlas (C1)', layer: 'skeleton' },
  shoulder: { rawName: 'Supraspinatus muscle.l', layer: 'muscles' },
  'elbow-wrist': { rawName: 'Biceps brachii muscle.l', layer: 'muscles' },
  'hip-pelvis': { rawName: 'Femur.l', layer: 'skeleton' },
  knee: { rawName: 'Patella.l', layer: 'skeleton' },
  'ankle-foot': { rawName: 'Tibia.l', layer: 'skeleton' },
};

/**
 * Deterministically shuffles quiz options per question id so the correct answer
 * is distributed evenly across A/B/C/D instead of staying stuck at option A.
 */
export function shuffleQuizOptions(
  question: PhysioQuizQuestion,
  salt = 0
): { options: string[]; answerIndex: number } {
  const tagged = question.options.map((text, idx) => ({
    text,
    isCorrect: idx === question.answer,
  }));

  // FNV-1a 32-bit hash + mulberry32 PRNG for uniform A/B/C/D distribution
  let h = 2166136261 ^ Math.imul(salt + 1, 2654435761);
  for (let i = 0; i < question.id.length; i += 1) {
    h ^= question.id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const nextRand = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x100000000;
  };

  for (let i = tagged.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1));
    [tagged[i], tagged[j]] = [tagged[j], tagged[i]];
  }

  return {
    options: tagged.map((t) => t.text),
    answerIndex: Math.max(0, tagged.findIndex((t) => t.isCorrect)),
  };
}

export function filterStudyCards(
  cards: PhysioStudyCard[],
  query: string,
  color: StudyCardColor | 'all' = 'all'
): PhysioStudyCard[] {
  const q = query.trim().toLowerCase();
  return cards.filter((c) => {
    if (color !== 'all' && c.color !== color) return false;
    if (!q) return true;
    return (
      c.title.toLowerCase().includes(q) ||
      c.structureName.toLowerCase().includes(q) ||
      c.keyAction.toLowerCase().includes(q) ||
      c.innervation.toLowerCase().includes(q) ||
      c.clinicalNote.toLowerCase().includes(q) ||
      c.specialTests.some((t) => t.toLowerCase().includes(q))
    );
  });
}

const REGION_KEYWORDS: Record<Exclude<PhysioRegionFilter, 'all'>, RegExp> = {
  'cervical-spine':
    /\b(cervical|atlas|axis|c[1-7]|vertebra|spine|spinal|thoracic|lumbar|sacr|sternocleidomastoid|scalene|trapezius|splenius|erector spinae|multifidus|longissimus|iliocostalis|rhomboid|levator scapulae|occipit|brachial plexus|intervertebral|disc|atlanto)\b/i,
  shoulder:
    /\b(shoulder|glenohumeral|scapula|clavic|acromio|coracoid|glenoid|rotator cuff|supraspinatus|infraspinatus|teres minor|teres major|subscapularis|deltoid|pectoralis|latissimus|humerus|humeral|axillary nerve|suprascapular|biceps brachii long)\b/i,
  'elbow-wrist':
    /\b(elbow|wrist|hand|forearm|radius|radial|ulna|ulnar|brachialis|brachioradialis|biceps|triceps|pronator|supinator|flexor carpi|extensor carpi|flexor digitorum|extensor digitorum|carpal|metacarp|phalang|median nerve|thenar|hypothenar|lumbrical|interosse|palmar)\b/i,
  'hip-pelvis':
    /\b(hip|pelvi|iliac|ilium|ischium|ischial|pubic|pubis|acetabul|femur|femoral head|femoral neck|trochanter|gluteus|gluteal|piriformis|psoas|iliacus|iliopsoas|obturator|gemell|quadratus femoris|tensor fasciae|sartorius|pectineus|adductor|gracilis|hamstring|biceps femoris|semitendinosus|semimembranosus|sciatic|sacroiliac)\b/i,
  knee:
    /\b(knee|patell|menisc|cruciate|acl|pcl|mcl|lcl|tibial collateral|fibular collateral|condyle|quadriceps|rectus femoris|vastus|poplite|pes anserin|tibia|tibial plateau|tibial tuberosity|saphenous)\b/i,
  'ankle-foot':
    /\b(ankle|foot|tarsal|talus|calcane|achilles|malleol|metatars|halluc|plantar|gastrocnemius|soleus|tibialis anterior|tibialis posterior|fibularis|peroneus|peroneal|common fibular|common peroneal|atfl|talofibular|deltoid ligament|sural|dorsiflex|evert|navicular|cuboid|cuneiform)\b/i,
};

const SUPERFICIAL_MUSCLE_PATTERN =
  /\b(deltoid|pectoralis major|rectus abdominis|external oblique|external abdominal oblique|latissimus dorsi|trapezius|biceps brachii|triceps brachii|sternocleidomastoid|gluteus maximus|rectus femoris|vastus lateralis|vastus medialis|sartorius|gracilis|tensor fasciae|gastrocnemius|tibialis anterior|brachioradialis|platysma|biceps femoris|semitendinosus|soleus|flexor carpi|extensor carpi)\b/i;

export function matchesPhysioRegion(
  structureName: string,
  region: PhysioRegionFilter
): boolean {
  if (region === 'all') return true;
  const rx = REGION_KEYWORDS[region];
  return rx ? rx.test(structureName) : true;
}

export function matchesPhysioSystem(
  layerId: string,
  system: PhysioSystemFilter
): boolean {
  if (system === 'all') {
    return (
      layerId === 'skeleton' ||
      layerId === 'muscles' ||
      layerId === 'joints' ||
      layerId === 'nervous'
    );
  }
  if (system === 'bones') return layerId === 'skeleton';
  if (system === 'muscles') return layerId === 'muscles';
  if (system === 'joints') return layerId === 'joints';
  if (system === 'nerves') return layerId === 'nervous';
  return false;
}

export function isSuperficialMuscleMesh(structureName: string, layerId: string): boolean {
  if (layerId !== 'muscles') return false;
  return SUPERFICIAL_MUSCLE_PATTERN.test(structureName);
}

export function matchPhysioStructure(
  entries: PhysioStructureEntry[],
  nameOrId: string
): PhysioStructureEntry | null {
  const normalized = (nameOrId || '').toLowerCase().replace(/\.[lr]$/i, '').trim();
  if (!normalized || normalized.length < 3) return null;

  // Exact ID/name/alias match first
  for (const entry of entries) {
    if (entry.id.toLowerCase() === normalized || entry.name.toLowerCase() === normalized) {
      return entry;
    }
    if (entry.aliases.some((alias) => normalized === alias.toLowerCase())) {
      return entry;
    }
  }

  // Substring match favoring longest alias
  let best: { entry: PhysioStructureEntry; score: number } | null = null;
  for (const entry of entries) {
    for (const alias of entry.aliases) {
      const a = alias.toLowerCase();
      if (a.length < 3) continue;
      if (normalized.includes(a) || a.includes(normalized)) {
        const score = a.length + (normalized.includes(a) ? 10 : 0);
        if (!best || score > best.score) {
          best = { entry, score };
        }
      }
    }
  }
  return best ? best.entry : null;
}

/**
 * Extracts spinal nerve roots (e.g. C5, C6, L4, S1) from free-text innervation strings.
 * Expands ranges like "C5–C7" into ["C5", "C6", "C7"].
 */
export function extractSpinalRoots(text: string): string[] {
  const found = new Set<string>();
  const order = [
    'C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8',
    'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10', 'T11', 'T12',
    'L1', 'L2', 'L3', 'L4', 'L5',
    'S1', 'S2', 'S3', 'S4',
  ];

  // Ranges like C5-C7 or L4–S1
  const rangeRegex = /\b([CTLS]\d{1,2})\s*[–—-]\s*([CTLS]\d{1,2})\b/gi;
  let match: RegExpExecArray | null;
  while ((match = rangeRegex.exec(text)) !== null) {
    const startIdx = order.indexOf(match[1].toUpperCase());
    const endIdx = order.indexOf(match[2].toUpperCase());
    if (startIdx >= 0 && endIdx >= startIdx && endIdx - startIdx <= 8) {
      for (let i = startIdx; i <= endIdx; i += 1) {
        found.add(order[i]);
      }
    }
  }

  // Individual roots like C5, S1
  const singleRegex = /\b([CTLS][1-9]|C[1-8]|T1[0-2])\b/gi;
  while ((match = singleRegex.exec(text)) !== null) {
    const r = match[1].toUpperCase();
    if (order.includes(r)) found.add(r);
  }

  return order.filter((r) => found.has(r));
}

/**
 * Deduplicates and spatially separates projected 2D screen label pills
 * so 3D viewport overlays stay readable with minimal overlap.
 */
export function dedupeScreenLabels<T extends ScreenLabelItem>(
  candidates: T[],
  options: { maxCount?: number; minDistX?: number; minDistY?: number } = {}
): T[] {
  const maxCount = options.maxCount ?? 6;
  const minDistX = options.minDistX ?? 128;
  const minDistY = options.minDistY ?? 34;

  const sorted = [...candidates].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  const accepted: T[] = [];

  for (const item of sorted) {
    if (accepted.length >= maxCount) break;
    const collides = accepted.some(
      (other) => Math.abs(other.x - item.x) < minDistX && Math.abs(other.y - item.y) < minDistY
    );
    if (!collides) {
      accepted.push(item);
    }
  }
  return accepted;
}

export function loadPhysioStudyCards(): PhysioStudyCard[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STUDY_CARDS_STORAGE_KEY);
    if (!raw) return getDefaultSeedStudyCards();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : getDefaultSeedStudyCards();
  } catch {
    return getDefaultSeedStudyCards();
  }
}

export function savePhysioStudyCards(cards: PhysioStudyCard[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STUDY_CARDS_STORAGE_KEY, JSON.stringify(cards.slice(0, 60)));
  } catch {
    // Ignore storage quota errors
  }
}

export function getDefaultSeedStudyCards(): PhysioStudyCard[] {
  return [
    {
      id: 'seed-supraspinatus',
      title: 'Rotator Cuff: Supraspinatus',
      structureName: 'Supraspinatus',
      region: 'shoulder',
      system: 'muscles',
      color: 'sky',
      keyAction: 'Initiates GH abduction (0–15°) & compresses humeral head.',
      innervation: 'Suprascapular nerve (C5–C6)',
      clinicalNote: 'Classic painful arc 60–120°. Progress isometric → loaded scaption.',
      specialTests: ['Empty Can (Jobe)', 'Hawkins-Kennedy'],
      createdAt: 'Starter Card',
    },
    {
      id: 'seed-acl',
      title: 'ACL Stability Essentials',
      structureName: 'Anterior Cruciate Ligament (ACL)',
      region: 'knee',
      system: 'joints',
      color: 'rose',
      keyAction: 'Prevents anterior tibial translation & excessive internal rotation.',
      innervation: 'Posterior articular branch of tibial nerve',
      clinicalNote: 'Restore full passive extension immediately post-injury; LSI >90% before cutting.',
      specialTests: ['Lachman Test', 'Pivot Shift'],
      createdAt: 'Starter Card',
    },
    {
      id: 'seed-l5',
      title: 'L5 Root vs Fibular Nerve',
      structureName: 'Common Fibular (Peroneal) Nerve',
      region: 'ankle-foot',
      system: 'nerves',
      color: 'amber',
      keyAction: 'Foot clearance (dorsiflexion) & eversion.',
      innervation: 'L4–S2 (L5 dominant for EHL)',
      clinicalNote: 'Check hip abduction + inversion: weak in L5 root, spared in fibular palsy.',
      specialTests: ['Tinel at Fibular Neck', 'SLR'],
      createdAt: 'Starter Card',
    },
  ];
}
