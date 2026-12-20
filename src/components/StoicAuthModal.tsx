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
  signInWithGoogleOAuth,
  signOutStoic,
  updateProfileYearOfStudy,
  getSupabaseConfigStatus,
} from '../utils/stoicSupabase';

interface StoicAuthModalProps {
  open: boolean;
  onClose: () => void;
  profile: StoicProfile;
  effectiveTier: SubscriptionTier;
  schemaSetupNotice?: string | null;
  onProfileChange: (profile: StoicProfile) => void;
  onOpenUpgrade: () => void;
}

const STUDY_YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Intern / Resident'];

export const StoicAuthModal: React.FC<StoicAuthModalProps> = ({
  open,
  onClose,
  profile,
  effectiveTier,
  schemaSetupNotice = null,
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
  const supabaseConfig = getSupabaseConfigStatus();
  const supabaseReady = supabaseConfig.configured;

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const res = await signInWithGoogleOAuth();
      if (res.error) {
        setErrorMsg(res.error);
      } else {
        setInfoMsg('Redirecting to Google sign-in via Supabase Auth...');
      }
    } finally {
      setBusy(false);
    }
  };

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

  const handleYearUpdate = async (nextYear: string) => {
    setYearOfStudy(nextYear);
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const res = await updateProfileYearOfStudy(nextYear);
      if (!res.ok) {
        setErrorMsg(res.error || 'Could not update year of study.');
      } else {
        const updated = { ...profile, year_of_study: nextYear, cachedAt: new Date().toISOString() };
        saveCachedProfile(updated);
        onProfileChange(updated);
        setInfoMsg(`Updated study year to ${nextYear}.`);
      }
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
              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-[#000000] flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" />
                  <span>Year of Study</span>
                </label>
                <select
                  value={profile.year_of_study || yearOfStudy}
                  disabled={busy}
                  onChange={(e) => void handleYearUpdate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#262626] bg-[#FFFFFF] text-[#000000] text-xs focus:outline-none focus:ring-2 focus:ring-[#000000] disabled:opacity-50"
                >
                  {STUDY_YEARS.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
              </div>
              {schemaSetupNotice && (
                <div className="p-2.5 rounded-lg border border-[#262626] bg-[#F5F5F5] text-[#000000] text-[11px] leading-relaxed">
                  <strong>Database Setup Pending:</strong> {schemaSetupNotice}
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
                <div className="p-3 rounded-lg border border-[#E5E5E5] bg-[#F5F5F5] text-[11px] text-[#000000] leading-relaxed space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <strong>Supabase Setup Needed</strong>
                    <span className="font-mono text-[10px] text-[#555555] truncate">
                      {supabaseConfig.url.replace(/^https:\/\//, '')}
                    </span>
                  </div>
                  <p>{supabaseConfig.issue || 'Add VITE_SUPABASE_ANON_KEY to enable cloud sign-in.'}</p>
                </div>
              )}

              {supabaseReady && (
                <div className="px-3 py-1.5 rounded-lg border border-[#E5E5E5] bg-[#F5F5F5] text-[10px] font-mono text-[#000000] flex items-center justify-between">
                  <span>Connected Project</span>
                  <span className="truncate">{supabaseConfig.url.replace(/^https:\/\//, '')}</span>
                </div>
              )}

              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={busy}
                className="w-full py-2.5 px-4 rounded-lg border border-[#262626] bg-[#FFFFFF] hover:bg-[#F5F5F5] text-[#000000] text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.66v3.05h3.87c2.26-2.09 3.57-5.17 3.57-9.15z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.87-3.05c-1.08.72-2.45 1.16-4.06 1.16-3.13 0-5.78-2.11-6.73-4.96H1.25v3.15C3.26 21.36 7.34 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.24c-.25-.72-.38-1.49-.38-2.24s.13-1.52.38-2.24V6.61H1.25C.45 8.22 0 10.05 0 12s.45 3.78 1.25 5.39l4.02-3.15z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.64 1.25 6.61l4.02 3.15c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              <div className="relative flex items-center justify-center">
                <div className="border-t border-[#E5E5E5] w-full" />
                <span className="bg-[#FFFFFF] px-2 text-[10px] font-mono uppercase text-[#888888] absolute">
                  or email
                </span>
              </div>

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
