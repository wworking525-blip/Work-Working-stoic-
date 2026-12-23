import React, { useState, useEffect, Suspense, lazy } from 'react';
import { Navbar, ActiveTab } from './components/Navbar';
import { AuthModal } from './components/AuthModal';
import { GoogleNotesModal } from './components/GoogleNotesModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { safeFetchJson } from './utils/safeFetch';
import { ANATOMICAL_SYSTEMS, AnatomySystem } from './utils/anatomyData';
import { UserProfile, loadUserFromStorage, saveUserToStorage, safeRemoveStorageItem } from './utils/userStore';
import { getSupabaseClient, isSupabaseConfigured } from './utils/supabase';
import { flushSyncOutbox, pullAndMergeCloudState } from './utils/cloudSync';
import {
  auth,
  onAuthStateChanged,
  getAuthHeaders,
  fetchUserProfileFromFirestore,
  syncUserProfileToFirestore,
} from './utils/firebase';
import { ShieldCheck, Cloud, X } from 'lucide-react';

// Lazy-load every main screen so the app opens immediately on phones
// and never downloads 3D models or heavy tools until tapped.
const AnatomyExplorer = lazy(() =>
  import('./components/AnatomyExplorer').then((m) => ({ default: m.AnatomyExplorer }))
);
const StoicTutor = lazy(() =>
  import('./components/StoicTutor').then((m) => ({ default: m.StoicTutor }))
);
const MCQPractice = lazy(() =>
  import('./components/MCQPractice').then((m) => ({ default: m.MCQPractice }))
);
const BiomedicalPapers = lazy(() =>
  import('./components/BiomedicalPapers').then((m) => ({ default: m.BiomedicalPapers }))
);

const VALID_TABS: readonly ActiveTab[] = ['anatomy', 'tutor', 'mcq', 'papers'];

function getInitialTabFromUrl(): ActiveTab {
  if (typeof window === 'undefined') return 'anatomy';
  const param = new URLSearchParams(window.location.search).get('tab');
  return param && (VALID_TABS as readonly string[]).includes(param)
    ? (param as ActiveTab)
    : 'anatomy';
}

const ScreenLoader: React.FC<{ label?: string }> = ({ label = 'Opening screen...' }) => (
  <div className="py-16 flex flex-col items-center justify-center gap-3 text-center">
    <div className="w-7 h-7 rounded-full border-2 border-zinc-200 border-t-black animate-spin" />
    <p className="text-xs font-medium text-zinc-600">{label}</p>
  </div>
);

