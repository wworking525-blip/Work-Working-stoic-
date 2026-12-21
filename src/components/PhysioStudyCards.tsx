import React, { useMemo, useState } from 'react';
import { Bookmark, Download, Pencil, Plus, Search, Trash2, X, Cloud, Check } from 'lucide-react';
import {
  PhysioStudyCard,
  StudyCardColor,
  filterStudyCards,
} from '../utils/physioAtlas';

interface PhysioStudyCardsProps {
  open: boolean;
  onClose: () => void;
  cards: PhysioStudyCard[];
  onAddCard: (card: Omit<PhysioStudyCard, 'id' | 'createdAt'>) => void;
  onUpdateCard?: (id: string, patch: Partial<PhysioStudyCard>) => void;
  onDeleteCard: (id: string) => void;
}

const COLOR_STYLES: Record<StudyCardColor, { card: string; badge: string; dot: string }> = {
  sky: {
    card: 'bg-sky-50/90 border-sky-200',
    badge: 'bg-sky-200/80 text-sky-950',
    dot: 'bg-sky-500',
  },
  amber: {
    card: 'bg-amber-50/90 border-amber-200',
    badge: 'bg-amber-200/80 text-amber-950',
    dot: 'bg-amber-500',
  },
  emerald: {
    card: 'bg-emerald-50/90 border-emerald-200',
    badge: 'bg-emerald-200/80 text-emerald-950',
    dot: 'bg-emerald-500',
  },
  rose: {
    card: 'bg-rose-50/90 border-rose-200',
    badge: 'bg-rose-200/80 text-rose-950',
    dot: 'bg-rose-500',
  },
  violet: {
    card: 'bg-violet-50/90 border-violet-200',
    badge: 'bg-violet-200/80 text-violet-950',
    dot: 'bg-violet-500',
  },
};

