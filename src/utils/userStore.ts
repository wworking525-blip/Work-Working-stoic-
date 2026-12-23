export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatar: string;
  title: string;
  instagramHandle?: string;
  points: number; // Charging points / Study XP
  streakDays: number;
  longestStreak?: number;
  lastStudyDate?: string;
  studyHoursTotal: number;
  completedQuizzes: number;
  accuracyRate: number;
  isAuthenticated: boolean;
  authProvider?: 'supabase' | 'local_preview' | 'firebase';
  onboardingAnswers?: Record<string, string>;
  profileUpdatedAt?: string;
  isPro?: boolean;
  tier?: 'free' | 'pro' | 'institutional';
  subscriptionExpiry?: string;
}

export interface GoogleNoteItem {
  id: string;
  title: string;
  content: string;
  category: 'Anatomy' | 'Physiology' | 'Pathology' | 'Pharmacology' | 'High-Yield';
  color: string;
  updatedAt: string;
  pinned?: boolean;
}

export interface PastExam {
  id: string;
  title: string;
  system: string;
  score: number;
  total: number;
  percentage: number;
  date: string;
  status: 'Mastered' | 'Review Needed' | 'Passed';
  badgeColor: string;
}

export interface StudyScheduleItem {
  id: string;
  time: string;
  title: string;
  topic: string;
  instructor: string;
  instructorAvatar?: string;
  duration: string;
  status: 'active' | 'upcoming' | 'completed';
  type: '3D Lab' | 'Interactive Q&A' | 'Clinical Case';
}

const DEFAULT_USER: UserProfile = {
  id: 'usr-guest',
  name: 'Guest Scholar',
  email: '',
  avatar: '',
  title: 'Local Session • Sign in to sync',
  points: 0,
  streakDays: 0,
  studyHoursTotal: 0,
  completedQuizzes: 0,
  accuracyRate: 0,
  isAuthenticated: false,
  isPro: false,
  tier: 'free',
};

const DEFAULT_GOOGLE_NOTES: GoogleNoteItem[] = [
  {
    id: 'gnote-1',
    title: 'Cardiology Ward Notes: Heart Murmurs & Valvular Mechanics',
    category: 'Physiology',
    color: '#fee2e2',
    updatedAt: '2 hours ago',
    pinned: true,
    content: `Systolic Murmurs:
1. Aortic Stenosis: Crescendo-decrescendo systolic ejection murmur radiating to carotids. Parvus et tardus (weak, delayed carotid pulses).
2. Mitral Regurgitation: Holosystolic, high-pitched "blowing" murmur radiating to left axilla. S3 common due to volume overload.
3. Mitral Valve Prolapse: Late systolic crescendo murmur with midsystolic click (due to sudden tensing of chordae tendineae).

Diastolic Murmurs:
1. Aortic Regurgitation: Early decrescendo, high-pitched diastolic blowing murmur. Wide pulse pressure and bounding pulses (water-hammer pulse).
2. Mitral Stenosis: Opening snap followed by mid-to-late diastolic rumbling murmur loudest at cardiac apex in left lateral decubitus position.`,
  },
  {
    id: 'gnote-2',
    title: 'Anatomy Lab: Brachial Plexus Levers & Nerve Roots',
    category: 'Anatomy',
    color: '#e0e7ff',
    updatedAt: 'Yesterday',
    pinned: true,
    content: `Roots: C5, C6, C7, C8, T1.
Trunks: Superior (C5-C6), Middle (C7), Inferior (C8-T1).
Divisions: Anterior (flexors) and Posterior (extensors).
Cords: Lateral, Posterior, Medial.

High-Yield Lesions:
- Erb-Duchenne palsy: Upper trunk (C5-C6) tear during delivery or motorcycle traction trauma -> "Waiter's tip" hand (adducted shoulder, medially rotated arm, extended elbow).
- Klumpke palsy: Lower trunk (C8-T1) traction injury (grabbing branch while falling) -> Total claw hand (lumbricals paralyzed).
- Radial nerve injury: Saturday night palsy / midshaft humeral fracture -> Wrist drop.`,
  },
  {
    id: 'gnote-3',
    title: 'Renal Countercurrent Multiplier & SGLT2 Pharmacology',
    category: 'Pharmacology',
    color: '#fef3c7',
    updatedAt: 'Nov 4, 2026',
    content: `Countercurrent multiplication:
1. Descending limb of Henle: Permeable to H2O, impermeable to solutes -> Fluid becomes hyperosmolar down to 1200 mOsm/kg.
2. Thick ascending limb: Impermeable to H2O, actively reabsorbs Na-K-2Cl (inhibited by Furosemide). Dilutes luminal fluid.
3. SGLT2 Inhibitors (Empagliflozin, Dapagliflozin): Block proximal tubular sodium-glucose cotransporter 2. Induce glycosuria, lower HbA1c, promote weight loss, and exert powerful cardioprotective and nephroprotective benefits in heart failure.`,
  },
  {
    id: 'gnote-4',
    title: 'Hypothalamic-Pituitary Hormonal Feedback Loops',
    category: 'High-Yield',
    color: '#f3e8ff',
    updatedAt: 'Nov 2, 2026',
    content: `Anterior Pituitary Hormones (FLAT PiG):
FSH, LH, ACTH, TSH (Basophils, cyclic AMP)
Prolactin, GH (Acidophils)

Negative feedback control:
- TRH -> TSH -> T3/T4 (inhibits both TRH and TSH).
- CRH -> ACTH -> Cortisol (inhibits CRH and ACTH).
- GnRH -> LH/FSH -> Sex steroids (pulsatile release stimulates, continuous release suppresses LH/FSH).`,
  },
];

