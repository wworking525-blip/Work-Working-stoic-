import React, { useState } from 'react';
import { X, Lock, Mail, User, LogOut, ShieldCheck, WifiOff, ArrowRight } from 'lucide-react';
import {
  type StoicProfile,
  type SubscriptionTier,
  createGuestProfile,
  saveCachedProfile,
  formatTierLabel,
} from '../utils/stoicOfflineStore';
import {
  signInWithEmailPassword,
  signUpWithEmailPassword,
  signOutStoic,
  isSupabaseClientConfigured,
} from '../utils/stoicSupabase';

interface StoicAuthModalProps {
  open: boolean;
  onClose: () => void;
  profile: StoicProfile;
  effectiveTier: SubscriptionTier;
  onProfileChange: (profile: StoicProfile) => void;
  onOpenUpgrade: () => void;
}

const STUDY_YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Intern / Resident'];

export const StoicAuthModal: React.FC<StoicAuthModalProps> = ({
  open,
  onClose,
  profile,
  effectiveTier,
  onProfileChange,
  onOpenUpgrade,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState(profile.year_of_study || '1st Year');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  if (!open) return null;

  const isSignedInAccount = !profile.isGuest && Boolean(profile.email) && !profile.email.endsWith('.local');
  const supabaseReady = isSupabaseClientConfigured();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!email.trim() || !password.trim()) {
      setErrorMsg('Enter both email and password.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        const res = await signInWithEmailPassword(email, password);
        if (res.error) {
          setErrorMsg(res.error);
        } else if (res.profile) {
          onProfileChange(res.profile);
          setInfoMsg('Signed in and cached subscription license for offline use.');
          setTimeout(() => onClose(), 500);
        }
      } else {
        const res = await signUpWithEmailPassword(email, password, yearOfStudy);
        if (res.error) {
          setErrorMsg(res.error);
        } else if (res.needsEmailConfirm) {
          setInfoMsg('Account created. Confirm your email inbox, then sign in to sync your profile.');
        } else if (res.profile) {
          onProfileChange(res.profile);
          setInfoMsg('Account created and cached locally for offline access.');
          setTimeout(() => onClose(), 500);
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGuestContinue = () => {
    const guest = createGuestProfile(yearOfStudy);
    saveCachedProfile(guest);
    onProfileChange(guest);
    onClose();
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      const guest = await signOutStoic();
      onProfileChange(guest);
      setInfoMsg('Signed out. Offline Guest Preview active.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Stoic Account Authentication"
    >
      <div
        className="w-full max-w-md bg-[#FFFFFF] text-[#000000] border border-[#262626] rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pure Black Minimalist Clinical Header */}
        <div className="bg-[#000000] text-[#FFFFFF] px-6 py-5 border-b border-[#262626] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded bg-[#FFFFFF] text-[#000000] font-black text-base flex items-center justify-center">
              S
            </div>
            <div>
              <h2 className="text-base font-black tracking-wider uppercase leading-none">
                Stoic
              </h2>
              <p className="text-[11px] font-mono text-[#888888] mt-1">
                Offline-First Clinical Account
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded border border-[#262626] text-[#888888] hover:text-[#FFFFFF] hover:border-[#FFFFFF] transition-colors"
            aria-label="Close account modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Cached Profile Summary */}
          <div className="p-3.5 rounded-lg bg-[#121212] text-[#FFFFFF] border border-[#262626] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-widest text-[#888888]">
                Active Offline License
              </span>
              <span className="px-2 py-0.5 rounded bg-[#FFFFFF] text-[#000000] text-[10px] font-bold uppercase tracking-wider">
                {formatTierLabel(effectiveTier)}
              </span>
            </div>
            <div className="text-xs font-medium truncate">
              {isSignedInAccount ? profile.email : 'Offline Guest Preview (Free Tier)'}
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#888888]">
              <span>Year: {profile.year_of_study || '1st Year'}</span>
              <span>
                {profile.subscription_expires_at
                  ? `Valid until ${new Date(profile.subscription_expires_at).toLocaleDateString()}`
                  : 'Local Cache Ready'}
              </span>
            </div>
          </div>

          {isSignedInAccount ? (
            <div className="space-y-3">
              <div className="p-3 rounded-lg border border-[#E5E5E5] bg-[#FFFFFF] text-xs text-[#000000] flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Your profile and subscription tier are cached locally. Even inside dissection halls or wards with zero internet, your unlocked tools stay active.
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenUpgrade();
                  }}
                  className="py-2.5 px-3 rounded-lg bg-[#000000] text-[#FFFFFF] text-xs font-semibold hover:bg-[#262626] transition-colors"
                >
                  Manage Pro Plan
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  disabled={busy}
                  className="py-2.5 px-3 rounded-lg border border-[#262626] text-[#000000] text-xs font-semibold hover:bg-[#E5E5E5] transition-colors flex items-center justify-center gap-1.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Mode Toggle */}
              <div className="grid grid-cols-2 p-1 rounded-lg bg-[#E5E5E5]">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`py-1.5 rounded-md text-xs font-bold transition-colors ${
                    mode === 'login'
                      ? 'bg-[#000000] text-[#FFFFFF]'
                      : 'text-[#000000] hover:bg-[#FFFFFF]/60'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`py-1.5 rounded-md text-xs font-bold transition-colors ${
                    mode === 'signup'
                      ? 'bg-[#000000] text-[#FFFFFF]'
                      : 'text-[#000000] hover:bg-[#FFFFFF]/60'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {!supabaseReady && (
                <div className="p-3 rounded-lg border border-[#E5E5E5] bg-[#F5F5F5] text-[11px] text-[#000000] leading-relaxed">
                  <strong>Offline Mode Active:</strong> Add <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
                  <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> (see <code className="font-mono">BACKEND_SETUP.md</code>) to enable cloud sign-in, or continue immediately below.
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#000000] flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email Address</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@college.edu"
                    className="w-full px-3 py-2 rounded-lg border border-[#262626] bg-[#FFFFFF] text-[#000000] text-xs placeholder-[#888888] focus:outline-none focus:ring-2 focus:ring-[#000000]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#000000] flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Password</span>
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full px-3 py-2 rounded-lg border border-[#262626] bg-[#FFFFFF] text-[#000000] text-xs placeholder-[#888888] focus:outline-none focus:ring-2 focus:ring-[#000000]"
                  />
                </div>

                {mode === 'signup' && (
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-[#000000] flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5" />
                      <span>Year of Study</span>
                    </label>
                    <select
                      value={yearOfStudy}
                      onChange={(e) => setYearOfStudy(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-[#262626] bg-[#FFFFFF] text-[#000000] text-xs focus:outline-none focus:ring-2 focus:ring-[#000000]"
                    >
                      {STUDY_YEARS.map((yr) => (
                        <option key={yr} value={yr}>
                          {yr}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {errorMsg && (
                  <div className="p-2.5 rounded-lg bg-[#121212] text-[#FFFFFF] border border-[#262626] text-[11px]">
                    {errorMsg}
                  </div>
                )}

                {infoMsg && (
                  <div className="p-2.5 rounded-lg bg-[#E5E5E5] text-[#000000] border border-[#262626] text-[11px] font-medium">
                    {infoMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#000000] hover:bg-[#262626] text-[#FFFFFF] text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  <span>
                    {busy
                      ? 'Authenticating...'
                      : mode === 'login'
                      ? 'Sign In & Sync Profile'
                      : 'Create Stoic Account'}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>

              <div className="pt-2 border-t border-[#E5E5E5]">
                <button
                  type="button"
                  onClick={handleGuestContinue}
                  className="w-full py-2.5 px-4 rounded-lg border border-[#262626] bg-[#FFFFFF] hover:bg-[#E5E5E5] text-[#000000] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <WifiOff className="w-3.5 h-3.5" />
                  <span>Continue Offline / Guest Preview</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