export const PhysioStudyCards: React.FC<PhysioStudyCardsProps> = ({
  open,
  onClose,
  cards,
  onAddCard,
  onUpdateCard,
  onDeleteCard,
}) => {
  const [showNew, setShowNew] = useState(false);
  const [query, setQuery] = useState('');
  const [title, setTitle] = useState('');
  const [keyAction, setKeyAction] = useState('');
  const [innervation, setInnervation] = useState('');
  const [clinicalNote, setClinicalNote] = useState('');
  const [color, setColor] = useState<StudyCardColor>('sky');
  const [filterColor, setFilterColor] = useState<StudyCardColor | 'all'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNote, setEditNote] = useState('');

  const visibleCards = useMemo(
    () => filterStudyCards(cards, query, filterColor),
    [cards, query, filterColor]
  );

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddCard({
      title: title.trim(),
      structureName: title.trim(),
      region: 'all',
      system: 'muscles',
      color,
      keyAction: keyAction.trim() || 'Key biomechanical action.',
      innervation: innervation.trim() || 'Verify nerve root & peripheral nerve.',
      clinicalNote: clinicalNote.trim(),
      specialTests: [],
    });
    setTitle('');
    setKeyAction('');
    setInnervation('');
    setClinicalNote('');
    setShowNew(false);
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(cards, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'physio-study-cards.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      data-testid="study-cards-modal"
    >
      <div className="bg-white border border-zinc-200 rounded-xl shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
        <div className="p-4 border-b border-zinc-200 bg-zinc-950 text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-white text-zinc-950 flex items-center justify-center shrink-0">
              <Bookmark className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold">Physio Study Cards</h3>
              <p className="text-[11px] text-zinc-400 flex items-center gap-1">
                <Cloud className="w-3 h-3" />
                <span>Color-coded MSK summary cards • Local JSON (+ optional Supabase sync)</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleExport}
              className="px-2 py-1 rounded border border-zinc-700 hover:bg-zinc-800 text-[11px] font-semibold flex items-center gap-1"
              title="Export study cards JSON"
            >
              <Download className="w-3 h-3" />
              <span className="hidden sm:inline">Export</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close study cards"
              className="p-1 text-zinc-400 hover:text-white rounded"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Search + Filter + Create Bar */}
        <div className="p-3 border-b border-zinc-200 bg-zinc-50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
            <div className="relative flex-1 max-w-[220px]">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search cards..."
                className="w-full pl-8 pr-2.5 py-1 text-xs bg-white text-zinc-900 border border-zinc-200 rounded-lg focus:outline-none focus:border-black"
              />
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setFilterColor('all')}
                className={`px-2 py-1 rounded text-[11px] font-semibold border ${
                  filterColor === 'all'
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-zinc-700 border-zinc-200'
                }`}
              >
                All ({cards.length})
              </button>
              {(Object.keys(COLOR_STYLES) as StudyCardColor[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setFilterColor(c)}
                  aria-label={`Filter ${c} cards`}
                  className={`w-6 h-6 rounded-full flex items-center justify-center border ${
                    filterColor === c
                      ? 'border-black scale-110'
                      : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <span className={`w-3.5 h-3.5 rounded-full ${COLOR_STYLES[c].dot}`} />
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowNew((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-black hover:bg-zinc-800 text-white text-xs font-semibold flex items-center gap-1 shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showNew ? 'Cancel' : 'New Card'}</span>
          </button>
        </div>

        {showNew && (
          <form onSubmit={handleSubmit} className="p-4 border-b border-zinc-200 bg-zinc-50 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Card title (e.g. Gluteus Medius)"
                className="px-3 py-1.5 text-xs bg-white text-zinc-900 border border-zinc-200 rounded-lg focus:outline-none focus:border-black"
              />
              <input
                type="text"
                value={innervation}
                onChange={(e) => setInnervation(e.target.value)}
                placeholder="Innervation & roots (e.g. Superior gluteal, L4–S1)"
                className="px-3 py-1.5 text-xs bg-white text-zinc-900 border border-zinc-200 rounded-lg focus:outline-none focus:border-black"
              />
            </div>
            <input
              type="text"
              value={keyAction}
              onChange={(e) => setKeyAction(e.target.value)}
              placeholder="Primary action / stability role..."
              className="w-full px-3 py-1.5 text-xs bg-white text-zinc-900 border border-zinc-200 rounded-lg focus:outline-none focus:border-black"
            />
            <textarea
              rows={2}
              value={clinicalNote}
              onChange={(e) => setClinicalNote(e.target.value)}
              placeholder="Clinical pearl, special test, or rehab cue..."
              className="w-full px-3 py-1.5 text-xs bg-white text-zinc-900 border border-zinc-200 rounded-lg focus:outline-none focus:border-black resize-none"
            />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-zinc-600">Highlight:</span>
                {(Object.keys(COLOR_STYLES) as StudyCardColor[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    aria-label={`Color ${c}`}
                    className={`w-5 h-5 rounded-full ${COLOR_STYLES[c].dot} ${
                      color === c ? 'ring-2 ring-offset-1 ring-black' : 'opacity-65'
                    }`}
                  />
                ))}
              </div>
              <button
                type="submit"
                className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold"
              >
                Save Study Card
              </button>
            </div>
          </form>
        )}

        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {visibleCards.map((card) => {
            const st = COLOR_STYLES[card.color] || COLOR_STYLES.sky;
            const isEditing = editingId === card.id;
            return (
              <div
                key={card.id}
                className={`rounded-xl border p-3.5 space-y-2 flex flex-col justify-between ${st.card}`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-xs font-extrabold text-zinc-950 leading-snug">
                      {card.title}
                    </h4>
                    <div className="flex items-center gap-1 shrink-0">
                      {onUpdateCard && !isEditing && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(card.id);
                            setEditNote(card.clinicalNote);
                          }}
                          aria-label={`Edit ${card.title}`}
                          className="text-zinc-500 hover:text-zinc-900"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteCard(card.id)}
                        aria-label={`Delete ${card.title}`}
                        className="text-zinc-400 hover:text-red-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="text-[11px] text-zinc-800">
                    <span className="font-bold">Action: </span>
                    {card.keyAction}
                  </div>
                  <div className="text-[11px] text-zinc-800">
                    <span className="font-bold">Nerve: </span>
                    {card.innervation}
                  </div>
                  {isEditing ? (
                    <div className="space-y-1.5 pt-1">
                      <textarea
                        rows={2}
                        value={editNote}
                        onChange={(e) => setEditNote(e.target.value)}
                        className="w-full p-1.5 text-[11px] bg-white text-zinc-900 border border-zinc-300 rounded resize-none focus:outline-none focus:border-black"
                      />
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-2 py-0.5 text-[10px] font-semibold text-zinc-600"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateCard?.(card.id, { clinicalNote: editNote.trim() });
                            setEditingId(null);
                          }}
                          className="px-2 py-0.5 rounded bg-zinc-900 text-white text-[10px] font-semibold flex items-center gap-0.5"
                        >
                          <Check className="w-2.5 h-2.5" />
                          <span>Save</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    card.clinicalNote && (
                      <p className="text-[11px] text-zinc-700 leading-snug border-t border-black/10 pt-1.5">
                        {card.clinicalNote}
                      </p>
                    )
                  )}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-1 pt-1">
                  <div className="flex flex-wrap gap-1">
                    {card.specialTests.slice(0, 2).map((t) => (
                      <span
                        key={t}
                        className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${st.badge}`}
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                  <span className="text-[9px] font-mono text-zinc-500">{card.createdAt}</span>
                </div>
              </div>
            );
          })}
          {visibleCards.length === 0 && (
            <div className="col-span-full text-center py-10 text-xs text-zinc-500">
              No study cards match your search or filter.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
