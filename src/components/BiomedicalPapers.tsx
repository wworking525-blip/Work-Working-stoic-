import React, { useState, useEffect } from 'react';
import {
  Search,
  ExternalLink,
  Sparkles,
  Calendar,
  User,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Pill,
  Dna,
  Activity,
  BookOpen,
  ShieldAlert,
} from 'lucide-react';
import type {
  ClinicalDrugResult,
  ClinicalGeneticsResult,
  EpidemiologySnapshot,
} from '../utils/clinicalFreeApis';

export interface PaperItem {
  id: string;
  pmid?: string;
  doi?: string;
  title: string;
  authorString: string;
  journalTitle: string;
  pubYear: string;
  abstractText: string;
  isOpenAccess: boolean;
  fullTextUrl: string | null;
  sourceBadge?: string;
}

interface BiomedicalPapersProps {
  onSendToTutor?: (abstract: string, title: string) => void;
}

type ReferenceMode = 'literature' | 'pharmacology' | 'genetics' | 'surveillance';
type LiteratureSource = 'all' | 'pubmed' | 'europepmc' | 'openalex';

export const BiomedicalPapers: React.FC<BiomedicalPapersProps> = ({
  onSendToTutor,
}) => {
  const [activeMode, setActiveMode] = useState<ReferenceMode>('literature');

  // 1. Literature Search State
  const [topic, setTopic] = useState<string>('cardiovascular biomechanics');
  const [source, setSource] = useState<LiteratureSource>('all');
  const [papers, setPapers] = useState<PaperItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [explanations, setExplanations] = useState<Record<string, string>>({});
  const [explainingId, setExplainingId] = useState<string | null>(null);
  const [expandedAbstracts, setExpandedAbstracts] = useState<Record<string, boolean>>({});

  // 2. Pharmacology & Drug Safety State
  const [drugQuery, setDrugQuery] = useState<string>('metformin');
  const [drugData, setDrugData] = useState<ClinicalDrugResult | null>(null);
  const [drugLoading, setDrugLoading] = useState(false);
  const [drugError, setDrugError] = useState<string | null>(null);

  // 3. Conditions, ICD-10 & Genetics State
  const [condQuery, setCondQuery] = useState<string>('BRCA1');
  const [condData, setCondData] = useState<ClinicalGeneticsResult | null>(null);
  const [condLoading, setCondLoading] = useState(false);
  const [condError, setCondError] = useState<string | null>(null);

  // 4. Global & Regional Surveillance State
  const [countryQuery, setCountryQuery] = useState<string>('Global');
  const [epiData, setEpiData] = useState<EpidemiologySnapshot | null>(null);
  const [epiLoading, setEpiLoading] = useState(false);
  const [epiError, setEpiError] = useState<string | null>(null);

  const presetTopics = [
    'cardiovascular biomechanics',
    'spinal cord tract lesions',
    'renal countercurrent multiplier',
    'action potential voltage gated channels',
    'spleen red pulp filtration',
    'femoral neck avascular necrosis',
  ];

  const presetDrugs = ['metformin', 'atorvastatin', 'amoxicillin', 'warfarin', 'epinephrine'];
  const presetConditions = ['BRCA1', 'diabetes', 'TP53', 'hypertension', 'cystic fibrosis'];
  const presetRegions = ['Global', 'India', 'USA', 'UK', 'Japan', 'Brazil'];

  const searchPapers = async (query = topic, selectedSource = source) => {
    if (!query.trim()) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/literature/search?q=${encodeURIComponent(query)}&pageSize=8&source=${selectedSource}`
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to search medical literature.');
      }
      setPapers(data.results || []);
      if ((data.results || []).length === 0) {
        setError('No peer-reviewed papers found for this query. Try a broader topic.');
      }
    } catch (err: any) {
      console.error('Literature fetch error:', err);
      setError(err.message || 'Error communicating with medical literature index.');
    } finally {
      setLoading(false);
    }
  };

  const searchDrug = async (query = drugQuery) => {
    if (!query.trim()) return;
    setDrugLoading(true);
    setDrugError(null);
    try {
      const res = await fetch(`/api/clinical/drug?q=${encodeURIComponent(query.trim())}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Drug reference unavailable.');
      setDrugData(data);
      if (data.sourcesResponded === 0) {
        setDrugError(`No structured pharmacology records matched "${query}". Check the generic drug name.`);
      }
    } catch (err: any) {
      setDrugError(err.message || 'Failed to load pharmacology monograph.');
    } finally {
      setDrugLoading(false);
    }
  };

  const searchConditions = async (query = condQuery) => {
    if (!query.trim()) return;
    setCondLoading(true);
    setCondError(null);
    try {
      const res = await fetch(`/api/clinical/conditions?q=${encodeURIComponent(query.trim())}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Condition and gene lookup failed.');
      setCondData(data);
      if (data.sourcesResponded === 0) {
        setCondError(`No matching clinical condition or human gene target found for "${query}".`);
      }
    } catch (err: any) {
      setCondError(err.message || 'Failed to query condition coding and gene targets.');
    } finally {
      setCondLoading(false);
    }
  };

  const fetchSurveillance = async (region = countryQuery) => {
    setEpiLoading(true);
    setEpiError(null);
    try {
      const param = !region.trim() || region.trim().toLowerCase() === 'global' ? '' : region.trim();
      const res = await fetch(`/api/clinical/epidemiology${param ? `?country=${encodeURIComponent(param)}` : ''}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Surveillance metrics unavailable.');
      setEpiData(data);
    } catch (err: any) {
      setEpiError(err.message || 'Failed to fetch surveillance snapshot.');
    } finally {
      setEpiLoading(false);
    }
  };

  useEffect(() => {
    searchPapers('cardiovascular biomechanics');
  }, []);

  useEffect(() => {
    if (activeMode === 'pharmacology' && !drugData && !drugLoading) {
      searchDrug(drugQuery);
    } else if (activeMode === 'genetics' && !condData && !condLoading) {
      searchConditions(condQuery);
    } else if (activeMode === 'surveillance' && !epiData && !epiLoading) {
      fetchSurveillance(countryQuery);
    }
  }, [activeMode]);

  const handleExplainSimply = async (paper: PaperItem) => {
    if (explanations[paper.id]) return;

    setExplainingId(paper.id);
    try {
      const res = await fetch('/api/gemini/explain-paper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: paper.title,
          abstract: paper.abstractText,
          authors: paper.authorString,
          journal: paper.journalTitle,
          year: paper.pubYear,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to explain paper.');
      }

      setExplanations((prev) => ({
        ...prev,
        [paper.id]: data.explanation,
      }));
    } catch (err: any) {
      console.error('Explain paper error:', err);
    } finally {
      setExplainingId(null);
    }
  };

  const toggleAbstract = (id: string) => {
    setExpandedAbstracts((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const formatSourceLabel = (badge?: string, pmid?: string) => {
    if (!badge) return pmid ? 'Indexed Journal' : 'Open Access Archive';
    if (badge.includes('PubMed')) return 'Indexed Journal';
    if (badge.includes('Europe')) return 'Open Access Archive';
    return badge;
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="border-b border-zinc-200 pb-5">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-black text-white text-[11px] font-mono uppercase tracking-wider mb-2">
          Clinical Reference &amp; Research Directory
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-900">
          Clinical Literature &amp; Medical Reference
        </h1>
        <p className="text-xs sm:text-sm text-zinc-600 mt-1 max-w-2xl leading-relaxed">
          Query peer-reviewed research, drug labeling &amp; pharmacology monographs, ICD-10-CM condition codes, human gene targets, and surveillance indicators. Export any record directly into your Clinical Tutor.
        </p>

        {/* Sub-module Switcher */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
          {[
            { id: 'literature', label: 'Literature Search', icon: BookOpen },
            { id: 'pharmacology', label: 'Pharmacology & Labels', icon: Pill },
            { id: 'genetics', label: 'Conditions & Genetics', icon: Dna },
            { id: 'surveillance', label: 'Global Surveillance', icon: Activity },
          ].map((tab) => {
            const Icon = tab.icon;
            const isActive = activeMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveMode(tab.id as ReferenceMode)}
                className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded border text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-black text-white border-black shadow-sm'
                    : 'bg-white text-zinc-700 border-zinc-200 hover:border-black hover:text-black'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ============================================================ */}
      {/* TAB 1: BIOMEDICAL LITERATURE SEARCH                          */}
      {/* ============================================================ */}
      {activeMode === 'literature' && (
        <div className="space-y-5">
          <div className="border border-zinc-200 rounded-lg p-4 bg-white shadow-sm space-y-4">
            <div className="flex flex-wrap items-center gap-2 border-b border-zinc-100 pb-3">
              <span className="text-[11px] font-bold text-zinc-500 mr-2 uppercase tracking-wider">
                Index Filter:
              </span>
              {[
                { id: 'all', label: 'All Medical Indexes' },
                { id: 'pubmed', label: 'Indexed Journals' },
                { id: 'europepmc', label: 'Open Access Archives' },
                { id: 'openalex', label: 'Open Scholarly Works' },
              ].map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => {
                    const s = src.id as LiteratureSource;
                    setSource(s);
                    searchPapers(topic, s);
                  }}
                  className={`px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                    source === src.id
                      ? 'bg-black text-white shadow-sm'
                      : 'border border-zinc-200 text-zinc-600 hover:text-black hover:border-black'
                  }`}
                >
                  {src.label}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                searchPapers(topic, source);
              }}
              className="flex flex-col sm:flex-row items-center gap-2"
            >
              <div className="relative flex-1 w-full">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Search medical topic, e.g. ventricular hypertrophy, alveolar surfactant..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded border border-zinc-200 focus:outline-none focus:border-black transition-colors"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full sm:w-auto px-5 py-2 rounded bg-black text-white text-xs font-medium hover:bg-zinc-800 transition-colors shadow-sm disabled:opacity-50 flex items-center justify-center gap-1.5 shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{loading ? 'Searching Literature...' : 'Search Papers'}</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-zinc-400 font-medium text-[11px] mr-1 uppercase tracking-wider">
                Suggested:
              </span>
              {presetTopics.map((pt) => (
                <button
                  key={pt}
                  type="button"
                  onClick={() => {
                    setTopic(pt);
                    searchPapers(pt, source);
                  }}
                  className="text-[11px] px-2.5 py-1 rounded border border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-black hover:bg-white transition-colors capitalize font-medium"
                >
                  {pt}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded border border-zinc-300 bg-zinc-50 text-xs text-zinc-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-black shrink-0 mt-0.5" />
              <div>{error}</div>
            </div>
          )}

          <div className="space-y-4">
            {papers.map((p) => {
              const isExplaining = explainingId === p.id;
              const explanation = explanations[p.id];
              const isAbstractOpen = expandedAbstracts[p.id];

              return (
                <div
                  key={p.id}
                  className="bg-white rounded-lg border border-zinc-200 p-5 shadow-sm space-y-3"
                >
                  <div>
                    <div className="flex items-center gap-2 mb-1.5">
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-zinc-100 text-zinc-900 border border-zinc-300">
                        {formatSourceLabel(p.sourceBadge, p.pmid)}
                      </span>
                      {p.pmid && (
                        <span className="font-mono text-[10px] text-zinc-500">
                          ID: {p.pmid}
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-zinc-900 text-sm md:text-base leading-snug">
                      {p.title}
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-500 mt-1.5">
                      <span className="flex items-center gap-1">
                        <User className="w-3.5 h-3.5" />
                        <span className="truncate max-w-[200px]">{p.authorString || 'Authors'}</span>
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>{p.pubYear}</span>
                      </span>
                      <span>•</span>
                      <span className="font-medium text-zinc-700">{p.journalTitle}</span>
                      {p.isOpenAccess && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-zinc-100 text-zinc-800 border border-zinc-200">
                          Open Access
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-100">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleAbstract(p.id)}
                        className="flex items-center gap-1 text-xs font-semibold text-zinc-700 hover:text-black"
                      >
                        <span>{isAbstractOpen ? 'Hide Abstract' : 'View Full Abstract'}</span>
                        {isAbstractOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {p.fullTextUrl && (
                        <a
                          href={p.fullTextUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1 text-xs font-semibold text-zinc-900 underline hover:text-zinc-600"
                        >
                          <span>Read Original</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {onSendToTutor && (
                        <button
                          type="button"
                          onClick={() => onSendToTutor(p.abstractText, p.title)}
                          className="px-3 py-1.5 rounded bg-black hover:bg-zinc-800 text-white text-xs font-medium transition-colors shadow-sm"
                        >
                          Study in Clinical Tutor
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleExplainSimply(p)}
                        disabled={isExplaining}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-zinc-300 text-zinc-800 hover:border-black hover:bg-zinc-50 text-xs font-medium transition-colors disabled:opacity-50"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-zinc-900" />
                        <span>{isExplaining ? 'Explaining...' : 'Explain Simply'}</span>
                      </button>
                    </div>
                  </div>

                  {isAbstractOpen && (
                    <div className="p-3.5 rounded bg-zinc-50 border border-zinc-200 text-xs text-zinc-800 leading-relaxed font-sans">
                      <div className="font-bold text-[10px] text-zinc-500 uppercase tracking-wider mb-1">
                        Peer-Reviewed Scientific Abstract ({p.abstractText.length.toLocaleString()} chars):
                      </div>
                      {p.abstractText}
                    </div>
                  )}

                  {explanation && (
                    <div className="p-4 rounded border border-zinc-300 bg-zinc-50 text-xs text-zinc-900 space-y-2">
                      <div className="flex items-center gap-1.5 font-bold text-zinc-900 uppercase tracking-wider text-[11px]">
                        <Sparkles className="w-3.5 h-3.5 text-black" />
                        <span>Simplified Medical Breakdown</span>
                      </div>
                      <div className="whitespace-pre-line leading-relaxed">{explanation}</div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 2: PHARMACOLOGY & DRUG LABELS                            */}
      {/* ============================================================ */}
      {activeMode === 'pharmacology' && (
        <div className="space-y-5">
          <div className="border border-zinc-200 rounded-lg p-4 bg-white shadow-sm space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                searchDrug(drugQuery);
              }}
              className="flex flex-col sm:flex-row items-center gap-2"
            >
              <div className="relative flex-1 w-full">
                <Pill className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={drugQuery}
                  onChange={(e) => setDrugQuery(e.target.value)}
                  placeholder="Lookup generic or brand drug name, e.g. metformin, warfarin, epinephrine..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded border border-zinc-200 focus:outline-none focus:border-black transition-colors"
                />
              </div>
              <button
                type="submit"
                disabled={drugLoading}
                className="w-full sm:w-auto px-5 py-2 rounded bg-black text-white text-xs font-medium hover:bg-zinc-800 transition-colors shadow-sm disabled:opacity-50 shrink-0"
              >
                {drugLoading ? 'Loading Monograph...' : 'Lookup Pharmacology'}
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-zinc-400 font-medium text-[11px] mr-1 uppercase tracking-wider">
                Common Medications:
              </span>
              {presetDrugs.map((drug) => (
                <button
                  key={drug}
                  type="button"
                  onClick={() => {
                    setDrugQuery(drug);
                    searchDrug(drug);
                  }}
                  className="text-[11px] px-2.5 py-1 rounded border border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-black hover:bg-white transition-colors capitalize font-medium"
                >
                  {drug}
                </button>
              ))}
            </div>
          </div>

          {drugError && (
            <div className="p-3 rounded border border-zinc-300 bg-zinc-50 text-xs text-zinc-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-black shrink-0 mt-0.5" />
              <div>{drugError}</div>
            </div>
          )}

          {drugData && drugData.sourcesResponded > 0 && (
            <div className="bg-white rounded-lg border border-zinc-200 p-5 shadow-sm space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-zinc-100 pb-4">
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    Structured Clinical Pharmacology Monograph
                  </div>
                  <h2 className="text-lg sm:text-xl font-bold text-zinc-900 mt-0.5">
                    {drugData.genericName}
                  </h2>
                  {drugData.brandNames.length > 0 && (
                    <p className="text-xs text-zinc-600 mt-1">
                      Formulations / Brands: {drugData.brandNames.join(', ')}
                    </p>
                  )}
                  {drugData.pharmacologicClasses.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {drugData.pharmacologicClasses.map((cls) => (
                        <span
                          key={cls}
                          className="px-2 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-[11px] font-medium text-zinc-800"
                        >
                          {cls}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {onSendToTutor && drugData.tutorStudyNote && (
                  <button
                    type="button"
                    onClick={() =>
                      onSendToTutor(
                        drugData.tutorStudyNote,
                        `Pharmacology: ${drugData.genericName}`
                      )
                    }
                    className="px-3.5 py-2 rounded bg-black hover:bg-zinc-800 text-white text-xs font-medium transition-colors shadow-sm shrink-0"
                  >
                    Study in Clinical Tutor
                  </button>
                )}
              </div>

              {drugData.boxedWarning && (
                <div className="p-3.5 rounded border border-zinc-900 bg-zinc-50 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-900">
                    <ShieldAlert className="w-4 h-4" />
                    <span>Boxed Safety Warning</span>
                  </div>
                  <p className="text-xs text-zinc-800 leading-relaxed">{drugData.boxedWarning}</p>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {drugData.indications && (
                  <div className="p-3.5 rounded border border-zinc-200 bg-zinc-50/50 space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Indications &amp; Clinical Usage
                    </div>
                    <p className="text-xs text-zinc-800 leading-relaxed">{drugData.indications}</p>
                  </div>
                )}

                {drugData.mechanismOfAction && (
                  <div className="p-3.5 rounded border border-zinc-200 bg-zinc-50/50 space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Mechanism &amp; Pharmacodynamics
                    </div>
                    <p className="text-xs text-zinc-800 leading-relaxed">
                      {drugData.mechanismOfAction}
                    </p>
                  </div>
                )}

                {drugData.dosage && (
                  <div className="p-3.5 rounded border border-zinc-200 bg-zinc-50/50 space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Dosage &amp; Administration
                    </div>
                    <p className="text-xs text-zinc-800 leading-relaxed">{drugData.dosage}</p>
                  </div>
                )}

                {drugData.contraindications && (
                  <div className="p-3.5 rounded border border-zinc-200 bg-zinc-50/50 space-y-1">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                      Contraindications &amp; Reactions
                    </div>
                    <p className="text-xs text-zinc-800 leading-relaxed">
                      {drugData.contraindications}
                    </p>
                  </div>
                )}
              </div>

              {(drugData.concepts.length > 0 || drugData.packageLabels.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-zinc-100">
                  {drugData.concepts.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                        Normalized Clinical Formulations
                      </div>
                      <div className="space-y-1.5">
                        {drugData.concepts.slice(0, 5).map((c) => (
                          <div
                            key={`${c.rxcui}-${c.name}`}
                            className="p-2 rounded border border-zinc-200 text-xs flex items-start justify-between gap-2"
                          >
                            <span className="text-zinc-800">{c.name}</span>
                            <span className="font-mono text-[10px] text-zinc-500 shrink-0">
                              #{c.rxcui}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {drugData.packageLabels.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                        Approved Labeling Inserts
                      </div>
                      <div className="space-y-1.5">
                        {drugData.packageLabels.slice(0, 5).map((lbl) => (
                          <div
                            key={lbl.setId || lbl.title}
                            className="p-2 rounded border border-zinc-200 text-xs flex items-start justify-between gap-2"
                          >
                            <span className="text-zinc-800 font-medium">{lbl.title}</span>
                            {lbl.publishedDate && (
                              <span className="font-mono text-[10px] text-zinc-500 shrink-0">
                                {lbl.publishedDate}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 3: CONDITIONS, ICD-10-CM CODING & HUMAN GENETICS         */}
      {/* ============================================================ */}
      {activeMode === 'genetics' && (
        <div className="space-y-5">
          <div className="border border-zinc-200 rounded-lg p-4 bg-white shadow-sm space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                searchConditions(condQuery);
              }}
              className="flex flex-col sm:flex-row items-center gap-2"
            >
              <div className="relative flex-1 w-full">
                <Dna className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={condQuery}
                  onChange={(e) => setCondQuery(e.target.value)}
                  placeholder="Search medical condition or human gene, e.g. diabetes, BRCA1, TP53..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded border border-zinc-200 focus:outline-none focus:border-black transition-colors"
                />
              </div>
              <button
                type="submit"
                disabled={condLoading}
                className="w-full sm:w-auto px-5 py-2 rounded bg-black text-white text-xs font-medium hover:bg-zinc-800 transition-colors shadow-sm disabled:opacity-50 shrink-0"
              >
                {condLoading ? 'Searching Coding & Genes...' : 'Lookup Conditions & Genes'}
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-zinc-400 font-medium text-[11px] mr-1 uppercase tracking-wider">
                Suggested Queries:
              </span>
              {presetConditions.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setCondQuery(item);
                    searchConditions(item);
                  }}
                  className="text-[11px] px-2.5 py-1 rounded border border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-black hover:bg-white transition-colors font-medium"
                >
                  {item}
                </button>
              ))}
            </div>
          </div>

          {condError && (
            <div className="p-3 rounded border border-zinc-300 bg-zinc-50 text-xs text-zinc-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-black shrink-0 mt-0.5" />
              <div>{condError}</div>
            </div>
          )}

          {condData && condData.sourcesResponded > 0 && (
            <div className="space-y-4">
              {onSendToTutor && condData.tutorStudyNote && (
                <div className="flex items-center justify-between bg-white border border-zinc-200 rounded-lg p-4 shadow-sm">
                  <div>
                    <div className="text-xs font-bold text-zinc-900">
                      Clinical Coding &amp; Molecular Summary for &ldquo;{condData.query}&rdquo;
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {condData.conditions.length} clinical conditions • {condData.genes.length} human genes • {condData.proteinStructures.length} 3D macromolecular entries
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSendToTutor(
                        condData.tutorStudyNote,
                        `Condition & Genetics: ${condData.query}`
                      )
                    }
                    className="px-3.5 py-2 rounded bg-black hover:bg-zinc-800 text-white text-xs font-medium transition-colors shadow-sm shrink-0"
                  >
                    Study in Clinical Tutor
                  </button>
                </div>
              )}

              {condData.conditions.length > 0 && (
                <div className="bg-white rounded-lg border border-zinc-200 p-5 shadow-sm space-y-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    Clinical Condition Terminology &amp; ICD-10-CM Codes
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {condData.conditions.map((c) => (
                      <div
                        key={`${c.id}-${c.primaryName}`}
                        className="p-3 rounded border border-zinc-200 bg-zinc-50/40 space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold text-zinc-900">{c.primaryName}</span>
                          {c.icd10Codes.length > 0 && (
                            <span className="px-2 py-0.5 rounded bg-black text-white font-mono text-[10px] shrink-0">
                              {c.icd10Codes.join(', ')}
                            </span>
                          )}
                        </div>
                        {c.synonyms.length > 0 && (
                          <p className="text-[11px] text-zinc-500">
                            Synonyms: {c.synonyms.join(', ')}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {condData.genes.length > 0 && (
                <div className="bg-white rounded-lg border border-zinc-200 p-5 shadow-sm space-y-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    Human Gene Loci &amp; Functional Summaries
                  </div>
                  <div className="space-y-3">
                    {condData.genes.map((g) => (
                      <div
                        key={g.id}
                        className="p-3.5 rounded border border-zinc-200 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-zinc-900 text-white font-mono text-xs font-bold">
                            {g.symbol}
                          </span>
                          <span className="text-xs font-semibold text-zinc-900">{g.name}</span>
                          {g.chromosome && (
                            <span className="text-[11px] font-mono text-zinc-500">
                              {g.chromosome}
                            </span>
                          )}
                          {g.typeOfGene && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-zinc-200 text-zinc-600">
                              {g.typeOfGene}
                            </span>
                          )}
                        </div>
                        {g.summary && (
                          <p className="text-xs text-zinc-700 leading-relaxed">{g.summary}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {condData.proteinStructures.length > 0 && (
                <div className="bg-white rounded-lg border border-zinc-200 p-5 shadow-sm space-y-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    3D Macromolecular Structure Entries
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {condData.proteinStructures.map((ps) => (
                      <a
                        key={ps.pdbId}
                        href={ps.structureUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-zinc-200 hover:border-black text-xs font-mono font-semibold text-zinc-900 transition-colors"
                      >
                        <span>Structure {ps.pdbId}</span>
                        <ExternalLink className="w-3 h-3 text-zinc-500" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 4: GLOBAL & REGIONAL SURVEILLANCE                        */}
      {/* ============================================================ */}
      {activeMode === 'surveillance' && (
        <div className="space-y-5">
          <div className="border border-zinc-200 rounded-lg p-4 bg-white shadow-sm space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                fetchSurveillance(countryQuery);
              }}
              className="flex flex-col sm:flex-row items-center gap-2"
            >
              <div className="relative flex-1 w-full">
                <Activity className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={countryQuery}
                  onChange={(e) => setCountryQuery(e.target.value)}
                  placeholder="Enter country name or 'Global', e.g. India, USA, Japan..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded border border-zinc-200 focus:outline-none focus:border-black transition-colors"
                />
              </div>
              <button
                type="submit"
                disabled={epiLoading}
                className="w-full sm:w-auto px-5 py-2 rounded bg-black text-white text-xs font-medium hover:bg-zinc-800 transition-colors shadow-sm disabled:opacity-50 shrink-0"
              >
                {epiLoading ? 'Loading Metrics...' : 'Fetch Surveillance Data'}
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-zinc-400 font-medium text-[11px] mr-1 uppercase tracking-wider">
                Regions:
              </span>
              {presetRegions.map((region) => (
                <button
                  key={region}
                  type="button"
                  onClick={() => {
                    setCountryQuery(region);
                    fetchSurveillance(region);
                  }}
                  className="text-[11px] px-2.5 py-1 rounded border border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-black hover:bg-white transition-colors font-medium"
                >
                  {region}
                </button>
              ))}
            </div>
          </div>

          {epiError && (
            <div className="p-3 rounded border border-zinc-300 bg-zinc-50 text-xs text-zinc-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-black shrink-0 mt-0.5" />
              <div>{epiError}</div>
            </div>
          )}

          {epiData && (
            <div className="bg-white rounded-lg border border-zinc-200 p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3">
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    Epidemiological Surveillance Snapshot
                  </div>
                  <h2 className="text-lg font-bold text-zinc-900">{epiData.scopeLabel}</h2>
                </div>
                <span className="text-[11px] font-mono text-zinc-500">
                  Population: {epiData.population.toLocaleString()}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {[
                  { label: 'Cumulative Cases', value: epiData.cases.toLocaleString() },
                  { label: 'Active Cases', value: epiData.active.toLocaleString() },
                  { label: 'Recovered', value: epiData.recovered.toLocaleString() },
                  { label: 'Critical Care', value: epiData.critical.toLocaleString() },
                  { label: 'Cases / 1M Pop', value: epiData.casesPerOneMillion.toLocaleString() },
                  { label: 'Total Tests Logged', value: epiData.tests.toLocaleString() },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="p-3.5 rounded border border-zinc-200 bg-zinc-50/50 space-y-1"
                  >
                    <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      {stat.label}
                    </div>
                    <div className="text-base sm:text-lg font-bold font-mono text-zinc-900">
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
