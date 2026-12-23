import React, { useEffect, useState } from 'react';
import {
  UserProfile,
  safeGetStorageItem,
  safeSetStorageItem,
  saveUserToStorage,
} from '../utils/userStore';
import {
  getSupabaseClient,
  isSupabaseConfigured,
  getSupabaseKeyFormat,
} from '../utils/supabase';
import {
  getPendingSyncCount,
  normalizeInstagramHandle,
  pullAndMergeCloudState,
  queueStudyCheckin,
  saveProfileWithSync,
} from '../utils/cloudSync';
import {
  X,
  Mail,
  Lock,
  User,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Cloud,
  CloudOff,
  AlertCircle,
  LogOut,
  RefreshCw,
  Flame,
  Trophy,
  AtSign,
} from 'lucide-react';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  onLoginSuccess: (user: UserProfile) => void;
  onSignOutSuccess: () => void;
}

const STUDY_STAGES = ['1st Year', '2nd Year', '3rd/4th Year', 'Clinician'] as const;
const LOCAL_PREVIEW_KEY = 'stoic_local_preview_profile_v1';

function friendlyAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please check and try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please open the confirmation link sent to your email before signing in.';
  }
  if (lower.includes('provider is not enabled') || lower.includes('unsupported provider')) {
    return 'Google Sign-In is not turned on yet in Supabase. Turn on Google under Authentication → Providers, or sign in with Email/Password.';
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists. Switch to Sign In instead.';
  }
  if (lower.includes('password should be at least')) {
    return 'Please choose a password with at least 6 characters.';
  }
  return message || 'Could not sign in right now. Please try again.';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onLoginSuccess,
  onSignOutSuccess,
}) => {
  const supabaseReady = isSupabaseConfigured();
  const keyFormat = getSupabaseKeyFormat();

  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [instagramInput, setInstagramInput] = useState('');
  const [studyStage, setStudyStage] = useState<string>('1st Year');

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setPendingCount(getPendingSyncCount());
    if (currentUser.isAuthenticated) {
      setName(currentUser.name || '');
      setInstagramInput(currentUser.instagramHandle || '');
      setStudyStage(currentUser.onboardingAnswers?.yearOfStudy || '1st Year');
    }
  }, [isOpen, currentUser]);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!supabaseReady) {
      setErrorMsg('Add your Supabase URL and key in .env to turn on Google Sign-In.');
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      setErrorMsg('Cloud sign-in is unavailable right now. Please try Email or retry shortly.');
      return;
    }

    setGoogleLoading(true);
    try {
      const redirectTo =
        typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : undefined;
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo },
      });
      if (error) {
        setErrorMsg(friendlyAuthError(error.message));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setErrorMsg(friendlyAuthError(msg));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    const cleanName = name.trim();
    const cleanHandle = normalizeInstagramHandle(instagramInput);

    if (!cleanEmail || !password) {
      setErrorMsg('Please enter both your email address and password.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      // Safe local preview fallback only when Supabase keys aren't in .env
      if (!supabaseReady) {
        const storedRaw = safeGetStorageItem(LOCAL_PREVIEW_KEY);
        let savedPreview: Partial<UserProfile> = {};
        if (storedRaw) {
          try {
            savedPreview = JSON.parse(storedRaw) as Partial<UserProfile>;
          } catch {
            savedPreview = {};
          }
        }
        const previewUser: UserProfile = {
          ...currentUser,
          ...savedPreview,
          id: savedPreview.id || 'usr-local-preview',
          name: cleanName || savedPreview.name || cleanEmail.split('@')[0] || 'Guest Scholar',
          email: cleanEmail,
          instagramHandle: cleanHandle || savedPreview.instagramHandle || '',
          title: 'Local Preview • Device Storage',
          isAuthenticated: true,
          authProvider: 'local_preview',
          profileUpdatedAt: new Date().toISOString(),
        };
        saveUserToStorage(previewUser);
        safeSetStorageItem(LOCAL_PREVIEW_KEY, JSON.stringify(previewUser));
        onLoginSuccess(previewUser);
        setSuccessMsg('Signed in on this device (local preview mode).');
        setTimeout(() => {
          setSuccessMsg(null);
          onClose();
        }, 900);
        return;
      }

      const client = getSupabaseClient();
      if (!client) {
        throw new Error('Could not connect to Supabase right now.');
      }

      if (isSignUp) {
        const { data, error } = await client.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              full_name: cleanName || cleanEmail.split('@')[0],
              display_name: cleanName || cleanEmail.split('@')[0],
              instagram_handle: cleanHandle,
              year_of_study: studyStage,
            },
          },
        });
        if (error) throw error;

        if (data.user && !data.session) {
          setSuccessMsg(
            'Account created! Check your email to confirm your account, then sign in.'
          );
          setIsSignUp(false);
          return;
        }

        if (data.user && data.session) {
          const baseUser: UserProfile = {
            ...currentUser,
            id: data.user.id,
            name: cleanName || cleanEmail.split('@')[0] || 'Medical Scholar',
            email: data.user.email || cleanEmail,
            instagramHandle: cleanHandle,
            onboardingAnswers: { ...(currentUser.onboardingAnswers || {}), yearOfStudy: studyStage },
            title: 'Supabase Member',
            isAuthenticated: true,
            authProvider: 'supabase',
            profileUpdatedAt: new Date().toISOString(),
          };
          const { user: syncedUser } = await saveProfileWithSync(baseUser, {
            name: baseUser.name,
            instagramHandle: cleanHandle,
            yearOfStudy: studyStage,
          });
          await queueStudyCheckin('app', 10);
          onLoginSuccess(syncedUser);
          setSuccessMsg(`Welcome, ${syncedUser.name}! Your progress is now protected.`);
          setTimeout(() => {
            setSuccessMsg(null);
            onClose();
          }, 1000);
        }
      } else {
        const { data, error } = await client.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) throw error;

        if (data.user) {
          const baseUser: UserProfile = {
            ...currentUser,
            id: data.user.id,
            name:
              data.user.user_metadata?.display_name ||
              data.user.user_metadata?.full_name ||
              data.user.user_metadata?.name ||
              currentUser.name ||
              cleanEmail.split('@')[0],
            email: data.user.email || cleanEmail,
            avatar: data.user.user_metadata?.avatar_url || '',
            title: 'Supabase Member',
            isAuthenticated: true,
            authProvider: 'supabase',
          };
          const { user: mergedUser, result } = await pullAndMergeCloudState(baseUser);
          setSyncMessage(result.message);
          setPendingCount(result.pending);
          onLoginSuccess(mergedUser);
          setSuccessMsg(`Welcome back, ${mergedUser.name}!`);
          setTimeout(() => {
            setSuccessMsg(null);
            onClose();
          }, 900);
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      setErrorMsg(friendlyAuthError(msg));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const { user: updated, result } = await saveProfileWithSync(currentUser, {
        name: name.trim() || currentUser.name,
        instagramHandle: instagramInput,
        yearOfStudy: studyStage,
      });
      setInstagramInput(updated.instagramHandle || '');
      setPendingCount(result.pending);
      setSyncMessage(result.message);
      onLoginSuccess(updated);
      setSuccessMsg(
        updated.instagramHandle
          ? `Profile saved! Instagram: @${updated.instagramHandle}`
          : 'Profile saved!'
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setErrorMsg(null);
    try {
      const { user: merged, result } = await pullAndMergeCloudState(currentUser);
      setSyncMessage(result.message);
      setPendingCount(result.pending);
      onLoginSuccess(merged);
      setSuccessMsg(result.mode === 'cloud' ? 'Cloud sync complete!' : result.message);
    } catch {
      setErrorMsg('Still offline — your changes remain safely saved on this device.');
    } finally {
      setSyncing(false);
    }
  };

  const handleSignOut = async () => {
    setErrorMsg(null);
    try {
      if (supabaseReady && currentUser.authProvider === 'supabase') {
        const client = getSupabaseClient();
        if (client) await client.auth.signOut();
      }
    } catch {
      // Proceed cleanly with local sign-out state
    }
    onSignOutSuccess();
    onClose();
  };

  // =========================================================================
  // SIGNED-IN VIEW: Profile Settings & Optional Instagram Handle
  // =========================================================================
  if (currentUser.isAuthenticated) {
    return (
      <div
        className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Profile Settings"
      >
        <div className="bg-white w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl border border-zinc-200 shadow-2xl p-5 sm:p-6 relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-lg text-zinc-400 hover:text-black hover:bg-zinc-100 transition-colors cursor-pointer"
            aria-label="Close profile"
          >
            <X className="w-4 h-4" />
          </button>

          {/* Header */}
          <div className="flex items-center gap-3 mb-4 pr-8">
            <div className="w-12 h-12 rounded-full bg-black text-white font-bold text-lg flex items-center justify-center shrink-0">
              {currentUser.name ? currentUser.name[0].toUpperCase() : 'S'}
            </div>
            <div className="min-w-0">
              <h3 className="text-lg font-extrabold text-zinc-900 truncate">
                {currentUser.name}
              </h3>
              <p className="text-xs text-zinc-500 truncate">{currentUser.email || 'Guest account'}</p>
            </div>
          </div>

          {/* Sync Status Banner */}
          <div className="mb-4 p-3 rounded-xl bg-zinc-50 border border-zinc-200 text-xs flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              {supabaseReady && pendingCount === 0 ? (
                <Cloud className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <CloudOff className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="font-bold text-zinc-800">
                  {supabaseReady
                    ? pendingCount > 0
                      ? `${pendingCount} change${pendingCount === 1 ? '' : 's'} queued on device`
                      : 'Private Cloud Sync Ready'
                    : 'Saved on This Device Only'}
                </div>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  {syncMessage ||
                    (supabaseReady
                      ? 'Your data is private to your account (RLS enabled).'
                      : 'Add your Supabase keys in .env to sync across devices.')}
                </p>
              </div>
            </div>
            {supabaseReady && (
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={syncing}
                className="px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white hover:border-black text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                <span>Sync</span>
              </button>
            )}
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-3 gap-2 mb-4">
            <div className="rounded-xl border border-zinc-200 p-2.5 text-center bg-white">
              <div className="flex items-center justify-center gap-1 text-amber-500 mb-0.5">
                <Flame className="w-3.5 h-3.5" />
                <span className="text-sm font-black text-zinc-900">{currentUser.streakDays || 0}</span>
              </div>
              <div className="text-[10px] text-zinc-500 font-medium">Day Streak</div>
            </div>
            <div className="rounded-xl border border-zinc-200 p-2.5 text-center bg-white">
              <div className="flex items-center justify-center gap-1 text-emerald-600 mb-0.5">
                <Trophy className="w-3.5 h-3.5" />
                <span className="text-sm font-black text-zinc-900">
                  {Math.max(currentUser.longestStreak || 0, currentUser.streakDays || 0)}
                </span>
              </div>
              <div className="text-[10px] text-zinc-500 font-medium">Best Streak</div>
            </div>
            <div className="rounded-xl border border-zinc-200 p-2.5 text-center bg-white">
              <div className="text-sm font-black text-zinc-900 mb-0.5">
                {currentUser.points || 0}
              </div>
              <div className="text-[10px] text-zinc-500 font-medium">Study XP</div>
            </div>
          </div>

          {/* Feedback */}
          {successMsg && (
            <div className="mb-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="mb-3 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Profile Settings Form */}
          <form onSubmit={handleSaveProfile} className="space-y-3.5">
            <div className="space-y-1">
              <label htmlFor="profile-display-name" className="text-xs font-bold text-zinc-700">
                Display Name
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="profile-display-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full text-sm pl-9 pr-3 py-2.5 rounded-xl border border-zinc-300 bg-white text-zinc-900 focus:outline-none focus:border-black"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="profile-instagram-handle" className="text-xs font-bold text-zinc-700">
                Instagram Handle <span className="font-normal text-zinc-400">(optional)</span>
              </label>
              <div className="relative">
                <AtSign className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="profile-instagram-handle"
                  type="text"
                  value={instagramInput}
                  onChange={(e) => setInstagramInput(e.target.value)}
                  placeholder="yourhandle"
                  maxLength={31}
                  autoCapitalize="none"
                  autoCorrect="off"
                  className="w-full text-sm pl-9 pr-3 py-2.5 rounded-xl border border-zinc-300 bg-white text-zinc-900 focus:outline-none focus:border-black"
                />
              </div>
              <p className="text-[11px] text-zinc-400">
                Optional. Spaces and leading @ are cleaned up automatically.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-zinc-700">Study Stage</div>
              <div className="grid grid-cols-2 gap-2">
                {STUDY_STAGES.map((stage) => (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => setStudyStage(stage)}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      studyStage === stage
                        ? 'bg-black text-white border-black'
                        : 'bg-white text-zinc-700 border-zinc-200 hover:border-black'
                    }`}
                  >
                    {stage}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full py-3 rounded-xl bg-black hover:bg-zinc-800 text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
            </button>
          </form>

          {/* Sign Out */}
          <div className="mt-4 pt-4 border-t border-zinc-100 flex items-center justify-between gap-2">
            <span className="text-[11px] text-zinc-400">
              Signing out keeps your local backup safe.
            </span>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-3 py-2 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // SIGNED-OUT VIEW: Supabase Google & Email/Password Sign-In
  // =========================================================================
  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isSignUp ? 'Create Account' : 'Sign in to STOIC'}
    >
      <div className="bg-white w-full max-w-md max-h-[86dvh] overflow-y-auto rounded-2xl border border-zinc-200 shadow-2xl p-5 sm:p-6 relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-3.5 right-3.5 p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-black hover:bg-zinc-100 transition-colors cursor-pointer"
          aria-label="Close modal"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Brand Header */}
        <div className="text-center mb-5">
          <div className="w-10 h-10 mx-auto rounded-xl bg-black text-white font-bold text-lg flex items-center justify-center mb-2 shadow-sm">
            S
          </div>
          <h3 className="text-xl font-extrabold text-zinc-900 tracking-tight">
            {isSignUp ? 'Create Free Account' : 'Sign in to STOIC'}
          </h3>
          <p className="text-xs text-zinc-500 mt-1">
            Save streaks, quiz mastery, and notes safely across devices
          </p>
        </div>

        {/* Cloud Status */}
        <div className="mb-4 p-2.5 rounded-xl bg-zinc-50 border border-zinc-200 text-[11px] text-zinc-700 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {supabaseReady ? (
              <Cloud className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            ) : (
              <CloudOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            )}
            <span className="truncate">
              {supabaseReady
                ? 'Supabase Connected • Private RLS Sync'
                : 'Device-Only Preview • Keys not added yet'}
            </span>
          </div>
          <span className="text-zinc-500 font-mono text-[10px] shrink-0">
            {supabaseReady ? (keyFormat === 'publishable' ? 'Live' : 'Anon') : 'Local'}
          </span>
        </div>

        {/* Alerts */}
        {successMsg && (
          <div className="mb-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Google Sign-In */}
        <div className="space-y-3 mb-4">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={googleLoading}
            className="w-full py-2.5 px-4 rounded-xl border border-zinc-300 hover:border-black text-zinc-800 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-zinc-50 transition-colors cursor-pointer disabled:opacity-50"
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
            <span>{googleLoading ? 'Opening Google...' : 'Continue with Google'}</span>
          </button>

          <div className="relative flex items-center justify-center">
            <div className="border-t border-zinc-200 w-full" />
            <span className="bg-white px-2 text-[10px] uppercase font-mono text-zinc-400 absolute">
              or use email
            </span>
          </div>
        </div>

        {/* Email Form */}
        <form onSubmit={handleEmailSubmit} className="space-y-3">
          {isSignUp && (
            <>
              <div className="space-y-1">
                <label htmlFor="auth-name" className="text-xs font-bold text-zinc-700">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Alex Chen"
                    className="w-full text-sm pl-9 pr-3 py-2.5 rounded-xl border border-zinc-300 bg-white text-zinc-900 focus:outline-none focus:border-black"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="auth-instagram" className="text-xs font-bold text-zinc-700">
                  Instagram Handle <span className="font-normal text-zinc-400">(optional)</span>
                </label>
                <div className="relative">
                  <AtSign className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-instagram"
                    type="text"
                    value={instagramInput}
                    onChange={(e) => setInstagramInput(e.target.value)}
                    placeholder="yourhandle"
                    maxLength={31}
                    autoCapitalize="none"
                    className="w-full text-sm pl-9 pr-3 py-2.5 rounded-xl border border-zinc-300 bg-white text-zinc-900 focus:outline-none focus:border-black"
                  />
                </div>
              </div>
            </>
          )}

          <div className="space-y-1">
            <label htmlFor="auth-email" className="text-xs font-bold text-zinc-700">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@medical.edu"
                className="w-full text-sm pl-9 pr-3 py-2.5 rounded-xl border border-zinc-300 bg-white text-zinc-900 focus:outline-none focus:border-black"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="auth-password" className="text-xs font-bold text-zinc-700">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full text-sm pl-9 pr-3 py-2.5 rounded-xl border border-zinc-300 bg-white text-zinc-900 focus:outline-none focus:border-black"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-black hover:bg-zinc-800 text-white font-bold text-xs shadow-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <span>{loading ? 'Working...' : isSignUp ? 'Create Account' : 'Sign In'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>

        <div className="mt-4 pt-3 border-t border-zinc-100 flex items-center justify-between text-xs text-zinc-500 gap-2">
          <div className="flex items-center gap-1">
            <span>{isSignUp ? 'Have an account?' : 'New here?'}</span>
            <button
              type="button"
              onClick={() => {
                setIsSignUp(!isSignUp);
                setErrorMsg(null);
              }}
              className="font-bold text-black hover:underline cursor-pointer px-1.5 py-2 min-h-[36px] inline-flex items-center"
            >
              {isSignUp ? 'Sign In' : 'Sign Up'}
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="font-semibold text-zinc-500 hover:text-black cursor-pointer px-2.5 py-2 min-h-[36px] rounded-lg hover:bg-zinc-100"
          >
            Later
          </button>
        </div>

        <div className="mt-3 flex items-center justify-center gap-1.5 text-[10px] text-zinc-400">
          <ShieldCheck className="w-3.5 h-3.5 text-zinc-700" />
          <span>Each student&apos;s data stays private with Row Level Security</span>
        </div>
      </div>
    </div>
  );
};