function AppInner() {
  const [activeTab, setActiveTab] = useState<ActiveTab>(getInitialTabFromUrl);
  const [currentUser, setCurrentUser] = useState<UserProfile>(loadUserFromStorage());

  // Modals state
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [googleNotesModalOpen, setGoogleNotesModalOpen] = useState(false);

  // Calm "Try First" prompt shown only after a guest explores or taps a 3D part
  const [tryFirstPart, setTryFirstPart] = useState<string | null>(null);
  const [tryFirstDismissed, setTryFirstDismissed] = useState<boolean>(() => {
    try {
      return typeof sessionStorage !== 'undefined' && sessionStorage.getItem('stoic_try_first_dismissed') === '1';
    } catch {
      return false;
    }
  });

  const handleDismissTryFirst = () => {
    setTryFirstDismissed(true);
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem('stoic_try_first_dismissed', '1');
      }
    } catch {
      // Ignore storage errors
    }
  };

  // Restore Supabase Auth session on reload & merge progress safely on reconnect
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    const client = getSupabaseClient();
    if (!client) return;

    let active = true;

    const syncFromSupabaseUser = async (sbUser: {
      id: string;
      email?: string | null;
      user_metadata?: Record<string, any>;
    }) => {
      if (!active) return;
      const localUser = loadUserFromStorage();
      const baseUser: UserProfile = {
        ...localUser,
        id: sbUser.id,
        email: sbUser.email || localUser.email,
        name:
          sbUser.user_metadata?.display_name ||
          sbUser.user_metadata?.full_name ||
          sbUser.user_metadata?.name ||
          (localUser.id === sbUser.id ? localUser.name : '') ||
          sbUser.email?.split('@')[0] ||
          'Medical Scholar',
        avatar: sbUser.user_metadata?.avatar_url || localUser.avatar || '',
        instagramHandle:
          localUser.id === sbUser.id
            ? localUser.instagramHandle || sbUser.user_metadata?.instagram_handle || ''
            : sbUser.user_metadata?.instagram_handle || '',
        title: 'Supabase Member',
        isAuthenticated: true,
        authProvider: 'supabase',
      };
      setCurrentUser(baseUser);
      saveUserToStorage(baseUser);

      const { user: merged } = await pullAndMergeCloudState(baseUser);
      if (active) {
        setCurrentUser(merged);
        saveUserToStorage(merged);
      }
    };

    client.auth
      .getSession()
      .then(({ data }) => {
        if (active && data.session?.user) {
          syncFromSupabaseUser(data.session.user).catch(() => {});
        }
      })
      .catch(() => {});

    const { data: authListener } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (session?.user && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED')) {
        syncFromSupabaseUser(session.user).catch(() => {});
      } else if (event === 'SIGNED_OUT') {
        const local = loadUserFromStorage();
        if (local.authProvider === 'supabase') {
          const guestUser: UserProfile = {
            ...local,
            id: 'usr-guest',
            email: '',
            avatar: '',
            title: 'Local Session • Sign in to sync',
            isAuthenticated: false,
            authProvider: undefined,
          };
          setCurrentUser(guestUser);
          saveUserToStorage(guestUser);
        }
      }
    });

    const handleOnline = () => {
      flushSyncOutbox().catch(() => {});
    };
    window.addEventListener('online', handleOnline);

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Sync signed-in user profile only when authenticated (no unnecessary startup traffic)
  useEffect(() => {
    let isMounted = true;
    const subController = new AbortController();

    const checkServerSubscription = async () => {
      const authHeaders = await getAuthHeaders();
      if (!authHeaders.Authorization) return;
      const res = await safeFetchJson<any>('/api/subscription/status', {
        headers: authHeaders,
        timeoutMs: 8000,
        signal: subController.signal,
      });
      if (!isMounted) return;
      if (res.ok && res.data && res.data.success && res.data.found && res.data.isPro) {
        setCurrentUser((prev) => {
          const updated = {
            ...prev,
            isPro: true,
            tier: res.data.tier || 'pro',
            subscriptionExpiry: res.data.subscriptionExpiry || prev.subscriptionExpiry,
          };
          saveUserToStorage(updated);
          return updated;
        });
      }
    };

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && isMounted) {
        checkServerSubscription().catch(() => {});
        try {
          const remoteProfile = await fetchUserProfileFromFirestore();
          if (!isMounted) return;
          if (remoteProfile) {
            const localUser = loadUserFromStorage();
            const isPro = Boolean(remoteProfile.isPro || localUser.isPro);
            const tier =
              remoteProfile.tier && remoteProfile.tier !== 'free'
                ? remoteProfile.tier
                : localUser.tier && localUser.tier !== 'free'
                ? localUser.tier
                : 'free';

            const mergedUser: UserProfile = {
              ...remoteProfile,
              isPro,
              tier,
              subscriptionExpiry: remoteProfile.subscriptionExpiry || localUser.subscriptionExpiry,
            };

            setCurrentUser(mergedUser);
            saveUserToStorage(mergedUser);

            if (isPro && !remoteProfile.isPro) {
              await syncUserProfileToFirestore(mergedUser);
            }
          } else {
            await syncUserProfileToFirestore(currentUser);
          }
        } catch (e) {
          console.warn('Profile sync skipped:', e);
        }
      }
    });
    return () => {
      isMounted = false;
      subController.abort();
      unsubscribe();
    };
  }, []);

  // Shared study context across the 4 tabs
  const [currentSystem, setCurrentSystem] = useState<AnatomySystem>(ANATOMICAL_SYSTEMS[0]);
  const [studyMaterial, setStudyMaterial] = useState<string>(ANATOMICAL_SYSTEMS[0].sampleStudyNote);
  const [sourceName, setSourceName] = useState<string>('Pre-loaded: Skeletal Biomechanics');
  const [targetTopic, setTargetTopic] = useState<string>('');

  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  };

  const handleUpdateMaterial = (newMaterial: string, newSourceName?: string) => {
    setStudyMaterial(newMaterial);
    if (newSourceName) {
      setSourceName(newSourceName);
    }
  };

  const handleSelectSystemForTutor = (sys: AnatomySystem) => {
    setCurrentSystem(sys);
    setStudyMaterial(sys.sampleStudyNote);
    setSourceName(`System Note: ${sys.name}`);
    setTargetTopic('');
    handleTabChange('tutor');
  };

  const handleSelectSystemForMCQ = (sys: AnatomySystem) => {
    setCurrentSystem(sys);
    setStudyMaterial(sys.sampleStudyNote);
    setSourceName(`System Note: ${sys.name}`);
    handleTabChange('mcq');
  };

  const handleAskTutorWithTopic = (topic: string, material: string) => {
    setStudyMaterial(material);
    setSourceName(`Anatomy Part: ${topic}`);
    setTargetTopic(topic);
    handleTabChange('tutor');
  };

  const handleSendPaperToTutor = (abstractText: string, title: string) => {
    const paperContent = `RESEARCH ARTICLE: ${title}\n\nPEER-REVIEWED ABSTRACT:\n${abstractText}`;
    setStudyMaterial(paperContent);
    setSourceName(`PubMed: ${title.slice(0, 45)}...`);
    setTargetTopic(`Explain the clinical mechanisms and findings of: ${title}`);
    handleTabChange('tutor');
  };

  const handleSendGoogleNoteToTutor = (content: string, title: string) => {
    const noteContent = `NOTE: ${title}\n\n${content}`;
    setStudyMaterial(noteContent);
    setSourceName(`Note: ${title}`);
    setTargetTopic(title);
    handleTabChange('tutor');
  };

  const handleSendGoogleNoteToMCQ = (content: string, title: string) => {
    const noteContent = `NOTE: ${title}\n\n${content}`;
    setStudyMaterial(noteContent);
    setSourceName(`Note: ${title}`);
    handleTabChange('mcq');
  };

  const handleLoginSuccess = (user: UserProfile) => {
    setCurrentUser(user);
    saveUserToStorage(user);
  };

  const handleSignOutSuccess = () => {
    const guestUser: UserProfile = {
      id: 'usr-guest',
      name: 'Guest Scholar',
      email: '',
      avatar: '',
      title: 'Local Session • Sign in to sync',
      points: currentUser.points || 0,
      streakDays: currentUser.streakDays || 0,
      longestStreak: currentUser.longestStreak || 0,
      lastStudyDate: currentUser.lastStudyDate,
      studyHoursTotal: currentUser.studyHoursTotal || 0,
      completedQuizzes: currentUser.completedQuizzes || 0,
      accuracyRate: currentUser.accuracyRate || 0,
      isAuthenticated: false,
      authProvider: undefined,
      isPro: false,
      tier: 'free',
    };
    setCurrentUser(guestUser);
    saveUserToStorage(guestUser);
    setTryFirstPart(null);
    safeRemoveStorageItem('stoic_try_first_dismissed');
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem('stoic_try_first_dismissed');
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-white text-zinc-900 flex flex-col font-sans overflow-x-clip">
      {/* Global 4-Tab Navigation (minimal top bar + thumb-friendly phone bottom bar) */}
      <Navbar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        currentUser={currentUser}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenGoogleNotes={() => setGoogleNotesModalOpen(true)}
        onSelectSystemFromSearch={(sys) => {
          setCurrentSystem(sys);
          setStudyMaterial(sys.sampleStudyNote);
          setSourceName(`System Note: ${sys.name}`);
        }}
      />

      {/* Active Screen Only — keeps phones fast, light, and free of hidden 3D memory */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 pb-24 lg:pb-8">
        {activeTab === 'anatomy' && (
          <ErrorBoundary moduleName="3D Anatomy">
            <Suspense fallback={<ScreenLoader label="Opening 3D Anatomy..." />}>
              <AnatomyExplorer
                system={currentSystem}
                onSelectSystem={(sys) => {
                  setCurrentSystem(sys);
                  setStudyMaterial(sys.sampleStudyNote);
                  setSourceName(`System Note: ${sys.name}`);
                }}
                onSelectSystemForTutor={handleSelectSystemForTutor}
                onSelectSystemForMCQ={handleSelectSystemForMCQ}
                onAskTutorWithTopic={handleAskTutorWithTopic}
                onPracticeMCQWithTopic={(topic, mat) => {
                  setStudyMaterial(mat);
                  setSourceName(`Physio Structure: ${topic}`);
                  handleTabChange('mcq');
                }}
                onGuestPartTapped={(partName) => {
                  if (!currentUser.isAuthenticated && !tryFirstDismissed) {
                    setTryFirstPart(partName);
                  }
                }}
                syncToCloud={currentUser.isAuthenticated}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {activeTab === 'tutor' && (
          <ErrorBoundary moduleName="AI Tutor">
            <Suspense fallback={<ScreenLoader label="Opening AI Tutor..." />}>
              <StoicTutor
                initialMaterial={studyMaterial}
                initialTopic={targetTopic}
                sourceName={sourceName}
                onUpdateMaterial={handleUpdateMaterial}
                onNavigateToMCQ={(mat) => {
                  handleUpdateMaterial(mat);
                  handleTabChange('mcq');
                }}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {activeTab === 'mcq' && (
          <ErrorBoundary moduleName="MCQs & Past Papers">
            <Suspense fallback={<ScreenLoader label="Opening MCQs & Past Papers..." />}>
              <MCQPractice
                material={studyMaterial}
                systemName={sourceName || currentSystem.name}
                onOpenTutor={() => handleTabChange('tutor')}
                onUpdateMaterial={handleUpdateMaterial}
              />
            </Suspense>
          </ErrorBoundary>
        )}

        {activeTab === 'papers' && (
          <ErrorBoundary moduleName="Research Papers">
            <Suspense fallback={<ScreenLoader label="Opening Research Papers..." />}>
              <BiomedicalPapers onSendToTutor={handleSendPaperToTutor} />
            </Suspense>
          </ErrorBoundary>
        )}
      </main>

      {/* Non-pushy "Try First" prompt after guest taps a 3D part */}
      {!currentUser.isAuthenticated && tryFirstPart && !tryFirstDismissed && !authModalOpen && (
        <div
          className="fixed left-3 right-3 bottom-[72px] lg:left-auto lg:right-6 lg:bottom-6 lg:max-w-sm z-30 bg-white border border-zinc-300 rounded-2xl shadow-lg p-3.5 flex flex-col gap-2.5"
          role="status"
          aria-live="polite"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-zinc-100 border border-zinc-200 flex items-center justify-center shrink-0">
                <Cloud className="w-4 h-4 text-zinc-900" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-zinc-900 leading-snug">
                  Explored {tryFirstPart}
                </p>
                <p className="text-[11px] text-zinc-500 leading-snug mt-0.5">
                  Sign in anytime to save your streak and quiz progress across devices.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDismissTryFirst}
              className="p-1 rounded-lg text-zinc-400 hover:text-black cursor-pointer shrink-0"
              aria-label="Dismiss sign-in reminder"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="flex-1 py-2 px-3 rounded-xl bg-black hover:bg-zinc-800 text-white text-xs font-bold cursor-pointer transition-colors"
            >
              Sign in to save progress
            </button>
            <button
              type="button"
              onClick={handleDismissTryFirst}
              className="py-2 px-3 rounded-xl border border-zinc-200 hover:border-black text-zinc-700 text-xs font-semibold cursor-pointer transition-colors"
            >
              Later
            </button>
          </div>
        </div>
      )}

      {/* Sign-in / Account Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentUser={currentUser}
        onLoginSuccess={handleLoginSuccess}
        onSignOutSuccess={handleSignOutSuccess}
      />

      {/* Saved Notes Modal */}
      <GoogleNotesModal
        isOpen={googleNotesModalOpen}
        onClose={() => setGoogleNotesModalOpen(false)}
        isAuthenticated={currentUser.isAuthenticated}
        onSendToTutor={handleSendGoogleNoteToTutor}
        onSendToMCQ={handleSendGoogleNoteToMCQ}
      />

      {/* Lightweight Footer (hidden behind extra padding on phones) */}
      <footer className="border-t border-zinc-200 bg-white py-5 px-4 text-xs text-zinc-500 pb-24 lg:pb-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded bg-black text-white font-bold text-[10px] flex items-center justify-center">
              S
            </div>
            <span className="font-bold text-zinc-900">STOIC</span>
            <span>•</span>
            <span>3D Physio Atlas, AI Tutor &amp; Study Drills</span>
          </div>
          <span className="flex items-center gap-1 text-[11px] text-zinc-500">
            <ShieldCheck className="w-3.5 h-3.5 text-zinc-800" />
            <span>Open &amp; Free Clinical Sources</span>
          </span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary moduleName="STOIC Platform" fullScreen>
      <AppInner />
    </ErrorBoundary>
  );
}
