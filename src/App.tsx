import React, { useState, useEffect } from 'react';
import { Navbar, ActiveTab } from './components/Navbar';
import { FrontHub } from './components/FrontHub';
import { AnatomyExplorer } from './components/AnatomyExplorer';
import { StoicTutor } from './components/StoicTutor';
import { MCQPractice } from './components/MCQPractice';
import { BiomedicalPapers } from './components/BiomedicalPapers';
import { StoicChatbot } from './components/StoicChatbot';
import { AuthModal } from './components/AuthModal';
import { GoogleNotesModal } from './components/GoogleNotesModal';
import { PaymentModal } from './components/PaymentModal';
import { AdaptiveKILearning } from './components/AdaptiveKILearning';
import { ErrorBoundary } from './components/ErrorBoundary';
import { safeFetchJson } from './utils/safeFetch';
import { ANATOMICAL_SYSTEMS, AnatomySystem } from './utils/anatomyData';
import { UserProfile, loadUserFromStorage, saveUserToStorage } from './utils/userStore';
import { auth, onAuthStateChanged, testConnection, getAuthHeaders, fetchUserProfileFromFirestore, syncUserProfileToFirestore } from './utils/firebase';
import { ShieldCheck, Sparkles, Database } from 'lucide-react';

const VALID_TABS: readonly ActiveTab[] = ['front', 'anatomy', 'adaptive', 'tutor', 'mcq', 'papers', 'chat'];

function getInitialTabFromUrl(): ActiveTab {
  if (typeof window === 'undefined') return 'front';
  const param = new URLSearchParams(window.location.search).get('tab');
  return param && (VALID_TABS as readonly string[]).includes(param) ? (param as ActiveTab) : 'front';
}

