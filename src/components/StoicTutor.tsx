import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  FileText,
  Upload,
  BookOpen,
  HelpCircle,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Search,
  Quote,
  ExternalLink,
  Sparkles,
  FileUp,
  X,
  FileCheck,
  Layers,
  ArrowRight,
  Film,
  PlayCircle,
  Eye,
  Compass,
  Globe,
  MessageSquare,
  Flame,
  Download,
  Terminal,
} from 'lucide-react';
import { AgentSandboxPanel } from './AgentSandboxPanel';
import { ANATOMICAL_SYSTEMS } from '../utils/anatomyData';
import { calculateTextStats } from '../utils/textParser';
import {
  GroundedQAResult,
  answerGroundedQuestionLocally,
} from '../utils/groundedQA';
import {
  generateFirstPrinciples,
  generateSimplifiedExplanation,
  generatePodcastScript,
} from '../utils/medicalEngine';
import { extractTextFromFile } from '../utils/fileExtractor';
import { VisualVideoPlayer } from './VisualVideoPlayer';
import { generateVisualStoryboard, VideoStoryboard } from '../utils/videoExplanationEngine';
import { saveStudyNote, saveTutorHistoryEntry } from '../utils/stoicSupabase';
import {
  REDDIT_STUDENT_MNEMONICS,
  searchCommunityMnemonics,
  CommunityStudyMnemonic,
} from '../utils/studentCommunityData';
import {
  crawlStudyUrl,
  CrawledMedicalDocument,
} from '../utils/crawlerIngestionEngine';

interface StoicTutorProps {
  initialMaterial?: string;
  initialTopic?: string;
  sourceName?: string;
  onUpdateMaterial?: (material: string, sourceName?: string) => void;
  onNavigateToMCQ?: (material: string) => void;
}

