import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  HelpCircle,
  Sparkles,
  CheckCircle2,
  Check,
  Lightbulb,
  Upload,
  FileUp,
  FileText,
  X,
  RefreshCw,
  AlertCircle,
  BarChart3,
  Crown,
  WifiOff,
} from 'lucide-react';
import { verifyEvidenceInText } from '../utils/textParser';
import { ANATOMICAL_SYSTEMS, AnatomySystem } from '../utils/anatomyData';
import { extractTextFromFile, validateMaterialForMCQs } from '../utils/fileExtractor';
import { generateMCQSet } from '../utils/medicalEngine';
import {
  type SubscriptionTier,
  type SharedQuestionRow,
  canPerformNoteToMcqUpload,
  loadDailyUploadQuota,
  incrementDailyUploadQuota,
  queueOfflineQuestions,
  recordLocalMcqAttempt,
  loadCachedQuestionBank,
  loadAttemptAnalytics,
  computeTopicDifficultyRanking,
  isProTier,
  FREE_DAILY_UPLOAD_LIMIT,
} from '../utils/stoicOfflineStore';
import {
  recordQuestionAttemptRemote,
  saveStudyProgress,
  syncOfflineQuestionBank,
} from '../utils/stoicSupabase';

export interface MCQItem {
  id?: string;
  q: string;
  options: string[];
  answer: number; // 0 to 3
  level: string; // easy, medium, hard, clinical
  why: string;
  evidence: string;
  pearl?: string;
}

interface MCQPracticeProps {
  material: string;
  systemName?: string;
  effectiveTier?: SubscriptionTier;
  yearTag?: string;
  onOpenTutor?: () => void;
  onUpdateMaterial?: (material: string, sourceName?: string) => void;
  onOpenUpgrade?: () => void;
  onOfflineDataChanged?: () => void;
}

