import React, { useState, useCallback, useEffect, Suspense, lazy } from 'react';
import { Navbar, ActiveTab, SyncPillStatus } from './components/Navbar';
import { FrontHub } from './components/FrontHub';
import { StoicAuthModal } from './components/StoicAuthModal';
import { StoicUpgradeModal } from './components/StoicUpgradeModal';
import { ANATOMICAL_SYSTEMS, AnatomySystem } from './utils/anatomyData';
import { ShieldCheck } from 'lucide-react';
import {
  type StoicProfile,
  createGuestProfile,
  loadCachedProfile,
  resolveEffectiveTier,
  loadCachedQuestionBank,
  loadDailyUploadQuota,
  canPerformNoteToMcqUpload,
  getPendingSyncCount,
  isProTier,
} from './utils/stoicOfflineStore';
import {
  fetchAndCacheProfile,
  syncOfflineQuestionBank,
  subscribeToAuthChanges,
} from './utils/stoicSupabase';

const AnatomyExplorer = lazy(() =>
  import('./components/AnatomyExplorer').then((m) => ({ default: m.AnatomyExplorer }))
);
const StoicTutor = lazy(() =>
  import('./components/StoicTutor').then((m) => ({ default: m.StoicTutor }))
);
const MCQPractice = lazy(() =>
  import('./components/MCQPractice').then((m) => ({ default: m.MCQPractice }))
);

const TabLoadingFallback = () => (
  <div className="py-16 flex flex-col items-center justify-center gap-3 text-xs text-[#888888] font-mono">
    <div className="w-6 h-6 border-2 border-[#FFFFFF] border-t-transparent rounded-full animate-spin" />
    <span>Loading clinical module...</span>
  </div>
);

