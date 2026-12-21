import React, { useEffect, useState } from 'react';
import { X, Zap, Search } from 'lucide-react';
import { DermatomeEntry, loadDermatomes } from '../utils/physioAtlas';

interface DermatomesDrawerProps {
  open: boolean;
  onClose: () => void;
  highlightedRoots?: string[];
}

export const DermatomesDrawer: React.FC<DermatomesDrawerProps> = ({
  open,
  onClose,
  highlightedRoots = [],
}) => {
  const [entries, setEntries] = useState<DermatomeEntry[]>([]);
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'upper' | 'lower'>('all');

  useEffect(() => {
    if (!open) return;
    let active = true;
    loadDermatomes()
      .then((data) => {
        if (active) setEntries(data);
      })
      .catch(() => {
        if (active) setEntries([]);
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const normalizedHighlight = new Set(highlightedRoots.map((r) => r.toUpperCase()));
  const filtered = entries.filter((e) => {
    const isUpper = e.root.startsWith('C') || e.root.startsWith('T');
    if (filterMode === 'upper' && !isUpper) return false;
    if (filterMode === 'lower' && isUpper) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      e.root.toLowerCase().includes(q) ||
      e.dermatome.toLowerCase().includes(q) ||
      e.myotome.toLowerCase().includes(q) ||
      e.reflex.toLowerCase().includes(q) ||
      e.peripheralNerves.some((n) => n.toLowerCase().includes(q))
    );
  });

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs" data-testid="dermatomes-drawer">
      <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-zinc-200 flex flex-col">
        <div className="p-4 border-b border-zinc-200 bg-zinc-950 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded bg-amber-400 text-zinc-950 flex items-center justify-center">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold">Dermatomes, Myotomes &amp; Reflexes</h3>
              <p className="text-[11px] text-zinc-400">Quick-lookup C4–S2 spinal root screen</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dermatomes drawer"
            className="p-1 text-zinc-400 hover:text-white rounded"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-zinc-200 bg-zinc-50 space-y-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search root, muscle, reflex, or nerve (e.g. L5, Achilles)..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-zinc-200 rounded-lg focus:outline-none focus:border-black"
            />
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold">
            {([
              ['all', 'All (C4–S2)'],
              ['upper', 'Upper Limb'],
              ['lower', 'Lower Limb'],
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterMode(key)}
                className={`px-2.5 py-1 rounded border transition-colors ${
                  filterMode === key
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {normalizedHighlight.size > 0 && (
            <div className="text-[11px] text-amber-900 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded">
              Highlighted from selected structure:{' '}
              <strong>{Array.from(normalizedHighlight).join(', ')}</strong>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {filtered.map((item) => {
            const isHi = normalizedHighlight.has(item.root.toUpperCase());
            return (
              <div
                key={item.root}
                className={`rounded-lg border p-3 text-xs space-y-1.5 transition-colors ${
                  isHi
                    ? 'border-amber-400 bg-amber-50 shadow-xs'
                    : 'border-zinc-200 bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded font-mono font-extrabold text-xs ${
                        isHi ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-900 text-white'
                      }`}
                    >
                      {item.root}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      {item.region.replace('-', ' / ')}
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold text-zinc-600 bg-zinc-100 px-2 py-0.5 rounded border border-zinc-200">
                    DTR: {item.reflex}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-800">
                  <span className="font-bold text-zinc-950">Dermatome: </span>
                  {item.dermatome}
                </div>
                <div className="text-[11px] text-zinc-800">
                  <span className="font-bold text-zinc-950">Myotome: </span>
                  {item.myotome}
                </div>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {item.peripheralNerves.map((n) => (
                    <span
                      key={n}
                      className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-[10px] text-zinc-700 font-medium"
                    >
                      {n}
                    </span>
                  ))}
                </div>
                <div className="text-[10px] text-zinc-600 border-t border-zinc-100 pt-1">
                  {item.clinicalNote}
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="text-center py-8 text-xs text-zinc-500">
              No spinal roots match your search filter.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
