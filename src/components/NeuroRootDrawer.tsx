import React, { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, RotateCcw, Search, X, Zap } from 'lucide-react';
import { NeuroRootEntry, loadNeuroRoots } from '../utils/physioDataLoader';

interface NeuroRootDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  highlightRoots?: string[];
}

export const NeuroRootDrawer: React.FC<NeuroRootDrawerProps> = ({
  isOpen,
  onClose,
  highlightRoots = [],
}) => {
  const [roots, setRoots] = useState<NeuroRootEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [query, setQuery] = useState('');
  const [regionTab, setRegionTab] = useState<'all' | 'upper' | 'lower'>('all');

  useEffect(() => {
    if (!isOpen || roots.length > 0) return;
    let active = true;
    setLoading(true);
    setLoadError(null);
    loadNeuroRoots()
      .then((data) => {
        if (active) setRoots(data);
      })
      .catch(() => {
        if (active) setLoadError('Could not load C2–S4 spinal root data.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, roots.length, retryNonce]);

  if (!isOpen) return null;

  const filtered = roots.filter((r) => {
    const isUpper = r.root.startsWith('C') || r.root.startsWith('T');
    if (regionTab === 'upper' && !isUpper) return false;
    if (regionTab === 'lower' && isUpper) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      r.root.toLowerCase().includes(q) ||
      r.dermatome.toLowerCase().includes(q) ||
      r.myotome.toLowerCase().includes(q) ||
      r.reflex.toLowerCase().includes(q) ||
      r.nerves.some((n) => n.toLowerCase().includes(q))
    );
  });

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex justify-end">
      <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-zinc-200 flex flex-col">
        <div className="p-4 border-b border-zinc-200 flex items-center justify-between gap-2 bg-zinc-50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-violet-100 border border-violet-200 flex items-center justify-center">
              <Zap className="w-4 h-4 text-violet-700" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-zinc-900">
                Dermatomes, Myotomes &amp; Reflexes
              </h3>
              <p className="text-[11px] text-zinc-500">
                C2–S4 Quick-Lookup • Offline Physio Reference
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-black hover:bg-zinc-200/70 transition-colors cursor-pointer"
            aria-label="Close spinal roots drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-zinc-100 space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter root (C7, S1), nerve (sciatic), or reflex..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-black"
            />
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold">
            {(
              [
                ['all', 'All (C2–S4)'],
                ['upper', 'Upper (C2–T1)'],
                ['lower', 'Lower (L2–S4)'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setRegionTab(key)}
                className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  regionTab === key
                    ? 'bg-black text-white'
                    : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading C2–S4 reference...</span>
            </div>
          ) : loadError ? (
            <div
              role="alert"
              className="py-10 px-4 text-center rounded-xl border border-red-200 bg-red-50 space-y-2.5 text-xs"
            >
              <AlertTriangle className="w-5 h-5 text-red-600 mx-auto" />
              <p className="text-red-900 font-semibold">{loadError}</p>
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="px-3 py-1.5 rounded-lg bg-black hover:bg-zinc-800 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-zinc-500 italic">
              No spinal roots match your filter.
            </div>
          ) : (
            filtered.map((item) => {
              const isHighlighted = highlightRoots.includes(item.root);
              return (
                <div
                  key={item.root}
                  className={`rounded-xl border p-3 space-y-1.5 text-xs transition-all ${
                    isHighlighted
                      ? 'bg-violet-50 border-violet-400 ring-2 ring-violet-200'
                      : 'bg-white border-zinc-200 hover:border-zinc-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded font-mono font-extrabold text-xs bg-black text-white">
                        {item.root}
                      </span>
                      {isHighlighted && (
                        <span className="text-[10px] font-bold text-violet-800 bg-violet-100 px-1.5 py-0.5 rounded">
                          Linked to Selection
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-zinc-500">
                      DTR: <strong className="text-zinc-800">{item.reflex}</strong>
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-800 leading-snug">
                    <span className="font-bold text-zinc-600">Dermatome:</span> {item.dermatome}
                  </div>
                  <div className="text-[11px] text-zinc-800 leading-snug">
                    <span className="font-bold text-zinc-600">Myotome:</span> {item.myotome}
                  </div>
                  <div className="text-[11px] text-sky-900 bg-sky-50 border border-sky-100 rounded px-2 py-1">
                    <span className="font-bold">Key Screen:</span> {item.myotomeTest}
                  </div>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {item.nerves.map((n) => (
                      <span
                        key={n}
                        className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-[10px] text-zinc-700"
                      >
                        {n}
                      </span>
                    ))}
                  </div>
                  <p className="text-[10px] text-zinc-500 italic pt-0.5 leading-snug">
                    {item.clinicalNote}
                  </p>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
