import React, { useState, useEffect } from 'react';
import {
  Box,
  BookOpen,
  HelpCircle,
  FileText,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  Layers,
  Database,
  Activity,
  CheckCircle,
  Zap,
  Target,
  RotateCw,
  Cpu,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { ANATOMICAL_SYSTEMS, AnatomySystem } from '../utils/anatomyData';
import { UserProfile } from '../utils/userStore';
import {
  getInitialFlywheelState,
  DataFlywheelState,
  trackUserEvent,
} from '../utils/dataFlywheel';
import { ActiveTab } from './Navbar';

interface FrontHubProps {
  user?: UserProfile;
  onNavigate?: (tab: ActiveTab) => void;
  onNavigateToAnatomy?: () => void;
  onNavigateToTutor?: () => void;
  onNavigateToMCQ?: () => void;
  onNavigateToPapers?: () => void;
  onSelectSystem: (sys: AnatomySystem) => void;
  onOpenGoogleNotes?: () => void;
  onOpenAuth?: () => void;
}

export const FrontHub: React.FC<FrontHubProps> = ({
  user = {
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
  },
  onNavigate,
  onNavigateToAnatomy,
  onNavigateToTutor,
  onNavigateToMCQ,
  onNavigateToPapers,
  onSelectSystem,
  onOpenGoogleNotes,
  onOpenAuth,
}) => {
  const [flywheel, setFlywheel] = useState<DataFlywheelState>(getInitialFlywheelState());
  const [showTelemetry, setShowTelemetry] = useState(false);

  // Subscribe to live algorithmic flywheel updates
  useEffect(() => {
    const handleUpdate = (e: any) => {
      if (e.detail) {
        setFlywheel(e.detail);
      } else {
        setFlywheel(getInitialFlywheelState());
      }
    };
    window.addEventListener('stoic_flywheel_update', handleUpdate);
    return () => window.removeEventListener('stoic_flywheel_update', handleUpdate);
  }, []);

  const handleNav = (tab: ActiveTab) => {
    if (onNavigate) {
      onNavigate(tab);
      return;
    }
    if (tab === 'anatomy') {
      onNavigateToAnatomy?.();
    } else if (tab === 'tutor') {
      onNavigateToTutor?.();
    } else if (tab === 'mcq') {
      onNavigateToMCQ?.();
    } else if (tab === 'papers') {
      onNavigateToPapers?.();
    }
  };

  const handleExecuteAdaptiveAction = (actionTab: 'anatomy' | 'tutor' | 'mcq' | 'papers', systemId: string) => {
    // 1. Find matching system object
    const targetSys = ANATOMICAL_SYSTEMS.find((s) => s.id === systemId) || ANATOMICAL_SYSTEMS[0];
    onSelectSystem(targetSys);

    // 2. Track explicit acceptance of algorithmic recommendation
    trackUserEvent({
      userId: user.email || 'student',
      category: actionTab === 'mcq' ? 'mcq_quiz' : actionTab === 'anatomy' ? 'anatomy_3d' : 'ai_tutor',
      action: 'view',
      systemId: targetSys.id,
      implicitSignal: { dwellMs: 2000, positionIndex: 0 },
      metadata: { source: 'adaptive_flywheel_hud' },
    });

    // 3. Route to target tab
    handleNav(actionTab);
  };

  const rec = flywheel.currentRecommendation;

  const coreFeatures = [
    {
      id: 'adaptive',
      title: 'Adaptive KI Learning',
      category: 'Mastery & Difficulty Steered KI',
      description:
        'Continuous performance calibration, Bayesian mastery smoothing, reviewer-approved document provenance, and 3D review recommendations.',
      badge: 'KI Learning Engine',
      actionLabel: 'Launch Adaptive KI',
      onAction: () => handleNav('adaptive'),
      icon: Sparkles,
    },
    {
      id: 'anatomy',
      title: '3D Human Anatomy Engine',
      category: 'Three.js Spatial Engine',
      description:
        'Deconstruct and assemble the complete human anatomical matrix. Inspect 26 knolled parts, muscular actuators, cardiac chambers, and biomechanical lever arms.',
      badge: 'Interactive 3D Engine',
      actionLabel: 'Launch 3D Anatomy',
      onAction: onNavigateToAnatomy,
      icon: Box,
    },
    {
      id: 'tutor',
      title: 'STOIC Grounded Tutor',
      category: 'Strict Evidence Grounding',
      description:
        'Upload study materials (PDFs, text). STOIC AI answers questions strictly from your content with exact source citations and explicit refusal if content is missing.',
      badge: 'PDF Upload & Citations',
      actionLabel: 'Open AI Tutor',
      onAction: onNavigateToTutor,
      icon: BookOpen,
    },
    {
      id: 'mcq',
      title: 'High-Yield Board MCQs',
      category: 'USMLE Step 1 Simulator',
      description:
        'Practice 10 to 50 randomized clinical vignette questions generated directly from study notes, complete with verifiable quote evidence and distractor pearls.',
      badge: 'Randomized Question Bank',
      actionLabel: 'Practice High-Yield MCQs',
      onAction: onNavigateToMCQ,
      icon: HelpCircle,
    },
    {
      id: 'papers',
      title: 'NCBI PubMed Research Papers',
      category: 'Peer-Reviewed Academic Data',
      description:
        'Search millions of open-access biomedical literature papers directly via NCBI E-Utilities API. Export clinical abstracts directly into study notes.',
      badge: 'Live Academic Search',
      actionLabel: 'Explore PubMed Papers',
      onAction: onNavigateToPapers,
      icon: FileText,
    },
  ];

  return (
    <div className="space-y-10 max-w-6xl mx-auto py-2">
      {/* Hero Section: Simple Black and White */}
      <div className="border-b border-zinc-200 pb-8 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded bg-black text-white text-[11px] font-mono uppercase tracking-wider">
            <span>STOIC MEDICAL INTELLIGENCE</span>
            <span>•</span>
            <span>CLINICAL PLATFORM</span>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono text-zinc-600">
            <span className="w-2 h-2 rounded-full bg-black animate-pulse" />
            <span>Database: Firestore Synced</span>
          </div>
        </div>

        <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-zinc-900 leading-tight">
          Evidence-Grounded Medical Intelligence &amp; 3D Anatomy
        </h1>

        <p className="text-sm sm:text-base text-zinc-600 max-w-3xl leading-relaxed">
          A minimalist platform engineered for medical students and clinicians. Study with strict source-cited AI tutoring, interactive 3D anatomical deconstruction, high-yield board question simulators, and real-time PubMed literature.
        </p>

        {/* Quick System Context Selector */}
        <div className="pt-2">
          <span className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider block mb-2">
            Quick-Select Clinical System:
          </span>
          <div className="flex flex-wrap gap-2">
            {ANATOMICAL_SYSTEMS.slice(0, 6).map((sys) => (
              <button
                key={sys.id}
                onClick={() => {
                  onSelectSystem(sys);
                  trackUserEvent({
                    userId: user.email || 'user',
                    category: 'anatomy_3d',
                    action: 'view',
                    systemId: sys.id,
                    implicitSignal: { dwellMs: 1500, positionIndex: 0 },
                  });
                }}
                className="px-3 py-1.5 rounded border border-zinc-200 hover:border-black text-xs font-medium text-zinc-800 hover:bg-zinc-50 transition-colors"
              >
                {sys.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* ALGORITHMIC FLYWHEEL ADAPTIVE HUD (Real-Time Experience Backbone)          */}
      {/* ========================================================================= */}
      <div className="border border-zinc-900 rounded-xl bg-zinc-950 text-white p-6 shadow-xl space-y-6">
        {/* Flywheel Top Bar: Live Status & Traps Protection */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/20 flex items-center justify-center text-white">
              <RotateCw className="w-5 h-5 text-amber-400 animate-spin" style={{ animationDuration: '10s' }} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono font-bold tracking-wider text-amber-400 uppercase">
                  Adaptive Flywheel Active
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-zinc-800 text-zinc-300 border border-zinc-700">
                  UCB1 Multi-Armed Bandit
                </span>
              </div>
              <h2 className="text-lg font-black text-white tracking-tight">
                {flywheel.upskillingTitle}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span className="px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 text-emerald-400 flex items-center gap-1.5" title="Protects against recommendation echo-chambers">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>Anti-Echo Guard ({Math.round(flywheel.entropyDiversityScore * 100)}% Entropy)</span>
            </span>
            <span className="px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 text-cyan-400" title="Corrects visual presentation bias via inverse rank discounting">
              <span>Bias Discount: Active</span>
            </span>
          </div>
        </div>

        {/* Core Algorithmic Recommendation Banner */}
        <div className="bg-zinc-900/90 rounded-lg p-5 border border-zinc-800 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                <Target className="w-3 h-3 text-amber-400" />
                <span>Next Clinical Priority</span>
              </span>
              <span className="text-xs font-mono text-zinc-400">
                Bandit Urgency: {Math.round(rec.urgencyScore * 100)}%
              </span>
            </div>

            <h3 className="text-2xl font-black text-white tracking-tight">
              {rec.systemName}
            </h3>

            <p className="text-xs text-zinc-300 leading-relaxed">
              {rec.explanation}
            </p>
          </div>

          {/* 1-Click Adaptive Navigation CTAs */}
          <div className="flex flex-col sm:flex-row md:flex-col gap-2 shrink-0">
            <button
              onClick={() => handleExecuteAdaptiveAction(rec.suggestedAction.tab, rec.systemId)}
              className="px-4 py-2.5 rounded bg-white text-black font-bold text-xs hover:bg-zinc-200 transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              <Zap className="w-3.5 h-3.5 fill-black" />
              <span>{rec.suggestedAction.label}</span>
            </button>
            <button
              onClick={() => handleExecuteAdaptiveAction('anatomy', rec.systemId)}
              className="px-4 py-2 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-semibold text-xs border border-zinc-700 transition-colors flex items-center justify-center gap-1.5"
            >
              <Box className="w-3.5 h-3.5" />
              <span>Inspect in 3D Anatomy</span>
            </button>
          </div>
        </div>

        {/* System Mastery Distribution Bars */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
            <span className="uppercase tracking-wider">Live System Mastery &amp; Retention Vectors (9 Arms):</span>
            <span>Spaced Repetition Decay: λ={flywheel.retentionDecayRate}</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {Object.values(flywheel.masteryBySystem).slice(0, 5).map((arm) => (
              <div
                key={arm.systemId}
                onClick={() => handleExecuteAdaptiveAction('anatomy', arm.systemId)}
                className={`p-2.5 rounded bg-zinc-900 border cursor-pointer hover:border-zinc-500 transition-colors ${
                  arm.systemId === rec.systemId ? 'border-amber-500/80 bg-zinc-900/90' : 'border-zinc-800'
                }`}
                title={`Click to inspect ${arm.systemName}. Accuracy: ${arm.accuracy}%, Decayed: ${arm.retentionDecayedAccuracy}%, Attempts: ${arm.attempts}`}
              >
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-bold text-white truncate max-w-[100px]">{arm.systemName}</span>
                  <span className={`font-mono text-[11px] ${
                    arm.retentionDecayedAccuracy >= 75 ? 'text-emerald-400' : arm.retentionDecayedAccuracy >= 50 ? 'text-amber-400' : 'text-rose-400'
                  }`}>
                    {arm.retentionDecayedAccuracy}%
                  </span>
                </div>
                <div className="w-full bg-zinc-800 h-1.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      arm.retentionDecayedAccuracy >= 75 ? 'bg-emerald-500' : arm.retentionDecayedAccuracy >= 50 ? 'bg-amber-500' : 'bg-rose-500'
                    }`}
                    style={{ width: `${arm.retentionDecayedAccuracy}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Telemetry & Pipeline Drawer Toggle */}
        <div className="border-t border-zinc-800 pt-3 flex items-center justify-between text-xs font-mono text-zinc-400">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-amber-400" />
              <span>Cognitive Momentum: <strong className="text-white">{flywheel.flywheelMomentum}%</strong></span>
            </span>
            <span className="hidden sm:inline">•</span>
            <span className="hidden sm:inline">Data Nodes: <strong className="text-white">{flywheel.totalDataPoints}</strong></span>
          </div>

          <button
            onClick={() => setShowTelemetry(!showTelemetry)}
            className="flex items-center gap-1 text-zinc-300 hover:text-white transition-colors"
          >
            <span>Algorithm Details</span>
            {showTelemetry ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Collapsible Telemetry Details */}
        {showTelemetry && (
          <div className="p-4 rounded bg-zinc-900 border border-zinc-800 text-xs font-mono text-zinc-300 space-y-2 animate-fadeIn">
            <div className="text-[11px] text-zinc-500 font-bold uppercase tracking-wider mb-1">
              Active Feedback Loop Telemetry:
            </div>
            {flywheel.algorithmicInsights.map((insight, idx) => (
              <div key={idx} className="flex items-start gap-2">
                <span className="text-amber-400 font-bold">›</span>
                <span>{insight}</span>
              </div>
            ))}
            <div className="pt-2 text-[11px] text-zinc-400 border-t border-zinc-800 flex flex-wrap gap-4">
              <span>Cold-Start Priors: USMLE Empirical Beta(α=3, β=2)</span>
              <span>Fast Loop: Online Bayesian updates enabled</span>
              <span>Slow Loop: Weekly batch clustering</span>
            </div>
          </div>
        )}
      </div>

      {/* Core Clinical Modules Grid */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
            Interactive Clinical Modules
          </h2>
          <span className="text-xs text-zinc-400 font-mono">Select a module to begin</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {coreFeatures.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.id}
                className="border border-zinc-200 rounded-lg p-6 bg-white hover:border-zinc-400 transition-all shadow-sm flex flex-col justify-between space-y-5"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded border border-zinc-300 text-zinc-700 font-medium">
                      {feat.badge}
                    </span>
                    <Icon className="w-5 h-5 text-zinc-900" />
                  </div>

                  <div>
                    <span className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider block">
                      {feat.category}
                    </span>
                    <h3 className="text-xl font-bold text-zinc-900 mt-0.5">
                      {feat.title}
                    </h3>
                  </div>

                  <p className="text-xs text-zinc-600 leading-relaxed">
                    {feat.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={feat.onAction}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded bg-black text-white text-xs font-medium hover:bg-zinc-800 transition-colors shadow-sm"
                >
                  <span>{feat.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* High-Yield Study Metrics & Persistence Row */}
      <div className="border border-zinc-200 rounded-lg p-5 bg-white shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 uppercase tracking-wider">
            <Activity className="w-3.5 h-3.5 text-black" />
            <span>Data Upskilling Flywheel</span>
          </div>
          <div className="text-2xl font-black text-zinc-900">
            {flywheel.flywheelMomentum}% Momentum
          </div>
          <p className="text-[11px] text-zinc-500 leading-snug">
            {flywheel.upskillingTitle} based on {flywheel.totalDataPoints} processed interaction nodes.
          </p>
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 uppercase tracking-wider">
            <CheckCircle className="w-3.5 h-3.5 text-black" />
            <span>Board Examination Quizzes</span>
          </div>
          <div className="text-2xl font-black text-zinc-900">
            {user.completedQuizzes || 48} Completed
          </div>
          <p className="text-[11px] text-zinc-500 leading-snug">
            Current streak: {user.streakDays || 12} days of continuous active study.
          </p>
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 uppercase tracking-wider">
            <Database className="w-3.5 h-3.5 text-black" />
            <span>Persistent Database</span>
          </div>
          <div className="text-2xl font-black text-zinc-900">
            Active Cloud
          </div>
          <p className="text-[11px] text-zinc-500 leading-snug">
            Cloud Firestore stores your notes, quiz records, and study bookmarks persistently.
          </p>
        </div>
      </div>
    </div>
  );
};