const DEFAULT_PAST_EXAMS: PastExam[] = [
  {
    id: 'exam-1',
    title: 'Skeletal Superstructure & Biomechanics',
    system: 'Skeletal System',
    score: 47,
    total: 50,
    percentage: 94,
    date: 'Today, 10:30 AM',
    status: 'Mastered',
    badgeColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  },
  {
    id: 'exam-2',
    title: 'Cardiovascular Hemodynamics & Valve Mechanics',
    system: 'Cardiovascular',
    score: 22,
    total: 25,
    percentage: 88,
    date: 'Yesterday',
    status: 'Mastered',
    badgeColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  },
  {
    id: 'exam-3',
    title: 'Neuroanatomy: Spinal Tracts & Cranial Nerves',
    system: 'Nervous System',
    score: 45,
    total: 50,
    percentage: 90,
    date: 'Nov 4, 2026',
    status: 'Mastered',
    badgeColor: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  },
  {
    id: 'exam-4',
    title: 'Renal Acid-Base & Countercurrent Gradient',
    system: 'Urinary System',
    score: 18,
    total: 25,
    percentage: 72,
    date: 'Nov 2, 2026',
    status: 'Review Needed',
    badgeColor: 'text-amber-700 bg-amber-50 border-amber-200',
  },
];

const DEFAULT_SCHEDULE: StudyScheduleItem[] = [
  {
    id: 'sch-1',
    time: '12:00 PM - 1:15 PM',
    title: 'History of Physics & Biomechanics',
    topic: 'Lever classes, moment of inertia & musculoskeletal physics',
    instructor: 'Prof. Aalvina Fatehi Islam',
    instructorAvatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
    duration: 'Live in 45 min',
    status: 'active',
    type: '3D Lab',
  },
  {
    id: 'sch-2',
    time: '2:30 PM - 3:45 PM',
    title: 'Cardiovascular 3D Assembly & Valve Mechanics',
    topic: 'Myocardial fiber orientation, coronary perfusion & aortic root',
    instructor: 'Dr. Alex & Dr. Taylor',
    duration: 'Upcoming',
    status: 'upcoming',
    type: 'Interactive Q&A',
  },
  {
    id: 'sch-3',
    time: '5:00 PM - 6:00 PM',
    title: 'USMLE Step 1 Clinical Vignette Marathon',
    topic: '50 rapid-fire clinical cases with evidence verification',
    instructor: 'STOIC Medical Faculty',
    duration: 'Upcoming',
    status: 'upcoming',
    type: 'Clinical Case',
  },
];

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: string; code?: number };
  return (
    e.name === 'QuotaExceededError' ||
    e.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    e.code === 22 ||
    e.code === 1014
  );
}

export function safeGetStorageItem(key: string): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeRemoveStorageItem(key: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(key);
  } catch {
    // Ignore storage access errors in restricted/private contexts
  }
}

function evictNonCriticalStorageCaches(): void {
  const evictableKeys = [
    'stoic_flywheel_events_v2',
    'stoic_supabase_quizzes',
    'stoic_supabase_bookmarks',
  ];
  for (const key of evictableKeys) {
    safeRemoveStorageItem(key);
  }
}

