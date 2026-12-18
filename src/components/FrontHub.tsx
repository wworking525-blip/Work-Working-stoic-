import React from 'react';
import {
  Box,
  BookOpen,
  HelpCircle,
  ArrowRight,
  Layers,
  CheckCircle2,
  Shield,
  WifiOff,
  Crown,
} from 'lucide-react';
import { ANATOMICAL_SYSTEMS, AnatomySystem } from '../utils/anatomyData';
import { ActiveTab } from './Navbar';
import {
  type SubscriptionTier,
  formatTierLabel,
  isProTier,
} from '../utils/stoicOfflineStore';

interface FrontHubProps {
  onNavigate: (tab: ActiveTab) => void;
  onSelectSystem: (sys: AnatomySystem) => void;
  effectiveTier: SubscriptionTier;
  cachedBankCount: number;
  remainingUploadsLabel: string;
  onOpenAuth: () => void;
  onOpenUpgrade: () => void;
}

export const FrontHub: React.FC<FrontHubProps> = ({
  onNavigate,
  onSelectSystem,
  effectiveTier,
  cachedBankCount,
  remainingUploadsLabel,
  onOpenAuth,
  onOpenUpgrade,
}) => {
  const isPro = isProTier(effectiveTier);

  const coreFeatures = [
    {
      id: 'anatomy' as ActiveTab,
      title: '3D Human Anatomy Lab',
      category: 'Spatial Dissection Engine',
      description:
        'Explore interactive anatomical layers, isolate individual organs and muscular actuators, and deconstruct structures smoothly offline with Exploded View.',
      badge: isPro ? 'Explore + Pro Self-Test' : '3D Explore Mode',
      actionLabel: 'Launch 3D Anatomy',
      icon: Box,
    },
    {
      id: 'tutor' as ActiveTab,
      title: 'Offline Notes Simplifier & Tutor',
      category: '100% Client-Side Grounding',
      description:
        'Upload lecture PDFs or clinical notes directly in your browser. Extract text offline, simplify dense physiology, and run verbatim source-cited Q&A with zero paid APIs.',
      badge: 'Zero-API Client Engine',
      actionLabel: 'Open Clinical Tutor',
      icon: BookOpen,
    },
    {
      id: 'mcq' as ActiveTab,
      title: 'Self-Upskilling Board MCQs',
      category: 'RGUHS & Clinical Analytics',
      description:
        'Generate randomized board-style MCQs locally from notes or anatomical systems. Track attempt difficulty offline and auto-sync anonymized analytics to Supabase when online.',
      badge: `${remainingUploadsLabel}`,
      actionLabel: 'Practice High-Yield MCQs',
      icon: HelpCircle,
    },
  ];

  return (
    <div className="space-y-8 max-w-6xl mx-auto py-2">
      {/* Pure Black High-Contrast Hero */}
      <div className="rounded-2xl bg-[#121212] border border-[#262626] p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFFFFF] text-[#000000] text-[10px] font-mono font-bold uppercase tracking-widest">
            <span>STOIC</span>
            <span>•</span>
            <span>OFFLINE-FIRST CLINICAL SUITE</span>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-[#262626] bg-[#000000] text-[11px] font-mono text-[#E5E5E5]">
              <Shield className="w-3 h-3 text-[#FFFFFF]" />
              <span>{formatTierLabel(effectiveTier)}</span>
            </span>
            {!isPro && (
              <button
                type="button"
                onClick={onOpenUpgrade}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-[#FFFFFF] text-[#000000] hover:bg-[#E5E5E5] text-[11px] font-bold transition-colors"
              >
                <Crown className="w-3 h-3" />
                <span>Upgrade Stoic Pro</span>
              </button>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-[#FFFFFF] leading-tight">
            Stoic — 3D Anatomy, Offline Clinical Tutor &amp; Self-Upskilling MCQs
          </h1>
          <p className="text-sm sm:text-base text-[#888888] max-w-3xl leading-relaxed">
            Engineered in clinical monochrome for dissection halls, anatomy labs, and hospital wards. Parse notes client-side, drill 3D spatial structures, and cache your license &amp; high-yield question bank locally for uninterrupted offline study.
          </p>
        </div>

        {/* Quick System Context Selector */}
        <div className="pt-2 border-t border-[#262626]">
          <span className="text-[10px] font-mono uppercase tracking-widest text-[#888888] block mb-2.5">
            Quick-Launch 3D Clinical System:
          </span>
          <div className="flex flex-wrap gap-2">
            {ANATOMICAL_SYSTEMS.slice(0, 6).map((sys) => (
              <button
                key={sys.id}
                type="button"
                onClick={() => onSelectSystem(sys)}
                className="text-xs px-3 py-1.5 rounded-lg border border-[#262626] bg-[#000000] hover:bg-[#FFFFFF] hover:text-[#000000] transition-colors text-[#FFFFFF] font-medium"
              >
                {sys.name}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Three Core Features Grid — Crisp White Cards on Pure Black Canvas */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-mono font-bold uppercase tracking-widest text-[#888888]">
            Core Clinical Modules
          </h2>
          <span className="text-xs text-[#888888] font-mono">
            {cachedBankCount > 0
              ? `${cachedBankCount} cached questions offline`
              : '100% client-side ready'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {coreFeatures.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.id}
                className="group border border-[#E5E5E5] rounded-xl p-6 bg-[#FFFFFF] text-[#000000] transition-all flex flex-col justify-between gap-6"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-wider px-2.5 py-0.5 rounded bg-[#000000] text-[#FFFFFF]">
                      {feat.badge}
                    </span>
                    <Icon className="w-5 h-5 text-[#000000]" />
                  </div>

                  <div>
                    <div className="text-[10px] font-mono font-semibold uppercase tracking-widest text-[#888888]">
                      {feat.category}
                    </div>
                    <h3 className="text-lg font-black text-[#000000] mt-0.5">
                      {feat.title}
                    </h3>
                  </div>

                  <p className="text-xs text-[#333333] leading-relaxed">
                    {feat.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(feat.id)}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#000000] hover:bg-[#262626] text-[#FFFFFF] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <span>{feat.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Offline Architecture & Subscription Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
        <div className="p-4 rounded-xl border border-[#262626] bg-[#121212] text-[#FFFFFF] space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold">
            <WifiOff className="w-4 h-4 text-[#FFFFFF]" />
            <span>Dissection-Hall Offline Cache</span>
          </div>
          <p className="text-[11px] text-[#888888] leading-relaxed">
            Your subscription tier and downloaded question bank mirror to localStorage &amp; IndexedDB so Pro tools work without signal.
          </p>
        </div>

        <div className="p-4 rounded-xl border border-[#262626] bg-[#121212] text-[#FFFFFF] space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold">
            <Layers className="w-4 h-4 text-[#FFFFFF]" />
            <span>100% Client-Side PDF &amp; NLP</span>
          </div>
          <p className="text-[11px] text-[#888888] leading-relaxed">
            Zero external paid AI APIs. Notes simplification, verbatim evidence search, and board MCQ synthesis execute directly on-device.
          </p>
        </div>

        <div className="p-4 rounded-xl border border-[#262626] bg-[#121212] text-[#FFFFFF] space-y-2 flex flex-col justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 text-[#FFFFFF]" />
              <span>Supabase Cloud Sync</span>
            </div>
            <p className="text-[11px] text-[#888888] leading-relaxed">
              Sign in to sync your tier and contribute anonymized MCQ difficulty rankings automatically whenever online.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="text-left text-[11px] font-mono uppercase tracking-wider text-[#FFFFFF] underline underline-offset-4 hover:text-[#E5E5E5]"
          >
            Open Account / Guest Settings →
          </button>
        </div>
      </div>
    </div>
  );
};