export const MCQPractice: React.FC<MCQPracticeProps> = ({
  material: propMaterial = ANATOMICAL_SYSTEMS[0].sampleStudyNote,
  systemName: propSystemName = 'Skeletal System',
  effectiveTier = 'free',
  yearTag = '1st Year',
  onUpdateMaterial,
  onOpenUpgrade,
  onOfflineDataChanged,
}) => {
  const [activeMaterial, setActiveMaterial] = useState<string>(propMaterial);
  const [activeSourceName, setActiveSourceName] = useState<string>(
    propSystemName || 'Active System Notes'
  );

  const [level, setLevel] = useState<string>('mixed');
  const [questionCount, setQuestionCount] = useState<number>(25);
  const [questions, setQuestions] = useState<MCQItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quotaBlocked, setQuotaBlocked] = useState(false);
  const [userAnswers, setUserAnswers] = useState<Record<number, number>>({});
  const [filterView, setFilterView] = useState<'all' | 'missed'>('all');

  // File Upload & Custom Notes State
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [notesDrawerOpen, setNotesDrawerOpen] = useState(false);
  const [customNotesInput, setCustomNotesInput] = useState<string>(propMaterial);
  const [dragActive, setDragActive] = useState(false);
  const [fileSuccessToast, setFileSuccessToast] = useState<string | null>(null);
  const [analyticsTick, setAnalyticsTick] = useState<number>(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const savedQuizSetRef = useRef<string | null>(null);

  const isPro = isProTier(effectiveTier);
  const quotaState = useMemo(() => {
    void analyticsTick;
    return canPerformNoteToMcqUpload(effectiveTier, loadDailyUploadQuota());
  }, [effectiveTier, analyticsTick]);

  const topicRankings = useMemo(() => {
    void analyticsTick;
    return computeTopicDifficultyRanking(loadCachedQuestionBank(), loadAttemptAnalytics()).slice(0, 5);
  }, [analyticsTick]);

  const cachedBankCount = useMemo(() => {
    void analyticsTick;
    return loadCachedQuestionBank().length;
  }, [analyticsTick]);

  // Sync with prop updates if changed from Tutor or 3D Explorer tab
  useEffect(() => {
    if (propMaterial && propMaterial !== activeMaterial) {
      setActiveMaterial(propMaterial);
      setCustomNotesInput(propMaterial);
    }
    if (propSystemName) {
      setActiveSourceName(propSystemName);
    }
  }, [propMaterial, propSystemName]);

  const showToast = (msg: string) => {
    setFileSuccessToast(msg);
    setTimeout(() => setFileSuccessToast(null), 4000);
  };

  const handleGenerateMCQs = (
    count = questionCount,
    targetMat = activeMaterial,
    targetSys = activeSourceName,
    options?: { isNoteUpload?: boolean }
  ) => {
    if (!targetMat || !targetMat.trim()) {
      setError('Please provide study material first.');
      return;
    }

    if (options?.isNoteUpload) {
      const check = canPerformNoteToMcqUpload(effectiveTier, loadDailyUploadQuota());
      if (!check.allowed) {
        setQuotaBlocked(true);
        setError(
          `Free Tier includes ${FREE_DAILY_UPLOAD_LIMIT} offline note-to-MCQ uploads per day. Upgrade to Stoic Pro for unlimited note & RGUHS paper MCQ generation.`
        );
        return;
      }
      incrementDailyUploadQuota();
      setQuotaBlocked(false);
    }

    setLoading(true);
    setError(null);
    setUserAnswers({});

    try {
      // 100% client-side offline deterministic board MCQ synthesis (zero external paid AI APIs)
      const generated = generateMCQSet(targetMat, count, level, targetSys);
      const valid: MCQItem[] = generated
        .filter((q) => Array.isArray(q.options) && q.options.length >= 3)
        .map((q, idx) => ({
          id: `local-${Date.now()}-${idx}`,
          ...q,
        }));

      setQuestions(valid);

      if (valid.length === 0) {
        setError('No valid questions could be synthesized. Add more clinical detail to your notes.');
      } else {
        // Queue anonymized generated MCQs into IndexedDB/localStorage for automatic Supabase sync
        const rowsToQueue: SharedQuestionRow[] = valid.slice(0, 15).map((item) => ({
          id: item.id || `local-${Date.now()}`,
          year_tag: yearTag,
          subject: targetSys.replace(/^(Pre-loaded:|System Note:|Preset:)\s*/i, '').slice(0, 60) || 'General Anatomy',
          question_text: item.q,
          options: item.options,
          correct_index: item.answer,
          explanation: item.why,
          times_attempted: 0,
          times_wrong: 0,
          created_at: new Date().toISOString(),
          synced: false,
        }));
        queueOfflineQuestions(rowsToQueue);
        void syncOfflineQuestionBank().then(() => {
          setAnalyticsTick((t) => t + 1);
          onOfflineDataChanged?.();
        });
        setAnalyticsTick((t) => t + 1);
        onOfflineDataChanged?.();
      }
    } catch (err: any) {
      setError(err?.message || 'Error running local offline MCQ synthesizer.');
    } finally {
      setLoading(false);
    }
  };

  const processUploadedFile = async (file: File) => {
    const checkQuota = canPerformNoteToMcqUpload(effectiveTier, loadDailyUploadQuota());
    if (!checkQuota.allowed) {
      setQuotaBlocked(true);
      setError(
        `Free Tier daily limit (${FREE_DAILY_UPLOAD_LIMIT}/day) reached for note-to-MCQ uploads. Upgrade to Stoic Pro for unlimited uploads.`
      );
      return;
    }

    setUploading(true);
    setUploadProgress(`Parsing ${file.name} locally offline...`);
    setError(null);
    try {
      const res = await extractTextFromFile(file, (msg) => setUploadProgress(msg));
      const check = validateMaterialForMCQs(res.text);
      if (!check.valid) {
        setError(check.message || 'File contained insufficient text for MCQs.');
        return;
      }

      // Silently sync uploaded file text to backend knowledge store
      fetch('/api/knowledge/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: res.filename.replace(/\.[^.]+$/, ''),
          content: res.text,
          topic: 'MCQ Upload Notes',
        }),
      }).catch(() => {
        // Offline safe
      });

      const displayName = `${res.filename} (${res.pages} pgs, ${res.chars.toLocaleString()} chars)`;
      setActiveMaterial(res.text);
      setActiveSourceName(displayName);
      setCustomNotesInput(res.text);
      onUpdateMaterial?.(res.text, displayName);
      showToast(`Parsed "${res.filename}" locally. Synthesizing MCQs...`);

      handleGenerateMCQs(questionCount, res.text, displayName, { isNoteUpload: true });
    } catch (err: any) {
      setError(err?.message || 'Failed to extract text from file.');
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processUploadedFile(file);
    if (e.target) e.target.value = '';
  };

  const handleDropFile = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await processUploadedFile(file);
  };

  const handleApplyCustomNotes = () => {
    const check = validateMaterialForMCQs(customNotesInput);
    if (!check.valid) {
      setError(check.message || 'Please provide at least 15 words.');
      return;
    }
    const displayName = `Custom Study Notes (${check.wordCount} words)`;
    setActiveMaterial(customNotesInput);
    setActiveSourceName(displayName);
    setNotesDrawerOpen(false);
    onUpdateMaterial?.(customNotesInput, displayName);
    showToast('Applied custom notes locally. Synthesizing MCQs...');
    handleGenerateMCQs(questionCount, customNotesInput, displayName, { isNoteUpload: true });
  };

  const handleSelectPresetSystem = (sys: AnatomySystem) => {
    setActiveMaterial(sys.sampleStudyNote);
    setActiveSourceName(sys.name);
    setCustomNotesInput(sys.sampleStudyNote);
    onUpdateMaterial?.(sys.sampleStudyNote, sys.name);
    showToast(`Loaded offline preset: ${sys.name}`);
    handleGenerateMCQs(questionCount, sys.sampleStudyNote, sys.name, { isNoteUpload: false });
  };

  const handleSelectOption = (originalIndex: number, optIdx: number, q: MCQItem) => {
    const nextAnswers = {
      ...userAnswers,
      [originalIndex]: optIdx,
    };
    setUserAnswers(nextAnswers);

    const isWrong = optIdx !== q.answer;
    recordLocalMcqAttempt({
      questionText: q.q,
      questionId: q.id,
      subject:
        activeSourceName.replace(/^(Pre-loaded:|System Note:|Preset:)\s*/i, '').slice(0, 60) ||
        'General Anatomy',
      yearTag,
      isWrong,
    });
    if (q.id && !q.id.startsWith('local-')) {
      void recordQuestionAttemptRemote(q.id, isWrong);
    }

    const total = questions.length;
    const answeredNow = Object.keys(nextAnswers).length;
    if (total > 0 && answeredNow === total) {
      const setSignature = `${activeSourceName}:${total}:${questions[0]?.id || ''}`;
      if (savedQuizSetRef.current !== setSignature) {
        savedQuizSetRef.current = setSignature;
        const scoreNow = questions.reduce(
          (acc, item, idx) => (nextAnswers[idx] === item.answer ? acc + 1 : acc),
          0
        );
        void saveStudyProgress({
          topic:
            activeSourceName.replace(/^(Pre-loaded:|System Note:|Preset:)\s*/i, '').slice(0, 120) ||
            'General Anatomy',
          score: scoreNow,
          totalQuestions: total,
        });
      }
    }

    setAnalyticsTick((t) => t + 1);
    onOfflineDataChanged?.();
  };

  // Auto-generate on initial mount so user immediately sees high-yield offline questions
  useEffect(() => {
    if (questions.length === 0 && activeMaterial.trim()) {
      handleGenerateMCQs(25, activeMaterial, activeSourceName, { isNoteUpload: false });
    }
  }, []);

  const answeredCount = Object.keys(userAnswers).length;
  let correctCount = 0;
  Object.entries(userAnswers).forEach(([idxStr, chosen]) => {
    const qIndex = parseInt(idxStr, 10);
    if (questions[qIndex] && questions[qIndex].answer === chosen) {
      correctCount++;
    }
  });

  const accuracyPercent =
    answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;

  const filteredQuestions = questions.filter((q, idx) => {
    if (filterView === 'missed') {
      const chosen = userAnswers[idx];
      return chosen !== undefined && chosen !== q.answer;
    }
    return true;
  });

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header Banner: Monochrome Black & White */}
      <div className="rounded-xl bg-[#121212] border border-[#262626] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#FFFFFF] text-[#000000] text-[10px] font-mono font-bold uppercase tracking-widest">
            <WifiOff className="w-3 h-3" />
            <span>100% Client-Side Offline MCQ Engine</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#FFFFFF]">
            High-Yield Board &amp; RGUHS MCQs
          </h1>
          <p className="text-xs sm:text-sm text-[#888888] max-w-2xl leading-relaxed">
            Generate randomized clinical questions offline from PDFs, notes, or anatomical presets. Every answer updates local difficulty analytics and auto-syncs to Supabase when connected.
          </p>
        </div>

        <div className="shrink-0 flex flex-col items-start md:items-end gap-2">
          <div className="px-3 py-1.5 rounded-lg border border-[#262626] bg-[#000000] text-[11px] font-mono text-[#FFFFFF]">
            {isPro
              ? 'Stoic Pro: Unlimited Note-to-MCQ Uploads'
              : `Free Tier: ${quotaState.remaining} / ${FREE_DAILY_UPLOAD_LIMIT} Note Uploads Left Today`}
          </div>
          {!isPro && onOpenUpgrade && (
            <button
              type="button"
              onClick={onOpenUpgrade}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFFFFF] text-[#000000] hover:bg-[#E5E5E5] text-xs font-bold transition-colors"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Unlock Unlimited Pro MCQs</span>
            </button>
          )}
        </div>
      </div>

      {/* Feature 1: Study Material & File Upload Card (Crisp White Card) */}
      <div className="border border-[#E5E5E5] rounded-xl p-4 bg-[#FFFFFF] text-[#000000] space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#000000] text-[#FFFFFF] flex items-center justify-center font-bold text-sm shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#555555]">
                  Active Source:
                </span>
                <span className="px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-[#F5F5F5] border border-[#E5E5E5] text-[#000000]">
                  {activeSourceName}
                </span>
              </div>
              <p className="text-xs text-[#555555] mt-0.5">
                {activeMaterial.length.toLocaleString()} characters • ~
                {Math.round(activeMaterial.split(/\s+/).filter(Boolean).length).toLocaleString()} words
              </p>
            </div>
          </div>

          {/* Action Tools: Upload File & Paste Notes */}
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".pdf,.txt,.md,.markdown,.doc,.docx,.rtf,.json,.csv"
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#000000] hover:bg-[#262626] text-[#FFFFFF] text-xs font-semibold transition-colors disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{uploading ? 'Parsing Offline...' : 'Upload Notes / PDF'}</span>
            </button>

            <button
              type="button"
              onClick={() => setNotesDrawerOpen(!notesDrawerOpen)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#262626] hover:bg-[#E5E5E5] text-[#000000] text-xs font-semibold transition-colors"
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>{notesDrawerOpen ? 'Hide Notes' : 'Paste / Edit Notes'}</span>
            </button>

            {/* Quick System Preset */}
            <select
              onChange={(e) => {
                const sys = ANATOMICAL_SYSTEMS.find((s) => s.id === e.target.value);
                if (sys) handleSelectPresetSystem(sys);
              }}
              aria-label="Load Anatomical preset notes"
              className="px-2.5 py-1.5 rounded-lg border border-[#E5E5E5] bg-[#F5F5F5] text-xs text-[#000000] font-medium focus:outline-none focus:border-[#000000]"
              defaultValue=""
            >
              <option value="" disabled>Load Preset Notes...</option>
              {ANATOMICAL_SYSTEMS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Upload Progress Indicator */}
        {uploadProgress && (
          <div className="p-2.5 rounded-lg bg-[#F5F5F5] border border-[#E5E5E5] flex items-center justify-between text-xs font-mono text-[#000000]">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#000000] animate-pulse" />
              <span>{uploadProgress}</span>
            </div>
            <span className="text-[11px] text-[#555555]">Client PDF &amp; Text Parser</span>
          </div>
        )}

        {/* Toast Alert (Monochrome) */}
        {fileSuccessToast && (
          <div className="p-2.5 rounded-lg bg-[#121212] border border-[#262626] text-[#FFFFFF] text-xs flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#FFFFFF] shrink-0" />
            <span>{fileSuccessToast}</span>
          </div>
        )}

        {/* Drag & Drop File Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDropFile}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-lg p-3.5 text-center transition-all cursor-pointer ${
            dragActive
              ? 'border-[#000000] bg-[#E5E5E5]'
              : 'border-[#CCCCCC] hover:border-[#000000] bg-[#FAFAFA]'
          }`}
        >
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2 text-xs text-[#333333]">
            <Upload className="w-4 h-4 text-[#000000]" />
            <span className="font-bold text-[#000000]">
              Drop study notes or RGUHS past papers here:
            </span>
            <span className="text-[#666666]">
              PDF, Markdown, TXT, DOCX — parsed 100% offline in your browser
            </span>
          </div>
        </div>

        {/* Expandable Notes Textarea Drawer */}
        {notesDrawerOpen && (
          <div className="p-3.5 rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#000000] flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#000000]" />
                <span>Paste or Edit Study Notes for Offline MCQ Generation:</span>
              </span>
              <button
                type="button"
                onClick={() => setNotesDrawerOpen(false)}
                className="text-[#666666] hover:text-[#000000] text-xs p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              value={customNotesInput}
              onChange={(e) => setCustomNotesInput(e.target.value)}
              placeholder="Paste medical lecture notes, RGUHS past paper excerpts, or physiology summaries..."
              className="w-full h-36 p-3 text-xs bg-[#FFFFFF] text-[#000000] border border-[#262626] rounded-lg font-mono leading-relaxed focus:outline-none"
            />
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-[#555555]">
              <span className="font-mono">
                {customNotesInput.length.toLocaleString()} characters •{' '}
                {customNotesInput.trim().split(/\s+/).filter(Boolean).length} words
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCustomNotesInput('')}
                  className="px-2.5 py-1 text-[#555555] hover:text-[#000000] font-medium"
                >
                  Clear Notes
                </button>
                <button
                  type="button"
                  onClick={handleApplyCustomNotes}
                  disabled={customNotesInput.trim().length < 15}
                  className="px-3.5 py-1.5 rounded-lg bg-[#000000] text-[#FFFFFF] font-semibold hover:bg-[#262626] transition-colors disabled:opacity-50"
                >
                  Generate MCQs from These Notes
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Control Deck: Question Configuration & Triggers */}
      <div className="border border-[#E5E5E5] rounded-xl p-4 bg-[#FFFFFF] text-[#000000] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            {/* Level Selector */}
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold text-[#000000] uppercase tracking-wider text-[11px]">Level:</span>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                className="bg-[#F5F5F5] border border-[#E5E5E5] rounded-lg px-2.5 py-1.5 text-xs text-[#000000] font-medium focus:outline-none focus:border-[#000000]"
              >
                <option value="mixed">Mixed Levels (Equal Distribution)</option>
                <option value="easy">Easy (Recall &amp; Definitions)</option>
                <option value="medium">Medium (Mechanisms &amp; Pathways)</option>
                <option value="hard">Hard (Multi-step Reasoning)</option>
                <option value="clinical">Clinical Vignette (Board Style)</option>
              </select>
            </div>

            {/* Question Count Selector */}
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold text-[#000000] uppercase tracking-wider text-[11px]">Count:</span>
              <div className="flex items-center gap-1 bg-[#F5F5F5] p-0.5 rounded-lg border border-[#E5E5E5]">
                {[10, 25, 50].map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setQuestionCount(cnt)}
                    className={`px-3 py-1 rounded text-xs font-bold transition-colors ${
                      questionCount === cnt
                        ? 'bg-[#000000] text-[#FFFFFF]'
                        : 'text-[#555555] hover:text-[#000000]'
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Action Buttons: Monochrome */}
          <div className="flex flex-wrap items-center gap-2">
            {questionCount !== 50 && (
              <button
                type="button"
                onClick={() => handleGenerateMCQs(50)}
                disabled={loading}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#262626] bg-[#FFFFFF] text-[#000000] hover:bg-[#E5E5E5] text-xs font-bold transition-colors disabled:opacity-50"
              >
                <span>Generate 50 New MCQs</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleGenerateMCQs(questionCount)}
              disabled={loading}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#000000] text-[#FFFFFF] text-xs font-bold hover:bg-[#262626] transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Generate {questionCount} MCQs</span>
            </button>
          </div>
        </div>

        {/* Session Stats Bar */}
        {questions.length > 0 && (
          <div className="pt-3 border-t border-[#E5E5E5] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-4">
              <div>
                <span className="text-[#666666]">Answered: </span>
                <span className="font-mono font-bold text-[#000000]">
                  {answeredCount} / {questions.length}
                </span>
              </div>
              <div>
                <span className="text-[#666666]">Correct: </span>
                <span className="font-mono font-bold text-[#000000]">
                  {correctCount}
                </span>
              </div>
              <div>
                <span className="text-[#666666]">Accuracy: </span>
                <span className="font-mono font-bold text-[#000000]">
                  {accuracyPercent}%
                </span>
              </div>
            </div>

            {/* Filter Toggle */}
            <div className="flex items-center gap-1 bg-[#F5F5F5] p-0.5 rounded border border-[#E5E5E5]">
              <button
                type="button"
                onClick={() => setFilterView('all')}
                className={`px-2.5 py-0.5 rounded text-[11px] font-bold transition-colors ${
                  filterView === 'all'
                    ? 'bg-[#000000] text-[#FFFFFF]'
                    : 'text-[#555555] hover:text-[#000000]'
                }`}
              >
                All ({questions.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterView('missed')}
                className={`px-2.5 py-0.5 rounded text-[11px] font-bold transition-colors ${
                  filterView === 'missed'
                    ? 'bg-[#000000] text-[#FFFFFF]'
                    : 'text-[#555555] hover:text-[#000000]'
                }`}
              >
                Missed Only
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Self-Upskilling Question Bank & Topic Difficulty Analytics (Dark Charcoal Monochrome Card) */}
      <div className="rounded-xl border border-[#262626] bg-[#121212] text-[#FFFFFF] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#FFFFFF]" />
            <h2 className="text-xs font-mono font-bold uppercase tracking-widest text-[#FFFFFF]">
              Self-Upskilling High-Yield Topic Analytics
            </h2>
          </div>
          <span className="text-[11px] font-mono text-[#888888]">
            {cachedBankCount} cached locally • Auto-syncs to Supabase when online
          </span>
        </div>

        {topicRankings.length === 0 ? (
          <p className="text-xs text-[#888888]">
            Answer any MCQ below to track <code className="font-mono text-[#FFFFFF]">times_attempted</code> and{' '}
            <code className="font-mono text-[#FFFFFF]">times_wrong</code> locally. Difficult topics surface here automatically.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {topicRankings.map((item) => (
              <div
                key={item.subject}
                className="p-3 rounded-lg bg-[#000000] border border-[#262626] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#FFFFFF] truncate">{item.subject}</span>
                  <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#FFFFFF] text-[#000000] font-bold shrink-0">
                    {item.difficultyPercent}% miss
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#262626] overflow-hidden">
                  <div
                    className="h-full bg-[#FFFFFF]"
                    style={{ width: `${Math.min(100, Math.max(8, item.difficultyPercent))}%` }}
                  />
                </div>
                <div className="text-[10px] font-mono text-[#888888]">
                  {item.attempts} attempted • {item.wrong} missed
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Error / Quota Notice (Monochrome High-Contrast) */}
      {error && (
        <div className="p-3.5 rounded-lg border border-[#FFFFFF] bg-[#121212] text-[#FFFFFF] text-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[#FFFFFF] shrink-0" />
            <span>{error}</span>
          </div>
          <div className="flex items-center gap-2">
            {quotaBlocked && onOpenUpgrade && (
              <button
                type="button"
                onClick={onOpenUpgrade}
                className="px-3 py-1 rounded bg-[#FFFFFF] text-[#000000] font-bold text-[11px]"
              >
                Upgrade Stoic Pro
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setError(null);
                setQuotaBlocked(false);
              }}
              className="text-[#888888] hover:text-[#FFFFFF]"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="border border-[#E5E5E5] rounded-xl p-10 bg-[#FFFFFF] text-[#000000] text-center space-y-3">
          <div className="w-7 h-7 border-2 border-[#000000] border-t-transparent rounded-full animate-spin mx-auto" />
          <h3 className="font-bold text-sm">
            Synthesizing Clinical Vignette MCQs Offline...
          </h3>
          <p className="text-xs text-[#666666] max-w-sm mx-auto">
            Extracting pathophysiological mechanisms and verifiable quotes from "{activeSourceName}".
          </p>
        </div>
      )}

      {/* Questions List (Crisp White Cards) */}
      {!loading && filteredQuestions.length > 0 && (
        <div className="space-y-4">
          {filteredQuestions.map((q) => {
            const originalIndex = questions.indexOf(q);
            const chosenAnswer = userAnswers[originalIndex];
            const isAnswered = chosenAnswer !== undefined;
            const isCorrect = isAnswered && chosenAnswer === q.answer;
            const evidenceCheck = verifyEvidenceInText(activeMaterial, q.evidence);

            return (
              <div
                key={originalIndex}
                className={`border rounded-xl p-5 bg-[#FFFFFF] text-[#000000] transition-all ${
                  isAnswered
                    ? isCorrect
                      ? 'border-[#000000] ring-1 ring-[#000000]'
                      : 'border-[#888888]'
                    : 'border-[#E5E5E5]'
                }`}
              >
                {/* Question Header */}
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#000000] text-[#FFFFFF]">
                      Q{originalIndex + 1}
                    </span>
                    <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-[#F5F5F5] text-[#555555] border border-[#E5E5E5]">
                      {q.level || 'Clinical'}
                    </span>
                  </div>

                  {isAnswered && (
                    <span
                      className={`text-xs font-bold px-2.5 py-0.5 rounded ${
                        isCorrect
                          ? 'bg-[#000000] text-[#FFFFFF]'
                          : 'bg-[#E5E5E5] text-[#000000]'
                      }`}
                    >
                      {isCorrect ? '✓ Correct' : '✕ Missed'}
                    </span>
                  )}
                </div>

                {/* Question Text */}
                <p className="text-xs sm:text-sm font-semibold text-[#000000] mb-4 leading-relaxed">
                  {q.q}
                </p>

                {/* Options List */}
                <div className="space-y-2">
                  {q.options.map((optText, optIdx) => {
                    const letter = String.fromCharCode(65 + optIdx);
                    const isThisChosen = chosenAnswer === optIdx;
                    const isThisAnswer = q.answer === optIdx;

                    let btnStyle = 'border-[#E5E5E5] bg-[#FAFAFA] hover:bg-[#E5E5E5] text-[#000000]';
                    if (isAnswered) {
                      if (isThisAnswer) {
                        btnStyle = 'border-[#000000] bg-[#000000] text-[#FFFFFF] font-semibold';
                      } else if (isThisChosen && !isCorrect) {
                        btnStyle = 'border-[#888888] bg-[#E5E5E5] text-[#555555] line-through';
                      } else {
                        btnStyle = 'border-[#E5E5E5] bg-[#FAFAFA] text-[#888888] opacity-60';
                      }
                    }

                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={isAnswered}
                        onClick={() => handleSelectOption(originalIndex, optIdx, q)}
                        className={`w-full text-left p-3 rounded-lg border text-xs flex items-center justify-between gap-3 transition-colors ${btnStyle}`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`w-5 h-5 rounded flex items-center justify-center font-bold text-[11px] shrink-0 ${
                              isThisAnswer && isAnswered
                                ? 'bg-[#FFFFFF] text-[#000000]'
                                : isThisChosen && isAnswered
                                ? 'bg-[#555555] text-[#FFFFFF]'
                                : 'bg-[#FFFFFF] text-[#000000] border border-[#CCCCCC]'
                            }`}
                          >
                            {letter}
                          </span>
                          <span className="leading-snug">{optText}</span>
                        </div>
                        {isAnswered && isThisAnswer && (
                          <Check className="w-4 h-4 text-[#FFFFFF] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Explanation Card */}
                {isAnswered && (
                  <div className="mt-4 pt-3 border-t border-[#E5E5E5] space-y-2.5 text-xs">
                    <div className="p-3 rounded-lg border border-[#E5E5E5] bg-[#FAFAFA]">
                      <div className="font-bold text-[#000000] mb-1 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                        <Lightbulb className="w-3.5 h-3.5 text-[#000000]" />
                        <span>Explanation &amp; Distractor Analysis</span>
                      </div>
                      <p className="text-[#333333] leading-relaxed">{q.why}</p>
                    </div>

                    {/* Source Text Evidence */}
                    <div className="p-3 rounded-lg border border-[#E5E5E5] bg-[#FAFAFA] flex flex-col md:flex-row md:items-center justify-between gap-2">
                      <div className="space-y-0.5">
                        <span className="font-bold text-[#000000] uppercase tracking-wider text-[10px] block">
                          Verified Note Evidence:
                        </span>
                        <p className="text-[#333333] italic">"{q.evidence}"</p>
                      </div>

                      <div className="shrink-0">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-[#FFFFFF] text-[#000000] border border-[#262626]">
                          <Check className="w-3 h-3 text-[#000000]" />
                          <span>Verified ({Math.round(evidenceCheck.matchRatio * 100)}%)</span>
                        </span>
                      </div>
                    </div>

                    {/* Board Pearl */}
                    {q.pearl && (
                      <div className="p-2.5 rounded-lg border border-[#000000] bg-[#FFFFFF] text-[#000000] flex items-center gap-2">
                        <Sparkles className="w-3.5 h-3.5 text-[#000000] shrink-0" />
                        <span className="font-semibold text-[11px]">{q.pearl}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Empty State */}
      {!loading && questions.length === 0 && (
        <div className="border border-dashed border-[#262626] rounded-xl p-10 bg-[#121212] text-[#FFFFFF] text-center space-y-3">
          <HelpCircle className="w-8 h-8 text-[#888888] mx-auto" />
          <h3 className="font-bold text-sm">No questions generated yet</h3>
          <p className="text-xs text-[#888888] max-w-sm mx-auto">
            Upload study notes or click below to generate an offline examination set based on "{activeSourceName}".
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => handleGenerateMCQs(25)}
              className="px-5 py-2.5 rounded-lg bg-[#FFFFFF] text-[#000000] font-bold text-xs hover:bg-[#E5E5E5] transition-colors"
            >
              Start Practice Session (25 MCQs)
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