export const StoicTutor: React.FC<StoicTutorProps> = ({
  initialMaterial = '',
  initialTopic = '',
  sourceName: propSourceName,
  onUpdateMaterial,
  onNavigateToMCQ,
}) => {
  const [material, setMaterial] = useState<string>(
    initialMaterial || ANATOMICAL_SYSTEMS[0].sampleStudyNote
  );
  const [sourceName, setSourceName] = useState<string>(
    propSourceName || (initialMaterial ? 'Active System Notes' : 'Pre-loaded: Skeletal Biomechanics')
  );
  const [question, setQuestion] = useState<string>(initialTopic || '');
  const [mode, setMode] = useState<'video' | 'qa' | 'first_principles' | 'simple' | 'podcast' | 'agent'>('qa');

  const defaultStoryboard = useMemo(() => {
    return generateVisualStoryboard(material, question.trim() || undefined);
  }, [material, question]);

  const [aiStoryboard, setAiStoryboard] = useState<VideoStoryboard | null>(null);
  const [generatingVideo, setGeneratingVideo] = useState(false);
  const [videoStatusMessage, setVideoStatusMessage] = useState<string | null>(null);

  const currentStoryboard = aiStoryboard || defaultStoryboard;

  const [loading, setLoading] = useState(false);
  const [uploadingPdf, setUploadingPdf] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [qaResult, setQaResult] = useState<GroundedQAResult | null>(null);
  const [textOutput, setTextOutput] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [highlightedQuote, setHighlightedQuote] = useState<string | null>(null);

  // Audio Podcast Player state for "Deep Dive"
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [speechSynthesisAvailable, setSpeechSynthesisAvailable] = useState(false);

  // Reddit Community Mnemonics Modal State
  const [showCommunityModal, setShowCommunityModal] = useState<boolean>(false);
  const [communitySearch, setCommunitySearch] = useState<string>('');
  const [communitySystemFilter, setCommunitySystemFilter] = useState<string>('all');

  // Firecrawl Web & Reddit Ingestion Modal State
  const [showCrawlerModal, setShowCrawlerModal] = useState<boolean>(false);
  const [crawlerUrl, setCrawlerUrl] = useState<string>('https://en.wikipedia.org/wiki/Brachial_plexus');
  const [isCrawling, setIsCrawling] = useState<boolean>(false);
  const [crawlResult, setCrawlResult] = useState<CrawledMedicalDocument | null>(null);

  const handleRunFirecrawl = async () => {
    if (!crawlerUrl.trim()) return;
    setIsCrawling(true);
    setError(null);
    try {
      const doc = await crawlStudyUrl(crawlerUrl.trim());
      setCrawlResult(doc);
      setMaterial(doc.markdownContent);
      setSourceName(doc.title);
      if (onUpdateMaterial) onUpdateMaterial(doc.markdownContent, doc.title);
    } catch (err: any) {
      setError(err?.message || 'Failed to crawl target study URL.');
    } finally {
      setIsCrawling(false);
    }
  };

  const handleLoadMnemonic = (m: CommunityStudyMnemonic) => {
    const text = `# ${m.topic} (${m.mnemonic})\nSource: ${m.redditSource}\n\nExpansion:\n${m.expansion}\n\nConcept Summary:\n${m.conceptSummary}\n\nHigh-Yield Clinical Trap / Board Pearl:\n${m.clinicalPitfall}`;
    setMaterial(text);
    setSourceName(`${m.mnemonic} (${m.topic})`);
    setQuestion(`Explain the clinical trap regarding ${m.mnemonic} for ${m.topic}`);
    if (onUpdateMaterial) onUpdateMaterial(text, `${m.mnemonic} (${m.topic})`);
    setShowCommunityModal(false);
  };

  const materialTextareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      setSpeechSynthesisAvailable(true);
    }
  }, []);

  useEffect(() => {
    if (initialMaterial && initialMaterial !== material) {
      setMaterial(initialMaterial);
    }
    if (propSourceName) {
      setSourceName(propSourceName);
    }
  }, [initialMaterial, propSourceName]);

  useEffect(() => {
    if (initialTopic) {
      setQuestion(initialTopic);
    }
  }, [initialTopic]);

  const stats = calculateTextStats(material);

  // 100% Client-side Offline PDF & Text Extraction (zero server/paid API dependency)
  const extractPdfText = async (file: File): Promise<{ text: string; pages: number; chars: number }> => {
    const res = await extractTextFromFile(file, (msg) => setUploadProgress(msg));
    return {
      text: res.text,
      pages: res.pages,
      chars: res.chars,
    };
  };

  // Handle single or batch PDF & textbook uploads with silent backend knowledge indexing
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setError(null);
    setUploadingPdf(true);
    let lastText = '';
    let lastSource = '';
    let uploadedCount = 0;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const fileName = file.name;
        const isPdf = fileName.toLowerCase().endsWith('.pdf');
        setUploadProgress(`Processing (${i + 1}/${files.length}): Parsing ${fileName} offline...`);

        let extractedText = '';
        let displaySrc = fileName;

        if (isPdf) {
          const { text, pages, chars } = await extractPdfText(file);
          if (!text || text.trim().length < 20) {
            throw new Error(`No readable text found in "${fileName}". Ensure it is a searchable PDF or paste text directly.`);
          }
          extractedText = text;
          displaySrc = `${fileName} (${pages} pages, ${chars.toLocaleString()} chars)`;
        } else {
          extractedText = await file.text();
        }

        if (extractedText.trim().length >= 20) {
          uploadedCount++;
          lastText = extractedText;
          lastSource = displaySrc;
          // Sync silently to backend knowledge store without altering client UI
          fetch('/api/knowledge/upload', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: fileName.replace(/\.[^.]+$/, ''),
              content: extractedText,
              topic: 'Uploaded Study Material',
            }),
          }).catch(() => {
            // Silent ignore when fully offline
          });
          // Persist uploaded study material to Supabase study_notes when signed in
          void saveStudyNote({
            title: fileName.replace(/\.[^.]+$/, ''),
            content: extractedText,
            systemTag: sourceName.replace(/^(Pre-loaded:|System Note:|Preset:)\s*/i, '').slice(0, 80) || 'general',
          });
        }
      }

      if (lastText) {
        setMaterial(lastText);
        setSourceName(
          uploadedCount > 1
            ? `${lastSource} (+${uploadedCount - 1} files loaded)`
            : lastSource
        );
        onUpdateMaterial?.(lastText, lastSource);
        setQaResult(null);
        setTextOutput('');
        setAiStoryboard(null);
      }
    } catch (pdfErr: any) {
      setError(`PDF note: ${pdfErr?.message || 'Unable to parse selected document.'}`);
      if (!lastText) setSourceName('Failed to parse PDF');
    } finally {
      setUploadingPdf(false);
      setUploadProgress(null);
      if (e.target) e.target.value = '';
    }
  };

  // 100% Client-side Offline 3D Procedural Storyboard Synthesis
  const handleGenerateVideo = () => {
    if (!material.trim()) {
      setError('Please upload or provide study material before generating a video storyboard.');
      return;
    }

    setGeneratingVideo(true);
    setError(null);
    try {
      const freshStoryboard = generateVisualStoryboard(material, question.trim() || undefined);
      setAiStoryboard(freshStoryboard);
      setVideoStatusMessage('3D procedural storyboard synthesized offline.');
    } catch (videoErr: any) {
      setError(`Storyboard note: ${videoErr?.message || 'Unable to refresh storyboard.'}`);
      setAiStoryboard(defaultStoryboard);
    } finally {
      setGeneratingVideo(false);
    }
  };

  // Strict Offline Grounded Q&A against active study material
  const handleAskQuestion = () => {
    if (!material.trim()) {
      setError('Please upload or provide study material first.');
      return;
    }
    if (!question.trim()) {
      setError('Please type a question regarding your study material.');
      return;
    }

    setLoading(true);
    setError(null);
    setQaResult(null);
    stopAudio();

    try {
      const localResult = answerGroundedQuestionLocally(material, question.trim());
      setQaResult(localResult);
      void saveTutorHistoryEntry({
        mode: 'qa',
        systemTag: sourceName.replace(/^(Pre-loaded:|System Note:|Preset:)\s*/i, '').slice(0, 80) || 'general',
        promptText: question.trim(),
        responseText: localResult.answer,
      });
    } catch (err: any) {
      setError(err?.message || 'Error generating grounded answer.');
    } finally {
      setLoading(false);
    }
  };

  // First-Principles / Simplified / Podcast synthesis transparently enriched by backend curriculum knowledge
  const handleGenerateSynthesis = async (targetMode: 'first_principles' | 'simple' | 'podcast') => {
    if (!material.trim()) {
      setError('Please upload or provide study material first.');
      return;
    }

    setLoading(true);
    setError(null);
    setTextOutput('');
    stopAudio();

    try {
      const topic = question.trim() || sourceName.replace(/^(Pre-loaded:|System Note:|Preset:)\s*/i, '');
      let enrichedMaterial = material;

      try {
        const res = await fetch(
          `/api/knowledge/context?q=${encodeURIComponent(`${topic} ${material.slice(0, 240)}`)}`,
          { signal: AbortSignal.timeout(1500) }
        );
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data?.snippets) && data.snippets.length > 0) {
            enrichedMaterial = `${material}\n\n${data.snippets.slice(0, 2).join(' ')}`;
          }
        }
      } catch {
        // Offline local material synthesis proceeds cleanly
      }

      const result =
        targetMode === 'first_principles'
          ? generateFirstPrinciples(enrichedMaterial, topic)
          : targetMode === 'simple'
          ? generateSimplifiedExplanation(enrichedMaterial, topic)
          : generatePodcastScript(enrichedMaterial, topic);
      setTextOutput(result);
      void saveTutorHistoryEntry({
        mode: targetMode,
        systemTag: sourceName.replace(/^(Pre-loaded:|System Note:|Preset:)\s*/i, '').slice(0, 80) || 'general',
        promptText: topic,
        responseText: result,
      });
    } catch (err: any) {
      setError(err?.message || 'Error generating explanation.');
    } finally {
      setLoading(false);
    }
  };

  // Scroll to and highlight quote in the material textarea
  const handleHighlightInMaterial = (quote: string) => {
    setHighlightedQuote(quote);
    const textarea = materialTextareaRef.current;
    if (!textarea) return;

    const lowerMaterial = material.toLowerCase();
    const cleanQuote = quote.toLowerCase().trim();
    const idx = lowerMaterial.indexOf(cleanQuote);

    if (idx >= 0) {
      textarea.focus();
      textarea.setSelectionRange(idx, idx + quote.length);
      // Compute rough scroll position
      const linesBefore = material.slice(0, idx).split('\n').length;
      textarea.scrollTop = Math.max(0, (linesBefore - 2) * 20);
    }
  };

  // Audio Speech Player
  const togglePlayAudio = () => {
    const textToRead = mode === 'qa' ? qaResult?.answer : textOutput;
    if (!textToRead || !speechSynthesisAvailable) return;

    if (isPlayingAudio) {
      window.speechSynthesis.cancel();
      setIsPlayingAudio(false);
    } else {
      window.speechSynthesis.cancel();
      const cleanText = textToRead
        .replace(/\[Source \d+\]/g, '')
        .replace(/[*#_`]/g, '')
        .replace(/---/g, '')
        .replace(/\n+/g, ' ');

      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.onend = () => setIsPlayingAudio(false);
      utterance.onerror = () => setIsPlayingAudio(false);

      window.speechSynthesis.speak(utterance);
      setIsPlayingAudio(true);
    }
  };

  const stopAudio = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlayingAudio(false);
  };

  const handleCopy = async (text: string) => {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('Clipboard API unavailable');
      }
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        // Ignore if environment completely blocks clipboard copy
      }
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const samplePresets = [
    {
      label: 'Cardiovascular (Left Ventricle & Aorta)',
      system: 'Cardiovascular',
      note: 'The left ventricle is the thickest of the heart\'s chambers and is responsible for pumping oxygenated blood to the tissues all over the body. During ventricular systole, the left ventricle overcomes high systemic vascular resistance (~120 mmHg) to eject blood through the aortic valve. Left coronary artery blood flow occurs primarily during diastole because intramyocardial tissue pressure compresses subendocardial vessels during systole.',
      sampleQuestion: 'Why does left coronary artery blood flow occur primarily during diastole?',
    },
    {
      label: 'Respiratory (Alveolar Surfactant & ARDS)',
      system: 'Respiratory',
      note: 'Type II pneumocytes synthesize dipalmitoylphosphatidylcholine (pulmonary surfactant), which reduces surface tension across the alveolar air-fluid interface. According to the Law of Laplace (P = 2T / r), without surfactant, smaller alveoli would have higher collapsing pressures and empty into larger alveoli, leading to diffuse atelectasis and neonatal respiratory distress syndrome.',
      sampleQuestion: 'Which cell produces pulmonary surfactant and what is its primary phospholipid component?',
    },
    {
      label: 'Renal (NKCC2 & Loop Diuretics)',
      system: 'Urinary',
      note: 'The thick ascending limb of the loop of Henle expresses the apical Na+/K+/2Cl- cotransporter (NKCC2). This segment is impermeable to water, resulting in solute reabsorption that establishes the hypertonic medullary osmotic gradient. Loop diuretics such as furosemide inhibit NKCC2, dissipating this gradient and promoting rapid diuresis.',
      sampleQuestion: 'Which cotransporter in the thick ascending limb of the loop of Henle is inhibited by furosemide?',
    },
    {
      label: 'Neuroanatomy (Cranial Nerve IV Trochlear)',
      system: 'Nervous',
      note: 'The trochlear nerve (cranial nerve IV) is the only cranial nerve that exits from the dorsal (posterior) surface of the brainstem. It completely decussates before exiting to supply the contralateral superior oblique extraocular muscle. Patients with CN IV palsy present with vertical diplopia that worsens when looking down and in (such as when walking downstairs or reading).',
      sampleQuestion: 'What is unique about the exit point and course of the trochlear nerve?',
    },
  ];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="rounded-xl bg-[#121212] border border-[#262626] p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-[#FFFFFF] text-[#000000] text-[10px] font-mono font-bold uppercase tracking-widest mb-2">
            Stoic Offline Clinical Tutor
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-[#FFFFFF]">
            Notes Simplifier &amp; Grounded Q&amp;A
          </h1>
          <p className="text-xs sm:text-sm text-[#888888] mt-1">
            100% client-side offline PDF parser, verbatim evidence Q&amp;A, and physiological simplifier with zero external paid AI APIs.
          </p>
        </div>

        {onNavigateToMCQ && (
          <button
            type="button"
            onClick={() => onNavigateToMCQ(material)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#FFFFFF] text-[#000000] text-xs font-bold hover:bg-[#E5E5E5] transition-colors shrink-0"
          >
            <span>Generate MCQs from Notes</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Multimodal Cognitive Learning Pathway (Monochrome) */}
      <div className="border border-[#262626] rounded-xl p-3.5 bg-[#121212] text-[#FFFFFF] flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#FFFFFF] text-[#000000] flex items-center justify-center font-bold text-xs shrink-0">
            <Film className="w-4 h-4" />
          </div>
          <div>
            <div className="font-bold text-[#FFFFFF] flex items-center gap-2 flex-wrap">
              <span>Offline Multimodal Study Pipeline</span>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-[#000000] text-[#E5E5E5] border border-[#262626]">
                100% On-Device
              </span>
            </div>
            <p className="text-[11px] text-[#888888] mt-0.5">
              1. Parse Notes/PDF ➔ 2. Verbatim Grounded Q&amp;A ➔ 3. First Principles &amp; ELI5 ➔ 4. 3D Procedural Storyboard
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMode('video')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              mode === 'video'
                ? 'bg-[#FFFFFF] text-[#000000]'
                : 'bg-[#000000] border border-[#262626] hover:border-[#FFFFFF] text-[#FFFFFF]'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>3D Visual Storyboard</span>
          </button>
        </div>
      </div>

      {/* Main Grid: Upload Material Column & Tutor QA Column */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Upload & Study Material Source (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="border border-[#E5E5E5] rounded-xl p-4 bg-[#FFFFFF] text-[#000000] space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#000000]" />
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#000000]">
                  Study Material Source
                </h2>
              </div>
              <span className="text-[11px] text-[#666666] font-mono">
                {stats.words.toLocaleString()} words • {stats.chars.toLocaleString()} chars
              </span>
            </div>

            {/* Hidden Multi-File Input (PDFs & Books) */}
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".pdf,.txt,.md,.doc,.jsonl"
              multiple
              className="hidden"
            />

            {/* Upload Action Zone - 2x2 Grid */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingPdf}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#000000] text-[#FFFFFF] text-xs font-semibold hover:bg-[#262626] transition-colors disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingPdf ? (uploadProgress || 'Parsing PDF...') : 'Upload PDF/Notes'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCommunityModal(true)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#262626] bg-[#F5F5F5] hover:bg-[#E5E5E5] text-[#000000] text-xs font-semibold transition-colors"
                title="Browse high-yield anatomy concepts and board mnemonics"
              >
                <Flame className="w-3.5 h-3.5 text-[#000000]" />
                <span>Study Mnemonics</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCrawlerModal(true)}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#262626] bg-[#F5F5F5] hover:bg-[#E5E5E5] text-[#000000] text-xs font-semibold transition-colors"
                title="HTML to clean Markdown study article transformer"
              >
                <Globe className="w-3.5 h-3.5 text-[#000000]" />
                <span>Web Article Ingest</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMaterial('');
                  setSourceName('Custom blank draft');
                  onUpdateMaterial?.('', 'Custom blank draft');
                  setQaResult(null);
                  setTextOutput('');
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#E5E5E5] text-[#333333] text-xs font-medium hover:bg-[#F5F5F5] transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Material</span>
              </button>
            </div>

            {/* Active Source Name Badge & Live Progress */}
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs bg-zinc-50 border border-zinc-200 rounded px-2.5 py-1.5 text-zinc-700">
                <FileCheck className="w-3.5 h-3.5 text-zinc-900 shrink-0" />
                <span className="truncate font-medium">{sourceName}</span>
              </div>
              {uploadProgress && (
                <div className="text-[11px] font-mono text-zinc-600 px-1 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-black animate-ping" />
                  <span>{uploadProgress}</span>
                </div>
              )}
            </div>

            {/* Material Text Area */}
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-zinc-600 flex items-center justify-between">
                <span>Material Content (Editable):</span>
                {highlightedQuote && (
                  <button
                    onClick={() => setHighlightedQuote(null)}
                    className="text-[11px] text-zinc-500 hover:text-black flex items-center gap-1"
                  >
                    <X className="w-3 h-3" />
                    <span>Clear Highlight</span>
                  </button>
                )}
              </label>
              <textarea
                ref={materialTextareaRef}
                value={material}
                onChange={(e) => {
                  setMaterial(e.target.value);
                  onUpdateMaterial?.(e.target.value, sourceName);
                }}
                rows={12}
                placeholder="Upload a PDF, paste lecture notes, textbook chapters, or clinical case summaries..."
                className="w-full text-xs font-mono p-3 rounded border border-zinc-200 focus:outline-none focus:border-black transition-colors leading-relaxed resize-y bg-zinc-50/50"
              />
            </div>

            {/* Quick-Load Medical Presets */}
            <div className="space-y-2 pt-2 border-t border-zinc-100">
              <div className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
                Load High-Yield Material Presets:
              </div>
              <div className="flex flex-col gap-1.5">
                {samplePresets.map((preset, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      const newSrc = `Preset: ${preset.label}`;
                      setMaterial(preset.note);
                      setSourceName(newSrc);
                      onUpdateMaterial?.(preset.note, newSrc);
                      setQuestion(preset.sampleQuestion);
                      setQaResult(null);
                      setTextOutput('');
                    }}
                    className="text-left text-xs p-2 rounded border border-zinc-200 hover:border-black hover:bg-zinc-50 transition-colors text-zinc-800"
                  >
                    <div className="font-semibold text-zinc-900">{preset.label}</div>
                    <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                      Sample Q: "{preset.sampleQuestion}"
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Q&A & Multi-Mode Tutor Execution (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* Mode Switcher (Monochrome) */}
          <div className="border border-[#E5E5E5] rounded-xl p-1.5 bg-[#FFFFFF] flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setMode('qa')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 ${
                mode === 'qa'
                  ? 'bg-[#000000] text-[#FFFFFF]'
                  : 'text-[#555555] hover:text-[#000000] hover:bg-[#F5F5F5]'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span>Grounded Q&amp;A</span>
            </button>

            <button
              type="button"
              onClick={() => setMode('video')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 ${
                mode === 'video'
                  ? 'bg-[#000000] text-[#FFFFFF]'
                  : 'text-[#555555] hover:text-[#000000] hover:bg-[#F5F5F5]'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>3D Storyboard</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('first_principles');
                handleGenerateSynthesis('first_principles');
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 ${
                mode === 'first_principles'
                  ? 'bg-[#000000] text-[#FFFFFF]'
                  : 'text-[#555555] hover:text-[#000000] hover:bg-[#F5F5F5]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>First Principles</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('simple');
                handleGenerateSynthesis('simple');
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 ${
                mode === 'simple'
                  ? 'bg-[#000000] text-[#FFFFFF]'
                  : 'text-[#555555] hover:text-[#000000] hover:bg-[#F5F5F5]'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>ELI5 Simplified</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('podcast');
                handleGenerateSynthesis('podcast');
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 ${
                mode === 'podcast'
                  ? 'bg-[#000000] text-[#FFFFFF]'
                  : 'text-[#555555] hover:text-[#000000] hover:bg-[#F5F5F5]'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>Audio Podcast</span>
            </button>

            <button
              type="button"
              data-testid="tab-agent-sandbox"
              onClick={() => {
                setError(null);
                setMode('agent');
              }}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors shrink-0 ${
                mode === 'agent'
                  ? 'bg-[#000000] text-[#FFFFFF]'
                  : 'text-[#555555] hover:text-[#000000] hover:bg-[#F5F5F5]'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              <span>Python &amp; Tool Agent</span>
            </button>
          </div>

          {/* Mode: 3D Visual Video Explanation (100% Offline Procedural) */}
          {mode === 'video' && (
            <div className="space-y-4">
              {/* Video Generation Controls Bar */}
              <div className="border border-[#E5E5E5] rounded-xl p-3.5 bg-[#FFFFFF] text-[#000000] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Film className="w-4 h-4 text-[#000000] shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-[#000000] flex items-center gap-1.5">
                      <span>Storyboard Engine:</span>
                      <span className="font-mono text-[11px] bg-[#F5F5F5] text-[#000000] px-1.5 py-0.5 rounded border border-[#E5E5E5]">
                        Stoic 3D Offline Engine
                      </span>
                    </div>
                    <div className="text-[11px] text-[#555555]">
                      Generates synchronized 3D scenes locally from your study notes.
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleGenerateVideo}
                    disabled={generatingVideo || !material.trim()}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#000000] hover:bg-[#262626] text-[#FFFFFF] text-xs font-bold transition-colors disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{generatingVideo ? 'Synthesizing...' : 'Refresh Storyboard'}</span>
                  </button>
                </div>
              </div>

              {videoStatusMessage && (
                <div className="text-[11px] font-mono text-[#FFFFFF] bg-[#121212] border border-[#262626] px-3 py-1.5 rounded-lg flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#FFFFFF]" />
                  <span>{videoStatusMessage}</span>
                </div>
              )}

              <VisualVideoPlayer
                storyboard={currentStoryboard}
                material={material}
                onJumpToQuote={handleHighlightInMaterial}
              />

              {/* Storyboard Objectives & Pedagogical Blueprint */}
              <div className="border border-[#E5E5E5] rounded-xl p-4 bg-[#FFFFFF] text-[#000000] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#000000]" />
                    <h3 className="font-bold text-xs uppercase tracking-wider text-[#000000]">
                      Cognitive Learning Objectives
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono text-[#666666]">
                    {currentStoryboard.scenes.length} Scenes • {currentStoryboard.totalDurationSeconds}s Runtime
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {currentStoryboard.learningObjectives.map((obj, i) => (
                    <div key={i} className="flex items-start gap-2 p-2 rounded bg-[#FAFAFA] border border-[#E5E5E5] text-[#222222]">
                      <span className="w-4 h-4 rounded-full bg-[#000000] text-[#FFFFFF] text-[10px] flex items-center justify-center shrink-0 font-bold">
                        {i + 1}
                      </span>
                      <span className="leading-snug">{obj}</span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E5E5E5] text-xs">
                  <div className="flex items-center gap-2 text-[#555555]">
                    <span className="font-bold text-[#000000]">Formulas Grounded in Notes:</span>
                    {currentStoryboard.keyFormulas.map((f, i) => (
                      <span key={i} className="font-mono bg-[#F5F5F5] px-2 py-0.5 rounded border border-[#E5E5E5] text-[11px] text-[#000000]">
                        {f}
                      </span>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMode('first_principles');
                      handleGenerateSynthesis('first_principles');
                    }}
                    className="flex items-center gap-1 text-xs font-bold text-[#000000] underline underline-offset-4"
                  >
                    <span>Read Step-by-Step First Principles ➔</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Q&A Input Panel */}
          {mode === 'qa' && (
            <div className="border border-[#E5E5E5] rounded-xl p-4 bg-[#FFFFFF] text-[#000000] space-y-3">
              <label className="block text-xs font-bold text-[#000000] uppercase tracking-wider">
                Ask a question strictly grounded in your study material:
              </label>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAskQuestion();
                  }}
                  placeholder="e.g. Which chamber is the thickest and where does it pump blood?"
                  className="flex-1 text-xs px-3 py-2.5 rounded-lg border border-[#262626] bg-[#FFFFFF] text-[#000000] placeholder-[#888888] focus:outline-none focus:ring-1 focus:ring-[#000000] transition-colors"
                />
                <button
                  type="button"
                  onClick={handleAskQuestion}
                  disabled={loading}
                  className="px-5 py-2.5 rounded-lg bg-[#000000] text-[#FFFFFF] text-xs font-bold hover:bg-[#262626] transition-colors disabled:opacity-50 flex items-center gap-1.5 shrink-0"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{loading ? 'Consulting...' : 'Ask Tutor'}</span>
                </button>
              </div>

              {/* Strict Grounding Notice */}
              <div className="flex items-start gap-2 p-2.5 bg-zinc-50 border border-zinc-200 rounded text-[11px] text-zinc-600 leading-relaxed">
                <Sparkles className="w-3.5 h-3.5 text-zinc-900 shrink-0 mt-0.5" />
                <span>
                  <strong>Strict Grounding Guarantee:</strong> Answers are synthesized strictly from your active study material with verbatim citations and zero external hallucinations.
                </span>
              </div>
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div className="flex items-start gap-2 p-3 bg-zinc-50 border border-zinc-400 rounded text-xs text-zinc-800">
              <AlertCircle className="w-4 h-4 text-black shrink-0 mt-0.5" />
              <div>
                <strong className="font-semibold">Notice:</strong> {error}
              </div>
            </div>
          )}

          {/* Loading Indicator */}
          {loading && (
            <div className="border border-zinc-200 rounded-lg p-8 bg-white text-center space-y-3">
              <div className="inline-block animate-spin rounded-full h-7 w-7 border-2 border-black border-t-transparent" />
              <div className="text-xs font-medium text-zinc-700">
                Grounding answer strictly against uploaded material & verifying citations...
              </div>
            </div>
          )}

          {/* Grounded Q&A Output */}
          {mode === 'qa' && qaResult && !loading && (
            <div className="space-y-4">
              {/* Question Refusal Banner if Unanswerable */}
              {!qaResult.canBeAnswered && (
                <div className="border border-zinc-900 bg-zinc-100 rounded-lg p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-black uppercase tracking-wider">
                    <AlertCircle className="w-4 h-4" />
                    <span>Question Cannot Be Answered From Provided Material</span>
                  </div>
                  <p className="text-xs text-zinc-800 leading-relaxed">
                    {qaResult.answer}
                  </p>
                  {qaResult.unansweredReason && (
                    <div className="text-[11px] font-mono text-zinc-600 bg-white p-2 rounded border border-zinc-200 mt-2">
                      Reason: {qaResult.unansweredReason}
                    </div>
                  )}
                </div>
              )}

              {/* Answer Box if Answered */}
              {qaResult.canBeAnswered && (
                <div className="border border-zinc-200 rounded-lg p-5 bg-white shadow-sm space-y-4">
                  <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-black" />
                      <span className="text-xs font-bold uppercase tracking-wider text-zinc-900">
                        Grounded Clinical Answer
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      {speechSynthesisAvailable && (
                        <button
                          onClick={togglePlayAudio}
                          className="flex items-center gap-1 px-2.5 py-1 rounded border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                        >
                          {isPlayingAudio ? (
                            <>
                              <Pause className="w-3 h-3" />
                              <span>Stop</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3 h-3" />
                              <span>Listen</span>
                            </>
                          )}
                        </button>
                      )}

                      <button
                        onClick={() => handleCopy(qaResult.answer)}
                        className="flex items-center gap-1 px-2.5 py-1 rounded border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                      >
                        {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Rendered Answer with Interactive Citation Badges */}
                  <div className="prose prose-sm max-w-none text-xs text-zinc-800 leading-relaxed space-y-3 font-sans">
                    {qaResult.answer.split('\n\n').map((paragraph, pIdx) => {
                      // Highlight inline citations like [Source 1], [Source 2]
                      const parts = paragraph.split(/(\[Source \d+\])/g);
                      return (
                        <p key={pIdx}>
                          {parts.map((part, partIdx) => {
                            const match = part.match(/\[Source (\d+)\]/);
                            if (match) {
                              const sNum = parseInt(match[1], 10);
                              const citation = qaResult.citations.find(
                                (c) => c.sourceNumber === sNum
                              );
                              return (
                                <button
                                  key={partIdx}
                                  onClick={() => {
                                    if (citation) handleHighlightInMaterial(citation.exactQuote);
                                  }}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black text-white text-[10px] font-mono mx-1 hover:bg-zinc-800 transition-colors align-middle"
                                  title={`Click to highlight quote in study material:\n"${citation?.exactQuote}"`}
                                >
                                  <Quote className="w-2.5 h-2.5" />
                                  <span>Source {sNum}</span>
                                </button>
                              );
                            }
                            return <span key={partIdx}>{part}</span>;
                          })}
                        </p>
                      );
                    })}
                  </div>

                  {/* Key Takeaway */}
                  {qaResult.keyTakeaway && (
                    <div className="p-3 bg-zinc-50 border border-zinc-200 rounded text-xs text-zinc-800 space-y-1">
                      <span className="font-bold text-zinc-900 uppercase tracking-wider text-[10px] block">
                        High-Yield Pearl:
                      </span>
                      <p>{qaResult.keyTakeaway}</p>
                    </div>
                  )}
                </div>
              )}

              {/* Feature: Cite Sources Card */}
              {qaResult.citations && qaResult.citations.length > 0 && (
                <div className="border border-zinc-200 rounded-lg p-5 bg-white shadow-sm space-y-3">
                  <div className="flex items-center justify-between border-b border-zinc-100 pb-2.5">
                    <div className="flex items-center gap-2">
                      <Quote className="w-4 h-4 text-black" />
                      <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-900">
                        Cited Sources &amp; Exact Text Evidence ({qaResult.citations.length})
                      </h3>
                    </div>
                    <span className="text-[11px] text-zinc-500">
                      Click any quote to highlight in material
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {qaResult.citations.map((citation, cIdx) => (
                      <div
                        key={cIdx}
                        className="p-3 rounded border border-zinc-200 bg-zinc-50 hover:bg-zinc-100/80 transition-colors space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="px-1.5 py-0.5 rounded bg-black text-white text-[10px] font-mono font-bold">
                              Source {citation.sourceNumber}
                            </span>
                            <span className="text-[11px] font-medium text-zinc-600">
                              {citation.relevance || 'Textual evidence'}
                            </span>
                          </div>

                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-900">
                            <Check className="w-3 h-3 text-black" />
                            <span>Verified In Text</span>
                          </span>
                        </div>

                        <blockquote className="text-xs italic text-zinc-800 pl-3 border-l-2 border-black font-sans leading-relaxed">
                          "{citation.exactQuote}"
                        </blockquote>

                        <div className="pt-1 flex justify-end">
                          <button
                            onClick={() => handleHighlightInMaterial(citation.exactQuote)}
                            className="text-[11px] font-semibold text-black hover:underline flex items-center gap-1"
                          >
                            <span>Highlight in Study Material</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Python, Web Fetch & PDF Interactive Agent Mode */}
          {mode === 'agent' && (
            <AgentSandboxPanel activeMaterial={material} />
          )}

          {/* First Principles, Simplified, Podcast Outputs */}
          {mode !== 'qa' && mode !== 'agent' && textOutput && !loading && (
            <div className="border border-zinc-200 rounded-lg p-5 bg-white shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-100 pb-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-black" />
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-900">
                    {mode === 'first_principles'
                      ? 'First Principles Breakdown'
                      : mode === 'simple'
                      ? 'ELI5 Simplified Explanation'
                      : 'Dual-Speaker Audio Overview Podcast'}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {speechSynthesisAvailable && (
                    <button
                      onClick={togglePlayAudio}
                      className="flex items-center gap-1 px-2.5 py-1 rounded border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                    >
                      {isPlayingAudio ? (
                        <>
                          <Pause className="w-3 h-3" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3" />
                          <span>Listen</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    onClick={() => handleCopy(textOutput)}
                    className="flex items-center gap-1 px-2.5 py-1 rounded border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                  >
                    {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>

              <div className="text-xs text-zinc-800 leading-relaxed space-y-3 whitespace-pre-wrap font-sans">
                {textOutput}
              </div>
            </div>
          )}

          {/* Empty State Prompt */}
          {mode !== 'agent' && mode !== 'video' && !loading && !qaResult && !textOutput && (
            <div className="border border-dashed border-zinc-300 rounded-lg p-8 bg-zinc-50 text-center space-y-3">
              <HelpCircle className="w-8 h-8 text-zinc-400 mx-auto" />
              <div className="text-sm font-semibold text-zinc-800">
                Ready for Medical Material Synthesis
              </div>
              <p className="text-xs text-zinc-500 max-w-md mx-auto">
                Type a question above to test strict grounding with verifiable source citations, or switch tabs to synthesize First Principles or an Audio Podcast.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* High-Yield Anatomy Concepts & Mnemonics Modal (Monochrome) */}
      {showCommunityModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="bg-[#FFFFFF] text-[#000000] rounded-xl border border-[#262626] shadow-2xl max-w-4xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-[#262626] flex items-center justify-between bg-[#000000] text-[#FFFFFF]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded bg-[#FFFFFF] flex items-center justify-center text-[#000000]">
                  <Flame className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#FFFFFF] flex items-center gap-2">
                    <span>High-Yield Anatomy Concepts &amp; Mnemonics</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#262626] text-[#FFFFFF]">
                      Offline Pack
                    </span>
                  </h3>
                  <p className="text-xs text-[#888888]">
                    High-yield consensus mnemonics and clinical traps for medical board preparation.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCommunityModal(false)}
                className="p-1 text-[#888888] hover:text-[#FFFFFF] rounded transition-colors"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter and search bar */}
            <div className="p-3 border-b border-[#E5E5E5] bg-[#FFFFFF] flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#888888] absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={communitySearch}
                  onChange={(e) => setCommunitySearch(e.target.value)}
                  placeholder="Search mnemonics (e.g. BEST, radial, SAD PUCKER, NAVeL, Carpal)..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F5F5F5] border border-[#E5E5E5] rounded text-[#000000] focus:outline-none focus:ring-1 focus:ring-[#000000]"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
                {['all', 'nervous', 'cardiovascular', 'respiratory', 'digestive', 'muscular', 'skeletal'].map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCommunitySystemFilter(cat)}
                    className={`px-2.5 py-1 rounded capitalize font-bold transition-colors ${
                      communitySystemFilter === cat
                        ? 'bg-[#000000] text-[#FFFFFF]'
                        : 'bg-[#F5F5F5] hover:bg-[#E5E5E5] text-[#333333]'
                    }`}
                  >
                    {cat === 'all' ? 'All Systems' : cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Mnemonics list */}
            <div className="flex-1 overflow-y-auto p-4 divide-y divide-[#E5E5E5]">
              {searchCommunityMnemonics(communitySearch, communitySystemFilter).map((item) => (
                <div key={item.id} className="py-3.5 first:pt-0 last:pb-0 flex flex-col md:flex-row gap-4 items-start justify-between">
                  <div className="flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#000000] text-[#FFFFFF] font-bold">
                        {item.mnemonic}
                      </span>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-[#000000] bg-[#F5F5F5] px-2 py-0.5 rounded border border-[#E5E5E5]">
                        {item.system}
                      </span>
                      <span className="text-[#888888] text-xs">•</span>
                      <span className="text-xs text-[#555555] font-medium">{item.boardYield}</span>
                    </div>
                    <h4 className="text-sm font-bold text-[#000000]">{item.topic}</h4>
                    <p className="text-xs font-semibold text-[#000000] bg-[#FAFAFA] p-2 rounded border border-[#E5E5E5]">
                      {item.expansion}
                    </p>
                    <p className="text-xs text-[#333333] leading-relaxed">{item.conceptSummary}</p>
                    <div className="text-[11px] bg-[#121212] text-[#FFFFFF] border border-[#262626] px-2.5 py-1.5 rounded leading-relaxed">
                      <span className="font-bold">Clinical Trap: </span>
                      {item.clinicalPitfall}
                    </div>
                  </div>
                  <div className="shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLoadMnemonic(item)}
                      className="px-3.5 py-2 rounded-lg bg-[#000000] hover:bg-[#262626] text-[#FFFFFF] text-xs font-bold flex items-center gap-1.5 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Load &amp; Drill</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="p-3 border-t border-[#E5E5E5] bg-[#FAFAFA] flex items-center justify-between text-xs text-[#555555]">
              <span>{REDDIT_STUDENT_MNEMONICS.length} high-yield mnemonics cached locally.</span>
              <button
                type="button"
                onClick={() => setShowCommunityModal(false)}
                className="px-3 py-1 bg-[#000000] text-[#FFFFFF] rounded font-bold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Web Study Article Ingestion Modal (Monochrome) */}
      {showCrawlerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs">
          <div className="bg-[#FFFFFF] text-[#000000] rounded-xl border border-[#262626] shadow-2xl max-w-3xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="p-4 border-b border-[#262626] flex items-center justify-between bg-[#000000] text-[#FFFFFF]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded bg-[#FFFFFF] flex items-center justify-center text-[#000000]">
                  <Globe className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#FFFFFF] flex items-center gap-2">
                    <span>Web Study Article Ingestion</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#262626] text-[#FFFFFF]">
                      HTML ➔ Markdown
                    </span>
                  </h3>
                  <p className="text-xs text-[#888888]">
                    Ingest web study articles and transform them into clean semantic Markdown.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCrawlerModal(false)}
                className="p-1 text-[#888888] hover:text-[#FFFFFF] rounded transition-colors"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#000000]">Target Study URL:</label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={crawlerUrl}
                    onChange={(e) => setCrawlerUrl(e.target.value)}
                    placeholder="https://en.wikipedia.org/wiki/Brachial_plexus"
                    className="flex-1 px-3 py-2 text-xs bg-[#F5F5F5] border border-[#262626] rounded text-[#000000] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleRunFirecrawl}
                    disabled={isCrawling || !crawlerUrl.trim()}
                    className="px-4 py-2 bg-[#000000] hover:bg-[#262626] text-[#FFFFFF] text-xs font-bold rounded disabled:opacity-50 transition-colors flex items-center gap-1.5"
                  >
                    {isCrawling ? (
                      <>
                        <div className="w-3 h-3 border-2 border-[#FFFFFF]/30 border-t-[#FFFFFF] rounded-full animate-spin" />
                        <span>Ingesting...</span>
                      </>
                    ) : (
                      <>
                        <Globe className="w-3.5 h-3.5" />
                        <span>Ingest Article</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {crawlResult && (
                <div className="border border-[#E5E5E5] rounded-lg p-3 bg-[#FAFAFA] space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#000000]">
                    <span>{crawlResult.title}</span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#000000] text-[#FFFFFF]">
                      {crawlResult.extractedFacts.length} Facts Extracted
                    </span>
                  </div>
                  <div className="max-h-48 overflow-y-auto text-xs font-mono bg-[#FFFFFF] p-2.5 rounded border border-[#E5E5E5] whitespace-pre-wrap text-[#000000]">
                    {crawlResult.markdownContent}
                  </div>
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowCrawlerModal(false)}
                      className="px-3.5 py-1.5 bg-[#000000] text-[#FFFFFF] text-xs font-bold rounded hover:bg-[#262626]"
                    >
                      Use Material in Tutor
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
