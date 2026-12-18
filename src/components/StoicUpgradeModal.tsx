import React, { useState } from 'react';
import { X, Check, RefreshCw, ExternalLink, Shield, Sparkles } from 'lucide-react';
import {
  type StoicProfile,
  type SubscriptionTier,
  buildRazorpayCheckoutUrl,
  formatTierLabel,
  isProTier,
} from '../utils/stoicOfflineStore';
import { fetchAndCacheProfile, RAZORPAY_PAYMENT_LINKS } from '../utils/stoicSupabase';

interface StoicUpgradeModalProps {
  open: boolean;
  onClose: () => void;
  profile: StoicProfile;
  effectiveTier: SubscriptionTier;
  onProfileRefreshed: (profile: StoicProfile) => void;
}

export const StoicUpgradeModal: React.FC<StoicUpgradeModalProps> = ({
  open,
  onClose,
  profile,
  effectiveTier,
  onProfileRefreshed,
}) => {
  const [refreshing, setRefreshing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (!open) return null;

  const firstYearUrl = buildRazorpayCheckoutUrl(
    RAZORPAY_PAYMENT_LINKS['1st_year_pro'],
    '1st_year_pro',
    profile.email
  );
  const allAccessUrl = buildRazorpayCheckoutUrl(
    RAZORPAY_PAYMENT_LINKS.all_access,
    'all_access',
    profile.email
  );

  const handleRefreshStatus = async () => {
    setRefreshing(true);
    setStatusMessage(null);
    try {
      const res = await fetchAndCacheProfile();
      onProfileRefreshed(res.profile);
      if (res.source === 'supabase') {
        setStatusMessage(
          `Synced from Supabase: ${formatTierLabel(res.profile.subscription_tier)}${
            res.profile.subscription_expires_at
              ? ` (valid until ${new Date(res.profile.subscription_expires_at).toLocaleDateString()})`
              : ''
          }.`
        );
      } else {
        setStatusMessage(
          res.error
            ? `Using local offline license (${formatTierLabel(res.profile.subscription_tier)}): ${res.error}`
            : `Offline cache verified: ${formatTierLabel(res.profile.subscription_tier)}. Sign in while online after payment to pull live updates.`
        );
      }
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Upgrade Stoic Pro"
    >
      <div
        className="w-full max-w-3xl bg-[#FFFFFF] text-[#000000] border border-[#262626] rounded-xl shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pure Black Header */}
        <div className="bg-[#000000] text-[#FFFFFF] px-6 py-5 border-b border-[#262626] flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-[#888888]">
              <Sparkles className="w-3 h-3 text-[#FFFFFF]" />
              <span>Stoic Membership</span>
            </div>
            <h2 className="text-xl font-black tracking-tight">Upgrade Stoic Pro</h2>
            <p className="text-xs text-[#888888]">
              100% offline-cached license after activation — works inside dissection halls, labs, and hospital wards.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded border border-[#262626] text-[#888888] hover:text-[#FFFFFF] hover:border-[#FFFFFF] transition-colors"
            aria-label="Close upgrade modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tier Cards */}
        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Free Tier */}
            <div className="rounded-xl border border-[#E5E5E5] bg-[#FFFFFF] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#888888]">
                    Free Tier
                  </span>
                  {effectiveTier === 'free' && (
                    <span className="px-2 py-0.5 rounded bg-[#E5E5E5] text-[#000000] text-[10px] font-bold uppercase">
                      Current
                    </span>
                  )}
                </div>
                <div className="text-2xl font-black text-[#000000]">₹0</div>
                <ul className="space-y-2 text-xs text-[#000000]">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>Basic 3D Anatomy Explore mode</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>2 offline note-to-MCQ uploads / day</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>Basic clinical &amp; goniometry checklists</span>
                  </li>
                </ul>
              </div>
              <div className="text-[11px] font-mono text-[#888888] border-t border-[#E5E5E5] pt-3">
                Always available offline
              </div>
            </div>

            {/* 1st Year Pro */}
            <div className="rounded-xl border-2 border-[#000000] bg-[#FFFFFF] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase tracking-wider font-bold text-[#000000]">
                    1st Year Pro
                  </span>
                  {effectiveTier === '1st_year_pro' && (
                    <span className="px-2 py-0.5 rounded bg-[#000000] text-[#FFFFFF] text-[10px] font-bold uppercase">
                      Active
                    </span>
                  )}
                </div>
                <div className="text-2xl font-black text-[#000000]">
                  Annual <span className="text-xs font-normal text-[#888888]">/ 365 days</span>
                </div>
                <ul className="space-y-2 text-xs text-[#000000]">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>Full 3D Anatomy Self-Test pin quizzes</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>Unlimited offline Notes Simplifier &amp; Auto-MCQ</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>Unlimited RGUHS Past Paper analysis</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    <span>Electrotherapy equipment guides (IFT, TENS, US, SWD)</span>
                  </li>
                </ul>
              </div>

              <a
                href={firstYearUrl || '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-lg bg-[#000000] hover:bg-[#262626] text-[#FFFFFF] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <span>Unlock 1st Year Pro</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            {/* All Access Pro */}
            <div className="rounded-xl border border-[#262626] bg-[#121212] text-[#FFFFFF] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono uppercase tracking-wider text-[#FFFFFF]">
                    All Access
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[#FFFFFF] text-[#000000] text-[10px] font-bold uppercase">
                    {effectiveTier === 'all_access' ? 'Active' : 'Complete'}
                  </span>
                </div>
                <div className="text-2xl font-black text-[#FFFFFF]">
                  All Years <span className="text-xs font-normal text-[#888888]">/ 365 days</span>
                </div>
                <ul className="space-y-2 text-xs text-[#E5E5E5]">
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#FFFFFF]" />
                    <span>Everything in 1st Year Pro across all clinical years</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#FFFFFF]" />
                    <span>Priority self-upskilling RGUHS high-yield question bank</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#FFFFFF]" />
                    <span>Full offline dissection &amp; hospital ward license caching</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#FFFFFF]" />
                    <span>All Electrotherapy &amp; Muscle Stimulator protocols</span>
                  </li>
                </ul>
              </div>

              <a
                href={allAccessUrl || '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-lg bg-[#FFFFFF] hover:bg-[#E5E5E5] text-[#000000] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <span>Unlock All Access</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Refresh Subscription Status Bar */}
          <div className="rounded-lg border border-[#E5E5E5] bg-[#F5F5F5] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-[#000000] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                <span>
                  Current License: {formatTierLabel(effectiveTier)}{' '}
                  {isProTier(effectiveTier) ? '(Pro Unlocked Offline)' : '(Guest / Free)'}
                </span>
              </div>
              <p className="text-[11px] text-[#555555]">
                Completed Razorpay checkout? Click refresh to fetch your updated <code className="font-mono">public.profiles</code> tier.
              </p>
            </div>

            <button
              type="button"
              onClick={handleRefreshStatus}
              disabled={refreshing}
              className="shrink-0 px-4 py-2 rounded-lg bg-[#000000] hover:bg-[#262626] text-[#FFFFFF] text-xs font-bold flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? 'Refreshing...' : 'Refresh Subscription Status'}</span>
            </button>
          </div>

          {statusMessage && (
            <div className="p-3 rounded-lg bg-[#121212] text-[#FFFFFF] border border-[#262626] text-xs font-mono">
              {statusMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