export default function App() {
  const [activeTab, setActiveTabState] = useState<ActiveTab>('front');
  const [visitedTabs, setVisitedTabs] = useState<Set<ActiveTab>>(() => new Set(['front']));

  const setActiveTab = useCallback((tab: ActiveTab) => {
    setActiveTabState(tab);
    setVisitedTabs((prev) => {
      if (prev.has(tab)) return prev;
      const next = new Set(prev);
      next.add(tab);
      return next;
    });
  }, []);

  // Offline-first Supabase profile, subscription license, and sync state
  const [profile, setProfile] = useState<StoicProfile>(() => loadCachedProfile());
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncStatus, setSyncStatus] = useState<SyncPillStatus>('offline-ready');
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(() => getPendingSyncCount());
  const [cachedBankCount, setCachedBankCount] = useState<number>(() => loadCachedQuestionBank().length);
  const [quotaTick, setQuotaTick] = useState<number>(0);

  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [schemaSetupNotice, setSchemaSetupNotice] = useState<string | null>(null);

  const effectiveTier = resolveEffectiveTier(profile);

  const refreshLocalCounters = useCallback(() => {
    setPendingSyncCount(getPendingSyncCount());
    setCachedBankCount(loadCachedQuestionBank().length);
    setQuotaTick((n) => n + 1);
  }, []);

  const performFullSync = useCallback(async () => {
    const currentlyOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    setIsOnline(currentlyOnline);
    if (!currentlyOnline) {
      setSyncStatus('offline-ready');
      refreshLocalCounters();
      return;
    }

    setSyncStatus('syncing');
    try {
      const profRes = await fetchAndCacheProfile();
      setProfile(profRes.profile);
      const bankRes = await syncOfflineQuestionBank();
      setCachedBankCount(bankRes.totalBankCount);
      setPendingSyncCount(getPendingSyncCount());

      if (profRes.schemaMissing || bankRes.status === 'schema-missing') {
        setSchemaSetupNotice(
          profRes.error ||
            bankRes.message ||
            'Supabase tables are not created yet. Run db/supabase_schema.sql in Supabase Dashboard -> SQL Editor.'
        );
        setSyncStatus('offline-ready');
      } else {
        setSchemaSetupNotice(null);
        setSyncStatus(
          bankRes.status === 'synced' || profRes.source === 'supabase' ? 'synced' : 'offline-ready'
        );
      }
    } catch {
      setSyncStatus('offline-ready');
    }
  }, [refreshLocalCounters]);

  useEffect(() => {
    void performFullSync();

    const unsubscribeAuth = subscribeToAuthChanges((session) => {
      if (session?.user) {
        void performFullSync();
      } else {
        setProfile(createGuestProfile());
        setSyncStatus('offline-ready');
      }
    });

    const handleOnline = () => {
      setIsOnline(true);
      void performFullSync();
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncStatus('offline-ready');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      unsubscribeAuth();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [performFullSync]);

  // Shared study context across 3D Anatomy, Clinical Tutor, and MCQs
  const [currentSystem, setCurrentSystem] = useState<AnatomySystem>(ANATOMICAL_SYSTEMS[0]);
  const [studyMaterial, setStudyMaterial] = useState<string>(ANATOMICAL_SYSTEMS[0].sampleStudyNote);
  const [sourceName, setSourceName] = useState<string>('Pre-loaded: Skeletal Biomechanics');
  const [targetTopic, setTargetTopic] = useState<string>('');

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
    setActiveTab('tutor');
  };

  const handleSelectSystemForMCQ = (sys: AnatomySystem) => {
    setCurrentSystem(sys);
    setStudyMaterial(sys.sampleStudyNote);
    setSourceName(`System Note: ${sys.name}`);
    setActiveTab('mcq');
  };

  const handleAskTutorWithTopic = (topic: string, material: string) => {
    setStudyMaterial(material);
    setSourceName(`Anatomy Part: ${topic}`);
    setTargetTopic(topic);
    setActiveTab('tutor');
  };

  // Compute quota badge label cleanly
  void quotaTick;
  const uploadCheck = canPerformNoteToMcqUpload(effectiveTier, loadDailyUploadQuota());
  const remainingUploadsLabel = isProTier(effectiveTier)
    ? 'Unlimited Pro MCQs'
    : `${uploadCheck.remaining}/2 Free Note MCQs Today`;

  return (
    <div className="min-h-screen bg-[#000000] text-[#FFFFFF] flex flex-col font-sans">
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSelectSystemFromSearch={(sys) => {
          setCurrentSystem(sys);
          setStudyMaterial(sys.sampleStudyNote);
          setSourceName(`System Note: ${sys.name}`);
        }}
        profile={profile}
        effectiveTier={effectiveTier}
        isOnline={isOnline}
        syncStatus={syncStatus}
        pendingSyncCount={pendingSyncCount}
        onManualSync={() => void performFullSync()}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenUpgrade={() => setUpgradeModalOpen(true)}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {schemaSetupNotice && (
          <div className="mb-5 p-3.5 rounded-lg border border-[#333333] bg-[#121212] text-[#FFFFFF] text-xs flex items-start justify-between gap-4">
            <div className="space-y-0.5">
              <div className="font-bold">Supabase Setup Pending</div>
              <p className="text-[#CCCCCC] leading-relaxed">{schemaSetupNotice}</p>
            </div>
            <button
              type="button"
              onClick={() => setSchemaSetupNotice(null)}
              className="px-2.5 py-1 rounded border border-[#333333] text-[11px] text-[#CCCCCC] hover:text-[#FFFFFF] hover:border-[#FFFFFF] shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
        <div className={activeTab === 'front' ? 'block' : 'hidden'}>
          <FrontHub
            onNavigate={setActiveTab}
            onSelectSystem={(sys) => {
              setCurrentSystem(sys);
              setStudyMaterial(sys.sampleStudyNote);
              setSourceName(`System Note: ${sys.name}`);
              setActiveTab('anatomy');
            }}
            effectiveTier={effectiveTier}
            cachedBankCount={cachedBankCount}
            remainingUploadsLabel={remainingUploadsLabel}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenUpgrade={() => setUpgradeModalOpen(true)}
          />
        </div>

        <Suspense fallback={<TabLoadingFallback />}>
          {visitedTabs.has('anatomy') && (
            <div className={activeTab === 'anatomy' ? 'block' : 'hidden'}>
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
              />
            </div>
          )}

          {visitedTabs.has('tutor') && (
            <div className={activeTab === 'tutor' ? 'block' : 'hidden'}>
              <StoicTutor
                initialMaterial={studyMaterial}
                initialTopic={targetTopic}
                sourceName={sourceName}
                onUpdateMaterial={handleUpdateMaterial}
                onNavigateToMCQ={(mat) => {
                  handleUpdateMaterial(mat);
                  setActiveTab('mcq');
                }}
              />
            </div>
          )}

          {visitedTabs.has('mcq') && (
            <div className={activeTab === 'mcq' ? 'block' : 'hidden'}>
              <MCQPractice
                material={studyMaterial}
                systemName={sourceName || currentSystem.name}
                effectiveTier={effectiveTier}
                yearTag={profile.year_of_study || '1st Year'}
                onOpenTutor={() => setActiveTab('tutor')}
                onUpdateMaterial={handleUpdateMaterial}
                onOpenUpgrade={() => setUpgradeModalOpen(true)}
                onOfflineDataChanged={() => {
                  refreshLocalCounters();
                  if (typeof navigator !== 'undefined' && navigator.onLine) {
                    void performFullSync();
                  }
                }}
              />
            </div>
          )}
        </Suspense>
      </main>

      <footer className="border-t border-[#262626] bg-[#000000] py-6 px-4 text-xs text-[#888888] mt-12">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded bg-[#FFFFFF] text-[#000000] font-black text-xs flex items-center justify-center">
              S
            </div>
            <span className="font-bold text-[#FFFFFF]">Stoic</span>
            <span>•</span>
            <span>Offline-First 3D Anatomy, Clinical Tutor &amp; Board MCQs</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#888888]">
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#FFFFFF]" />
              <span>Zero External Paid AI APIs</span>
            </span>
            <span>•</span>
            <span>Local License Caching</span>
            <span>•</span>
            <span>Supabase Self-Upskilling Sync</span>
          </div>
        </div>

        <div className="max-w-7xl mx-auto mt-4 pt-4 border-t border-[#121212] text-[10px] text-[#888888] leading-relaxed">
          Disclaimer: Stoic is an offline-capable medical &amp; anatomical education platform designed for students and clinicians. Notes parsing, source-cited Q&amp;A, and MCQ synthesis run locally on your device.
        </div>
      </footer>

      <StoicAuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        profile={profile}
        effectiveTier={effectiveTier}
        schemaSetupNotice={schemaSetupNotice}
        onProfileChange={(nextProfile) => {
          setProfile(nextProfile);
          void performFullSync();
        }}
        onOpenUpgrade={() => setUpgradeModalOpen(true)}
      />

      <StoicUpgradeModal
        open={upgradeModalOpen}
        onClose={() => setUpgradeModalOpen(false)}
        profile={profile}
        effectiveTier={effectiveTier}
        onProfileRefreshed={(nextProfile) => {
          setProfile(nextProfile);
          refreshLocalCounters();
        }}
      />
    </div>
  );
}