export function safeSetStorageItem(key: string, value: string): boolean {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    if (isQuotaExceededError(err)) {
      evictNonCriticalStorageCaches();
      try {
        localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

function safeParseJson<T>(raw: string | null): T | null {
  if (!raw || typeof raw !== 'string') return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function loadUserFromStorage(): UserProfile {
  const raw = safeGetStorageItem('stoic_user');
  const parsed = safeParseJson<Record<string, unknown>>(raw);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    return {
      ...DEFAULT_USER,
      ...(parsed as Partial<UserProfile>),
      id: typeof parsed.id === 'string' && parsed.id ? parsed.id : DEFAULT_USER.id,
      name: typeof parsed.name === 'string' && parsed.name ? parsed.name : DEFAULT_USER.name,
      email: typeof parsed.email === 'string' ? parsed.email : DEFAULT_USER.email,
      avatar: typeof parsed.avatar === 'string' ? parsed.avatar : DEFAULT_USER.avatar,
      title: typeof parsed.title === 'string' ? parsed.title : DEFAULT_USER.title,
      points: typeof parsed.points === 'number' && Number.isFinite(parsed.points) ? parsed.points : DEFAULT_USER.points,
      streakDays:
        typeof parsed.streakDays === 'number' && Number.isFinite(parsed.streakDays)
          ? parsed.streakDays
          : DEFAULT_USER.streakDays,
      studyHoursTotal:
        typeof parsed.studyHoursTotal === 'number' && Number.isFinite(parsed.studyHoursTotal)
          ? parsed.studyHoursTotal
          : DEFAULT_USER.studyHoursTotal,
      completedQuizzes:
        typeof parsed.completedQuizzes === 'number' && Number.isFinite(parsed.completedQuizzes)
          ? parsed.completedQuizzes
          : DEFAULT_USER.completedQuizzes,
      accuracyRate:
        typeof parsed.accuracyRate === 'number' && Number.isFinite(parsed.accuracyRate)
          ? parsed.accuracyRate
          : DEFAULT_USER.accuracyRate,
      isAuthenticated:
        typeof parsed.isAuthenticated === 'boolean' ? parsed.isAuthenticated : DEFAULT_USER.isAuthenticated,
      isPro: typeof parsed.isPro === 'boolean' ? parsed.isPro : DEFAULT_USER.isPro,
      tier:
        parsed.tier === 'free' || parsed.tier === 'pro' || parsed.tier === 'institutional'
          ? parsed.tier
          : DEFAULT_USER.tier,
      subscriptionExpiry:
        typeof parsed.subscriptionExpiry === 'string' ? parsed.subscriptionExpiry : undefined,
      instagramHandle:
        typeof parsed.instagramHandle === 'string' ? parsed.instagramHandle : undefined,
      longestStreak:
        typeof parsed.longestStreak === 'number' && Number.isFinite(parsed.longestStreak)
          ? parsed.longestStreak
          : undefined,
      lastStudyDate:
        typeof parsed.lastStudyDate === 'string' ? parsed.lastStudyDate : undefined,
      authProvider:
        parsed.authProvider === 'supabase' ||
        parsed.authProvider === 'local_preview' ||
        parsed.authProvider === 'firebase'
          ? parsed.authProvider
          : undefined,
      onboardingAnswers:
        parsed.onboardingAnswers &&
        typeof parsed.onboardingAnswers === 'object' &&
        !Array.isArray(parsed.onboardingAnswers)
          ? (parsed.onboardingAnswers as Record<string, string>)
          : undefined,
      profileUpdatedAt:
        typeof parsed.profileUpdatedAt === 'string' ? parsed.profileUpdatedAt : undefined,
    };
  }
  return DEFAULT_USER;
}

export function saveUserToStorage(user: UserProfile): boolean {
  try {
    return safeSetStorageItem('stoic_user', JSON.stringify(user));
  } catch {
    return false;
  }
}

export function loadGoogleNotesFromStorage(): GoogleNoteItem[] {
  const raw = safeGetStorageItem('stoic_google_notes');
  const parsed = safeParseJson<unknown>(raw);
  if (Array.isArray(parsed)) {
    const validNotes = parsed
      .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === 'object' && !Array.isArray(n)))
      .map((n, idx) => ({
        id: typeof n.id === 'string' && n.id ? n.id : `gnote-recovered-${idx}`,
        title: typeof n.title === 'string' ? n.title : 'Untitled Note',
        content: typeof n.content === 'string' ? n.content : '',
        category:
          n.category === 'Anatomy' ||
          n.category === 'Physiology' ||
          n.category === 'Pathology' ||
          n.category === 'Pharmacology' ||
          n.category === 'High-Yield'
            ? n.category
            : ('Anatomy' as GoogleNoteItem['category']),
        color: typeof n.color === 'string' ? n.color : '#e0e7ff',
        updatedAt: typeof n.updatedAt === 'string' ? n.updatedAt : 'Recently',
        pinned: Boolean(n.pinned),
      }));
    if (validNotes.length > 0) {
      return validNotes;
    }
  }
  return DEFAULT_GOOGLE_NOTES;
}

export function saveGoogleNotesToStorage(notes: GoogleNoteItem[]): boolean {
  try {
    const serialized = JSON.stringify(notes);
    if (safeSetStorageItem('stoic_google_notes', serialized)) {
      return true;
    }
    // Trim oldest unpinned notes if quota still exceeded after evicting caches
    const trimmed = notes.slice(0, 25);
    return safeSetStorageItem('stoic_google_notes', JSON.stringify(trimmed));
  } catch {
    return false;
  }
}

export function loadPastExamsFromStorage(): PastExam[] {
  const raw = safeGetStorageItem('stoic_past_exams');
  const parsed = safeParseJson<unknown>(raw);
  if (Array.isArray(parsed)) {
    const validExams = parsed.filter(
      (item): item is PastExam =>
        Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as PastExam).id === 'string' &&
            typeof (item as PastExam).title === 'string'
        )
    );
    if (validExams.length > 0) return validExams;
  }
  return DEFAULT_PAST_EXAMS;
}

export function loadSchedule(): StudyScheduleItem[] {
  return DEFAULT_SCHEDULE;
}