function AppInner() {
  const [activeTab, setActiveTab] = useState<ActiveTab>(getInitialTabFromUrl);
  const [currentUser, setCurrentUser] = useState<UserProfile>(loadUserFromStorage());

  // Modals state
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [googleNotesModalOpen, setGoogleNotesModalOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  // Test persistent Firestore connection on startup, sync user & verify server subscription
  useEffect(() => {
    let isMounted = true;
    const subController = new AbortController();

    testConnection().catch(console.error);

    // Check server-side subscription registry to auto-restore active license for signed-in users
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
      } else if (!res.ok && res.error && res.status !== 0 && res.status !== 401) {
        console.warn('Backend subscription status check fallback:', res.error);
      }
    };

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && isMounted) {
        checkServerSubscription().catch(() => {});
        try {
          const remoteProfile = await fetchUserProfileFromFirestore();
          if (!isMounted) return;
          if (remoteProfile) {
            // Smart subscription preservation: never downgrade an active Pro user with a stale 'free' remote record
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

            // Sync back to Firestore if local had active subscription that remote missed
            if (isPro && !remoteProfile.isPro) {
              await syncUserProfileToFirestore(mergedUser);
            }
          } else {
            // Initial sync to Firestore
            await syncUserProfileToFirestore(currentUser);
          }
        } catch (e) {
          console.warn('Persistent database profile sync status:', e);
        }
      }
    });
    return () => {
      isMounted = false;
      subController.abort();
      unsubscribe();
    };
  }, []);

  // Shared study context across modules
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

  const handleSendPaperToTutor = (abstractText: string, title: string) => {
    const paperContent = `RESEARCH ARTICLE: ${title}\n\nPEER-REVIEWED ABSTRACT:\n${abstractText}`;
    setStudyMaterial(paperContent);
    setSourceName(`PubMed: ${title.slice(0, 45)}...`);
    setTargetTopic(`Explain the clinical mechanisms and findings of: ${title}`);
    setActiveTab('tutor');
  };

  const handleSendGoogleNoteToTutor = (content: string, title: string) => {
    const noteContent = `GOOGLE NOTE: ${title}\n\n${content}`;
    setStudyMaterial(noteContent);
    setSourceName(`Google Note: ${title}`);
    setTargetTopic(title);
    setActiveTab('tutor');
  };

  const handleSendGoogleNoteToMCQ = (content: string, title: string) => {
    const noteContent = `GOOGLE NOTE: ${title}\n\n${content}`;
    setStudyMaterial(noteContent);
    setSourceName(`Google Note: ${title}`);
    setActiveTab('mcq');
  };

  const handleLoginSuccess = (user: UserProfile) => {
    setCurrentUser(user);
    saveUserToStorage(user);
  };

  return (
    <div className="min-h-screen bg-white text-zinc-900 flex flex-col font-sans">
      {/* Global Navigation Bar */}
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        currentUser={currentUser}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenGoogleNotes={() => setGoogleNotesModalOpen(true)}
        onOpenPayment={() => setPaymentModalOpen(true)}
        onSelectSystemFromSearch={(sys) => {
          setCurrentSystem(sys);
          setStudyMaterial(sys.sampleStudyNote);
          setSourceName(`System Note: ${sys.name}`);
        }}
      />

      {/* Main Content Viewport: Persistent Tabs to Prevent Re-render State Loss */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className={activeTab === 'front' ? 'block' : 'hidden'}>
          <ErrorBoundary moduleName="Front Hub">
            <FrontHub
              user={currentUser}
              onNavigate={(tab) => setActiveTab(tab)}
              onNavigateToAnatomy={() => setActiveTab('anatomy')}
              onNavigateToTutor={() => setActiveTab('tutor')}
              onNavigateToMCQ={() => setActiveTab('mcq')}
              onNavigateToPapers={() => setActiveTab('papers')}
              onSelectSystem={(sys) => {
                setCurrentSystem(sys);
                setStudyMaterial(sys.sampleStudyNote);
                setSourceName(`System Note: ${sys.name}`);
                setActiveTab('anatomy');
              }}
              onOpenGoogleNotes={() => setGoogleNotesModalOpen(true)}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
          </ErrorBoundary>
        </div>

        <div className={activeTab === 'anatomy' ? 'block' : 'hidden'}>
          <ErrorBoundary moduleName="3D Anatomy Explorer">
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
                setActiveTab('mcq');
              }}
              syncToCloud={currentUser.isAuthenticated}
            />
          </ErrorBoundary>
        </div>

        <div className={activeTab === 'adaptive' ? 'block' : 'hidden'}>
          <ErrorBoundary moduleName="Adaptive KI Learning">
            <AdaptiveKILearning
              userId={currentUser.id || 'usr-1'}
              onNavigateToAnatomy={() => setActiveTab('anatomy')}
            />
          </ErrorBoundary>
        </div>

        <div className={activeTab === 'tutor' ? 'block' : 'hidden'}>
          <ErrorBoundary moduleName="STOIC AI Tutor">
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
          </ErrorBoundary>
        </div>

        <div className={activeTab === 'mcq' ? 'block' : 'hidden'}>
          <ErrorBoundary moduleName="MCQ Practice">
            <MCQPractice
              material={studyMaterial}
              systemName={sourceName || currentSystem.name}
              onOpenTutor={() => setActiveTab('tutor')}
              onUpdateMaterial={handleUpdateMaterial}
            />
          </ErrorBoundary>
        </div>

        <div className={activeTab === 'papers' ? 'block' : 'hidden'}>
          <ErrorBoundary moduleName="Biomedical Papers">
            <BiomedicalPapers onSendToTutor={handleSendPaperToTutor} />
          </ErrorBoundary>
        </div>

        <div className={activeTab === 'chat' ? 'block' : 'hidden'}>
          <ErrorBoundary moduleName="STOIC Chatbot">
            <StoicChatbot
              currentSystem={currentSystem}
              uploadedMaterial={studyMaterial}
            />
          </ErrorBoundary>
        </div>
      </main>

      {/* Email Login / Auth Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentUser={currentUser}
        onLoginSuccess={handleLoginSuccess}
      />

      {/* Google Notes Modal & Sync Manager */}
      <GoogleNotesModal
        isOpen={googleNotesModalOpen}
        onClose={() => setGoogleNotesModalOpen(false)}
        isAuthenticated={currentUser.isAuthenticated}
        onSendToTutor={handleSendGoogleNoteToTutor}
        onSendToMCQ={handleSendGoogleNoteToMCQ}
      />

      {/* Pillar 4: Simulated Sandbox Paywall Modal */}
      <PaymentModal
        isOpen={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        currentUser={currentUser}
        onUpdateUser={(updated) => {
          setCurrentUser(updated);
          saveUserToStorage(updated);
        }}
      />

      {/* Minimalist Monochrome Footer */}
      <footer className="border-t border-zinc-200 bg-white py-6 px-4 text-xs text-zinc-500 mt-12">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-5 h-5 rounded bg-black text-white font-bold text-xs flex items-center justify-center">
              S
            </div>
            <span className="font-bold text-zinc-900">
              STOIC
            </span>
            <span>•</span>
            <span>3D Anatomy, Strict Grounded Tutor &amp; USMLE Simulators</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-zinc-500">
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-zinc-900" />
              <span>Grounded Evidence Citations</span>
            </span>
            <span>•</span>
            <span>Google Notes Sync</span>
            <span>•</span>
            <span>NCBI PubMed Grounded</span>
          </div>
        </div>

        <div className="max-w-7xl mx-auto mt-4 pt-4 border-t border-zinc-100 text-[10px] text-zinc-400 leading-relaxed">
          Disclaimer: STOIC is an interactive medical &amp; biomechanical education platform designed for students, residents, and instructors. Content is synthesized from uploaded materials, peer-reviewed literature, standard anatomical texts, and physical principles.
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
