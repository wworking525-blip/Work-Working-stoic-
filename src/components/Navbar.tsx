import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  Menu,
  X,
  Box,
  BookOpen,
  HelpCircle,
  Layers,
  ChevronRight,
  Wifi,
  WifiOff,
  RefreshCw,
  User,
  Crown,
} from 'lucide-react';
import { ANATOMICAL_SYSTEMS, AnatomySystem } from '../utils/anatomyData';
import {
  type StoicProfile,
  type SubscriptionTier,
  formatTierLabel,
  isProTier,
} from '../utils/stoicOfflineStore';

export type ActiveTab = 'front' | 'anatomy' | 'tutor' | 'mcq';
export type SyncPillStatus = 'synced' | 'offline-ready' | 'syncing';

interface NavbarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onSelectSystemFromSearch: (system: AnatomySystem) => void;
  profile: StoicProfile;
  effectiveTier: SubscriptionTier;
  isOnline: boolean;
  syncStatus: SyncPillStatus;
  pendingSyncCount: number;
  onManualSync: () => void;
  onOpenAuth: () => void;
  onOpenUpgrade: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onTabChange,
  onSelectSystemFromSearch,
  profile,
  effectiveTier,
  isOnline,
  syncStatus,
  pendingSyncCount,
  onManualSync,
  onOpenAuth,
  onOpenUpgrade,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
        setSearchQuery('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen]);

  const filteredSystems = useMemo(() => {
    if (!searchOpen) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return ANATOMICAL_SYSTEMS;
    return ANATOMICAL_SYSTEMS.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.shortSummary.toLowerCase().includes(q) ||
        s.parts.some((p) => p.name.toLowerCase().includes(q))
    );
  }, [searchOpen, searchQuery]);

  const navItems: { id: ActiveTab; label: string; icon: React.ReactNode }[] = [
    { id: 'front', label: 'Home', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'anatomy', label: '3D Anatomy', icon: <Box className="w-3.5 h-3.5" /> },
    { id: 'tutor', label: 'Clinical Tutor', icon: <BookOpen className="w-3.5 h-3.5" /> },
    { id: 'mcq', label: 'MCQs', icon: <HelpCircle className="w-3.5 h-3.5" /> },
  ];

  const isPro = isProTier(effectiveTier);
  const accountLabel =
    !profile.isGuest && profile.email && !profile.email.endsWith('.local')
      ? profile.email.split('@')[0]
      : 'Sign In';

  const pillLabel =
    syncStatus === 'syncing'
      ? 'Syncing...'
      : syncStatus === 'synced' && isOnline
      ? 'Synced'
      : 'Offline Ready';

  return (
    <>
      <header className="sticky top-0 z-40 bg-[#000000] text-[#FFFFFF] border-b border-[#262626]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2 sm:gap-3">
          {/* Brand Logo */}
          <div className="flex items-center gap-5 min-w-0">
            <button
              type="button"
              onClick={() => onTabChange('front')}
              className="flex items-center gap-2 sm:gap-2.5 group text-left shrink-0"
            >
              <div className="w-7 h-7 rounded bg-[#FFFFFF] flex items-center justify-center text-[#000000] font-black text-sm">
                S
              </div>
              <div className="flex flex-col">
                <span className="text-base font-black tracking-wider text-[#FFFFFF] leading-none">
                  Stoic
                </span>
                <span className="hidden sm:block text-[9px] font-mono uppercase tracking-widest text-[#888888] mt-0.5">
                  Clinical Monochrome
                </span>
              </div>
            </button>

            {/* Desktop Navigation Tabs */}
            <nav className="hidden lg:flex items-center gap-1">
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#FFFFFF] text-[#000000]'
                        : 'text-[#888888] hover:text-[#FFFFFF] hover:bg-[#121212]'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right Action Tools: Offline Ready/Synced Pill + Search + Pro + Account */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Monochrome Offline Ready / Synced Status Pill */}
            <button
              type="button"
              onClick={onManualSync}
              title={
                pendingSyncCount > 0
                  ? `${pendingSyncCount} local item(s) queued for Supabase sync. Click to sync now.`
                  : 'Offline cache verified. Click to refresh sync.'
              }
              className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-full border border-[#262626] bg-[#121212] hover:border-[#FFFFFF] text-[10px] sm:text-[11px] font-mono text-[#FFFFFF] transition-colors"
            >
              {syncStatus === 'syncing' ? (
                <RefreshCw className="w-3 h-3 animate-spin text-[#FFFFFF]" />
              ) : isOnline && syncStatus === 'synced' ? (
                <Wifi className="w-3 h-3 text-[#FFFFFF]" />
              ) : (
                <WifiOff className="w-3 h-3 text-[#888888]" />
              )}
              <span className="hidden sm:inline">{pillLabel}</span>
              <span className="sm:hidden">
                {syncStatus === 'syncing'
                  ? 'Syncing'
                  : syncStatus === 'synced' && isOnline
                  ? 'Synced'
                  : 'Offline'}
              </span>
              {pendingSyncCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#FFFFFF] text-[#000000] text-[9px] font-bold">
                  {pendingSyncCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#262626] bg-[#121212] text-[#888888] hover:text-[#FFFFFF] hover:border-[#FFFFFF] text-xs font-medium transition-colors"
              aria-label="Search Anatomy"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Search...</span>
              <kbd className="hidden xl:inline px-1 py-0.5 rounded text-[10px] bg-[#000000] border border-[#262626] text-[#888888]">
                ⌘K
              </kbd>
            </button>

            {/* Upgrade / Tier Button */}
            <button
              type="button"
              onClick={onOpenUpgrade}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-bold transition-colors ${
                isPro
                  ? 'border border-[#FFFFFF] bg-[#121212] text-[#FFFFFF] hover:bg-[#262626]'
                  : 'bg-[#FFFFFF] text-[#000000] hover:bg-[#E5E5E5]'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {isPro ? formatTierLabel(effectiveTier) : 'Upgrade Pro'}
              </span>
            </button>

            {/* Account Button */}
            <button
              type="button"
              onClick={onOpenAuth}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#262626] bg-[#121212] hover:border-[#FFFFFF] text-[#FFFFFF] text-xs font-medium transition-colors"
              aria-label="Account and Offline License"
            >
              <User className="w-3.5 h-3.5 text-[#888888]" />
              <span className="hidden md:inline max-w-[96px] truncate">{accountLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-1.5 rounded border border-[#262626] text-[#888888] hover:text-[#FFFFFF]"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Navigation */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#262626] bg-[#000000] px-4 py-3 space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onTabChange(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2 px-3 py-2 rounded text-xs font-semibold ${
                  activeTab === item.id
                    ? 'bg-[#FFFFFF] text-[#000000]'
                    : 'text-[#888888] hover:bg-[#121212] hover:text-[#FFFFFF]'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Global Quick Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-start justify-center pt-20 px-4"
          onClick={() => {
            setSearchOpen(false);
            setSearchQuery('');
          }}
        >
          <div
            className="bg-[#FFFFFF] text-[#000000] rounded-xl border border-[#262626] w-full max-w-xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 border-b border-[#E5E5E5] flex items-center gap-2">
              <Search className="w-4 h-4 text-[#888888]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search organs, systems, or anatomical landmarks..."
                autoFocus
                className="w-full text-xs outline-none text-[#000000] placeholder-[#888888]"
              />
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery('');
                }}
                className="px-1.5 py-0.5 rounded border border-[#E5E5E5] text-[#888888] hover:text-[#000000] text-[10px] font-mono"
              >
                ESC
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto p-2 space-y-1">
              {filteredSystems.map((sys) => (
                <button
                  key={sys.id}
                  type="button"
                  onClick={() => {
                    onSelectSystemFromSearch(sys);
                    onTabChange('anatomy');
                    setSearchOpen(false);
                    setSearchQuery('');
                  }}
                  className="w-full text-left p-2.5 rounded-lg hover:bg-[#E5E5E5] flex items-center justify-between text-xs transition-colors"
                >
                  <div>
                    <div className="font-bold text-[#000000]">{sys.name}</div>
                    <div className="text-[11px] text-[#555555] truncate max-w-md">
                      {sys.shortSummary}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#888888]" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
