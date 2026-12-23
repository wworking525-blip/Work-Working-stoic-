import React, { useEffect, useState } from 'react';
import { AlertTriangle, Bookmark, Plus, Trash2, X } from 'lucide-react';
import {
  CARD_COLOR_STYLES,
  MAX_FIELD_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_STUDY_CARDS,
  PhysioCardColor,
  PhysioStudyCard,
  addPhysioStudyCard,
  deletePhysioStudyCard,
  loadPhysioStudyCards,
} from '../utils/physioStudyCards';

export interface PhysioCardDraft {
  structureId: string;
  structureName: string;
  region: string;
  origin?: string;
  insertion?: string;
  nerve?: string;
  action?: string;
  specialTest?: string;
  notes?: string;
}

interface PhysioStudyCardsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDraft?: PhysioCardDraft | null;
  syncToCloud?: boolean;
}

export const PhysioStudyCardsModal: React.FC<PhysioStudyCardsModalProps> = ({
  isOpen,
  onClose,
  initialDraft,
  syncToCloud = false,
}) => {
  const [cards, setCards] = useState<PhysioStudyCard[]>(() => loadPhysioStudyCards());
  const [structureName, setStructureName] = useState('');
  const [region, setRegion] = useState('general');
  const [color, setColor] = useState<PhysioCardColor>('sky');
  const [origin, setOrigin] = useState('');
  const [insertion, setInsertion] = useState('');
  const [nerve, setNerve] = useState('');
  const [action, setAction] = useState('');
  const [specialTest, setSpecialTest] = useState('');
  const [notes, setNotes] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStorageError(null);
    setCards(loadPhysioStudyCards());
    if (initialDraft) {
      setStructureName(initialDraft.structureName || '');
      setRegion(initialDraft.region || 'general');
      setOrigin(initialDraft.origin || '');
      setInsertion(initialDraft.insertion || '');
      setNerve(initialDraft.nerve || '');
      setAction(initialDraft.action || '');
      setSpecialTest(initialDraft.specialTest || '');
      setNotes(initialDraft.notes || '');
      setTagsInput(initialDraft.region ? initialDraft.region.replace('_', ' ') : '');
      setShowForm(true);
    } else {
      setShowForm(false);
    }
  }, [isOpen, initialDraft]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!structureName.trim()) return;
    setStorageError(null);
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const result = await addPhysioStudyCard(
      {
        structureId: initialDraft?.structureId || structureName.toLowerCase().replace(/\s+/g, '_'),
        structureName: structureName.trim(),
        region,
        color,
        origin: origin.trim() || undefined,
        insertion: insertion.trim() || undefined,
        nerve: nerve.trim() || undefined,
        action: action.trim() || undefined,
        specialTest: specialTest.trim() || undefined,
        notes: notes.trim(),
        tags,
      },
      syncToCloud
    );
    setCards(result.cards);
    if (!result.saved) {
      setStorageError(result.error || 'Could not save study card to local storage.');
      return;
    }
    setStructureName('');
    setOrigin('');
    setInsertion('');
    setNerve('');
    setAction('');
    setSpecialTest('');
    setNotes('');
    setTagsInput('');
    setShowForm(false);
  };

  const handleDelete = (id: string) => {
    setStorageError(null);
    const result = deletePhysioStudyCard(id);
    setCards(result.cards);
    if (!result.saved) {
      setStorageError(result.error || 'Could not delete study card from local storage.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="p-4 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-amber-100 border border-amber-200 flex items-center justify-center">
              <Bookmark className="w-4 h-4 text-amber-700" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-zinc-900">
                Physio Study Cards (CozyNotes Style)
              </h3>
              <p className="text-[11px] text-zinc-500">
                Lightweight text &amp; tags only • {cards.length}/{MAX_STUDY_CARDS} saved locally
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowForm((prev) => !prev)}
              className="px-2.5 py-1.5 rounded-lg bg-black hover:bg-zinc-800 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showForm ? 'Cancel' : 'New Card'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-black hover:bg-zinc-200/70 cursor-pointer"
              aria-label="Close study cards modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {storageError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-900"
            >
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span className="flex-1">{storageError}</span>
              <button
                type="button"
                onClick={() => setStorageError(null)}
                className="text-red-500 hover:text-red-800 cursor-pointer"
                aria-label="Dismiss storage error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {showForm && (
            <form
              onSubmit={handleSave}
              className="p-3.5 rounded-xl border border-zinc-200 bg-zinc-50/70 space-y-2.5 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  maxLength={MAX_FIELD_LENGTH}
                  value={structureName}
                  onChange={(e) => setStructureName(e.target.value)}
                  placeholder="Structure name (e.g. Supraspinatus)"
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white focus:outline-none focus:border-black"
                />
                <select
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white focus:outline-none focus:border-black"
                >
                  <option value="cervical_spine">Cervical / Spine</option>
                  <option value="shoulder">Shoulder</option>
                  <option value="elbow_wrist">Elbow / Wrist</option>
                  <option value="hip_pelvis">Hip / Pelvis</option>
                  <option value="knee">Knee</option>
                  <option value="ankle_foot">Ankle / Foot</option>
                  <option value="general">General MSK</option>
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="Origin"
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white focus:outline-none focus:border-black"
                />
                <input
                  type="text"
                  value={insertion}
                  onChange={(e) => setInsertion(e.target.value)}
                  placeholder="Insertion"
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white focus:outline-none focus:border-black"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={nerve}
                  onChange={(e) => setNerve(e.target.value)}
                  placeholder="Nerve / Spinal Root (e.g. C5–C6)"
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white focus:outline-none focus:border-black"
                />
                <input
                  type="text"
                  value={specialTest}
                  onChange={(e) => setSpecialTest(e.target.value)}
                  placeholder="Orthopedic Special Test"
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white focus:outline-none focus:border-black"
                />
              </div>
              <input
                type="text"
                value={action}
                onChange={(e) => setAction(e.target.value)}
                placeholder="Primary Action / Biomechanics"
                className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white focus:outline-none focus:border-black"
              />
              <textarea
                rows={2}
                maxLength={MAX_NOTES_LENGTH}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Clinical cues, palpation tip, or rehab progression..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-zinc-300 bg-white focus:outline-none focus:border-black resize-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold text-zinc-500 uppercase mr-1">Color:</span>
                  {(Object.keys(CARD_COLOR_STYLES) as PhysioCardColor[]).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`w-5 h-5 rounded-full ${CARD_COLOR_STYLES[c].dot} ${
                        color === c ? 'ring-2 ring-offset-1 ring-black' : 'opacity-65 hover:opacity-100'
                      } cursor-pointer`}
                      title={CARD_COLOR_STYLES[c].label}
                    />
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={tagsInput}
                    onChange={(e) => setTagsInput(e.target.value)}
                    placeholder="Tags (comma-separated)"
                    className="px-2 py-1 text-[11px] rounded border border-zinc-300 bg-white w-36"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-black hover:bg-zinc-800 text-white font-semibold cursor-pointer"
                  >
                    Save Card
                  </button>
                </div>
              </div>
            </form>
          )}

          {cards.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-zinc-300 rounded-xl bg-zinc-50 space-y-1.5">
              <p className="text-xs font-semibold text-zinc-700">No Physio Study Cards yet</p>
              <p className="text-[11px] text-zinc-500">
                Select any 3D muscle, bone, joint, or nerve and click &ldquo;Save Card&rdquo; to build color-coded MSK flashcards.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {cards.map((card) => {
                const st = CARD_COLOR_STYLES[card.color] || CARD_COLOR_STYLES.sky;
                return (
                  <div
                    key={card.id}
                    className={`rounded-xl border p-3.5 space-y-1.5 text-xs ${st.bg} ${st.border}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${st.badge}`}>
                          {card.region.replace('_', ' ')}
                        </span>
                        <h4 className="font-extrabold text-zinc-900 text-sm mt-1">
                          {card.structureName}
                        </h4>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDelete(card.id)}
                        className="p-1 rounded text-zinc-400 hover:text-red-600 cursor-pointer"
                        title="Delete card"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {card.origin && (
                      <p className="text-[11px] text-zinc-800"><strong>O:</strong> {card.origin}</p>
                    )}
                    {card.insertion && (
                      <p className="text-[11px] text-zinc-800"><strong>I:</strong> {card.insertion}</p>
                    )}
                    {card.nerve && (
                      <p className="text-[11px] text-zinc-800"><strong>N:</strong> {card.nerve}</p>
                    )}
                    {card.action && (
                      <p className="text-[11px] text-zinc-800"><strong>A:</strong> {card.action}</p>
                    )}
                    {card.specialTest && (
                      <p className="text-[11px] text-zinc-800"><strong>Test:</strong> {card.specialTest}</p>
                    )}
                    {card.notes && (
                      <p className="text-[11px] text-zinc-700 italic pt-1 border-t border-black/5">
                        {card.notes}
                      </p>
                    )}
                    {card.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {card.tags.map((t) => (
                          <span
                            key={t}
                            className="px-1.5 py-0.5 rounded bg-white/70 border border-black/10 text-[9px] font-mono text-zinc-700"
                          >
                            #{t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
