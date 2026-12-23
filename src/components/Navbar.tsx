import React, { useState } from 'react';
import {
  Search,
  Box,
  BookOpen,
  HelpCircle,
  FileText,
  ChevronRight,
  Bookmark,
} from 'lucide-react';
import { ANATOMICAL_SYSTEMS, AnatomySystem } from '../utils/anatomyData';
import { UserProfile } from '../utils/userStore';

export type ActiveTab = 'anatomy' | 'tutor' | 'mcq' | 'papers';

interface NavbarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onSelectSystemFromSearch: (system: AnatomySystem) => void;
  onOpenGoogleNotes: () => void;
  onOpenAuth: () => void;
  currentUser: UserProfile;
}

const NAV_ITEMS: {
  id: ActiveTab;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'anatomy', label: '3D Anatomy', mobileLabel: '3D Anatomy', icon: Box },
  { id: 'tutor', label: 'AI Tutor', mobileLabel: 'AI Tutor', icon: BookOpen },
  { id: 'mcq', label: 'MCQs & Past Papers', mobileLabel: 'MCQs', icon: HelpCircle },
  { id: 'papers', label: 'Research Papers', mobileLabel: 'Research', icon: FileText },
];

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onTabChange,
  onSelectSystemFromSearch,
  onOpenGoogleNotes,
  onOpenAuth,
  currentUser,
}) => {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const filteredSystems = ANATOMICAL_SYSTEMS.filter(
    (s) =>
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.shortSummary.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.parts.some((p) => p.name.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <>
      {/* Clean Minimal Top Bar (no clutter or overflow on 390px phone screens) */}
      <header className="sticky top-0 z-40 bg-white border-b border-zinc-200">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-2">
          {/* Brand Logo */}
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => onTabChange('anatomy')}
              className="flex items-center gap-2 text-left shrink-0 whitespace-nowrap cursor-pointer"
            >
              <div className="w-8 h-8 rounded-lg bg-black flex items-center justify-center text-white font-bold text-sm shrink-0">
                S
              </div>
              <div className="flex flex-col">
                <span className="text-sm font-black tracking-wider text-black leading-none">
                  STOIC
                </span>
                <span className="text-[9px] font-mono uppercase tracking-widest text-zinc-500 whitespace-nowrap">
                  Physio Atlas
                </span>
              </div>
            </button>

            {/* Desktop 4-Tab Bar */}
            <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-black text-white'
                        : 'text-zinc-600 hover:text-black hover:bg-zinc-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Right Utility Actions (compact, easy to tap >=38px, zero crowding on 390px) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 min-w-[38px] min-h-[38px] rounded-lg border border-zinc-200 text-zinc-700 hover:text-black hover:border-black text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              aria-label="Search anatomy"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Search</span>
            </button>

            <button
              type="button"
              onClick={onOpenGoogleNotes}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 min-w-[38px] min-h-[38px] rounded-lg border border-zinc-200 text-zinc-700 hover:text-black hover:border-black text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              aria-label="Open Notes"
              title="Open saved study notes"
            >
              <Bookmark className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Notes</span>
            </button>

            <button
              type="button"
              onClick={onOpenAuth}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 min-w-[38px] min-h-[38px] rounded-lg border border-zinc-200 hover:border-black whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              title={
                currentUser.isAuthenticated
                  ? 'Account settings'
                  : 'Sign in to sync your study progress'
              }
            >
              <div className="w-5 h-5 rounded-full bg-zinc-900 text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                {currentUser.isAuthenticated && currentUser.name
                  ? currentUser.name[0].toUpperCase()
                  : 'S'}
              </div>
              <span className="text-xs font-semibold text-zinc-800 hidden sm:inline max-w-[96px] truncate">
                {currentUser.isAuthenticated && currentUser.name
                  ? currentUser.name
                  : 'Sign in'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Phone Bottom Navigation Bar (4 big thumb-friendly buttons, like Instagram/Duolingo) */}
      <nav
        aria-label="Mobile bottom navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-zinc-200 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-[60px]">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex flex-col items-center justify-center gap-1 min-w-0 px-1 transition-colors cursor-pointer ${
                  isActive ? 'text-black font-bold' : 'text-zinc-500 font-medium'
                }`}
              >
                <div
                  className={`px-3 py-1 rounded-full transition-colors ${
                    isActive ? 'bg-zinc-900 text-white' : 'bg-transparent text-zinc-500'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <span className="text-[11px] leading-none truncate max-w-full">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Quick Search Modal (no heavy blur for smooth phone performance) */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-start justify-center pt-16 sm:pt-20 px-3">
          <div className="bg-white rounded-xl border border-zinc-300 w-full max-w-xl shadow-xl overflow-hidden">
            <div className="p-3 border-b border-zinc-200 flex items-center gap-2">
              <Search className="w-4 h-4 text-zinc-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search muscles, bones, joints, or nerves..."
                autoFocus
                className="w-full py-2 text-sm outline-none text-zinc-900 placeholder-zinc-400"
              />
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery('');
                }}
                className="px-3 py-2 min-h-[36px] rounded-lg text-zinc-600 hover:text-black hover:bg-zinc-100 text-xs font-semibold cursor-pointer shrink-0"
              >
                Close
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
                  className="w-full text-left p-2.5 rounded-lg hover:bg-zinc-100 flex items-center justify-between text-xs transition-colors cursor-pointer"
                >
                  <div className="min-w-0 pr-2">
                    <div className="font-bold text-zinc-900 truncate">{sys.name}</div>
                    <div className="text-[11px] text-zinc-500 truncate">
                      {sys.shortSummary}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
