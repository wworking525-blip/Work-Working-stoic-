import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Flame, Loader2, RotateCcw, X, XCircle, Zap } from 'lucide-react';
import { PhysioQuizCard, loadPhysioQuizCards } from '../utils/physioDataLoader';

interface PhysioQuickQuizProps {
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORIES = [
  'All',
  'Muscle Actions',
  'Special Tests',
  'Nerves & Roots',
  'Injuries & Red Flags',
] as const;

export const PhysioQuickQuiz: React.FC<PhysioQuickQuizProps> = ({ isOpen, onClose }) => {
  const [cards, setCards] = useState<PhysioQuizCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [category, setCategory] = useState<string>('All');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState(0);
  const [streak, setStreak] = useState(0);

  useEffect(() => {
    if (!isOpen || cards.length > 0) return;
    setLoading(true);
    loadPhysioQuizCards()
      .then((data) => setCards(data))
      .finally(() => setLoading(false));
  }, [isOpen, cards.length]);

  const deck = useMemo(
    () => (category === 'All' ? cards : cards.filter((c) => c.category === category)),
    [cards, category]
  );

  if (!isOpen) return null;

  const currentCard = deck[currentIdx % Math.max(1, deck.length)];

  const handleSelect = (idx: number) => {
    if (!currentCard || selectedOpt !== null) return;
    setSelectedOpt(idx);
    setAnswered((a) => a + 1);
    if (idx === currentCard.answerIndex) {
      setScore((s) => s + 1);
      setStreak((st) => st + 1);
    } else {
      setStreak(0);
    }
  };

  const handleNext = () => {
    setSelectedOpt(null);
    setCurrentIdx((i) => i + 1);
  };

  const handleReset = () => {
    setCurrentIdx(0);
    setSelectedOpt(null);
    setScore(0);
    setAnswered(0);
    setStreak(0);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-4 border-b border-zinc-200 bg-zinc-50 flex flex-wrap sm:flex-nowrap items-start sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 border border-emerald-200 flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4 text-emerald-700" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-zinc-900 leading-snug">
                Physio Rapid-Fire Quiz
              </h3>
              <p className="text-[11px] text-zinc-500">
                Offline • Zero API calls
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center gap-1.5 text-[11px] font-mono bg-white px-2.5 py-1.5 rounded-lg border border-zinc-200 whitespace-nowrap">
              <span className="font-bold text-emerald-700">{score}/{answered}</span>
              <span className="text-zinc-300">|</span>
              <Flame className="w-3.5 h-3.5 text-amber-500" />
              <span className="font-bold text-zinc-800">{streak}</span>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-black hover:bg-zinc-200/70 cursor-pointer"
              title="Reset score"
              aria-label="Reset quiz score"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-black hover:bg-zinc-200/70 cursor-pointer"
              aria-label="Close quick quiz"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="px-4 py-2.5 border-b border-zinc-100 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategory(cat);
                setCurrentIdx(0);
                setSelectedOpt(null);
              }}
              className={`px-3 py-1.5 min-h-[34px] rounded-full shrink-0 transition-colors cursor-pointer whitespace-nowrap ${
                category === cat
                  ? 'bg-black text-white'
                  : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {loading || !currentCard ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-zinc-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading offline quiz deck...</span>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-[11px] text-zinc-500">
                <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-900 border border-sky-200 font-bold">
                  {currentCard.category}
                </span>
                <span className="font-mono">
                  Card {(currentIdx % deck.length) + 1} / {deck.length}
                </span>
              </div>

              <h4 className="text-sm sm:text-base font-bold text-zinc-900 leading-snug">
                {currentCard.question}
              </h4>

              <div className="space-y-2">
                {currentCard.options.map((opt, idx) => {
                  const isChosen = selectedOpt === idx;
                  const isCorrect = idx === currentCard.answerIndex;
                  let cls = 'bg-white border-zinc-200 hover:border-black text-zinc-800';
                  if (selectedOpt !== null) {
                    if (isCorrect) {
                      cls = 'bg-emerald-50 border-emerald-500 text-emerald-950 font-semibold';
                    } else if (isChosen) {
                      cls = 'bg-red-50 border-red-400 text-red-950';
                    } else {
                      cls = 'bg-zinc-50 border-zinc-200 text-zinc-400';
                    }
                  }
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelect(idx)}
                      disabled={selectedOpt !== null}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 transition-all cursor-pointer disabled:cursor-default ${cls}`}
                    >
                      <span>{opt}</span>
                      {selectedOpt !== null && isCorrect && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      )}
                      {selectedOpt !== null && isChosen && !isCorrect && (
                        <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedOpt !== null && (
                <div className="p-3.5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2">
                  <div className="text-xs font-bold text-zinc-900">
                    {selectedOpt === currentCard.answerIndex ? 'Correct!' : 'Clinical Pearl'}
                  </div>
                  <p className="text-xs text-zinc-700 leading-relaxed">{currentCard.pearl}</p>
                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={handleNext}
                      className="px-4 py-1.5 rounded-lg bg-black hover:bg-zinc-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      Next Card →
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
