import React from 'react';
import { AnatomyPartDef, AnatomySystem } from '../utils/anatomyData';
import {
  X,
  Sparkles,
  BookOpen,
  Activity,
  Zap,
  ShieldAlert,
  Cpu,
  ExternalLink,
  GitBranch,
  Layers,
  CheckCircle2,
} from 'lucide-react';

interface PartDossierProps {
  part: AnatomyPartDef | null;
  system: AnatomySystem;
  onClose: () => void;
  onAskTutor: (topic: string) => void;
  onPracticeMCQ: () => void;
  onFocusRelatedStructure?: (rawName: string) => void;
}

export const PartDossier: React.FC<PartDossierProps> = ({
  part,
  system,
  onClose,
  onAskTutor,
  onPracticeMCQ,
  onFocusRelatedStructure,
}) => {
  if (!part) return null;

  return (
    <div className="bg-white rounded-xl border border-zinc-200 shadow-md p-5 transition-all space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-zinc-100 pb-3">
        <div>
          <div className="flex flex-wrap items-center gap-1.5 mb-1">
            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-black text-white">
              {part.layer.replace('_', ' ')}
            </span>
            {part.isOfficialTA && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-semibold">
                <CheckCircle2 className="w-3 h-3" />
                <span>TA98</span>
              </span>
            )}
            {part.uberonId && (
              <span className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-700 text-[10px] font-mono">
                {part.uberonId}
              </span>
            )}
            {part.fmaId && (
              <span className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-700 text-[10px] font-mono">
                {part.fmaId}
              </span>
            )}
            <span className="text-xs text-zinc-500">{system.name}</span>
          </div>
          <h3 className="text-lg font-extrabold text-zinc-900 leading-tight">
            {part.name}
          </h3>
          <p className="text-xs italic text-zinc-500 font-serif">
            {part.latinName}
            {part.feneisCode ? ` • ${part.feneisCode}` : ''}
          </p>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded text-zinc-400 hover:text-black hover:bg-zinc-100 transition-colors"
          aria-label="Close dossier"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Function Description */}
      <div className="space-y-1.5">
        <h4 className="text-xs font-bold text-zinc-800 uppercase tracking-wider flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 text-black" />
          <span>Anatomical Overview</span>
        </h4>
        <p className="text-xs text-zinc-700 leading-relaxed">
          {part.description}
        </p>
        {part.wikipediaUrl && (
          <a
            href={part.wikipediaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-sky-900 underline underline-offset-2"
          >
            <span>Open Anatomical Reference</span>
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>

      {/* Extended Structured Sections (from Z-Anatomy GitHub Definitions) */}
      {part.sections && part.sections.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-600 flex items-center gap-1">
            <Layers className="w-3 h-3" />
            <span>Structured Reference Details</span>
          </div>
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {part.sections.slice(0, 4).map((sec, idx) => (
              <div
                key={idx}
                className="p-2 rounded bg-zinc-50 border border-zinc-200 text-[11px] text-zinc-700 leading-snug"
              >
                <span className="font-bold text-zinc-900">{sec.heading}: </span>
                <span>{sec.content}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Attachments / Anatomical Relations */}
      {part.attachments && (
        <div className="bg-zinc-50 border border-zinc-200 p-2.5 rounded text-xs">
          <div className="font-bold text-zinc-900 uppercase tracking-wider text-[10px] mb-1">
            Origin, Attachments &amp; Relations
          </div>
          <p className="text-zinc-700 text-[11px] leading-relaxed">{part.attachments}</p>
        </div>
      )}

      {/* Mechanical Role */}
      {part.mechanicalRole && (
        <div className="bg-zinc-50 border border-zinc-200 p-2.5 rounded text-xs">
          <div className="flex items-center gap-1.5 font-bold text-zinc-900 uppercase tracking-wider text-[10px] mb-1">
            <Cpu className="w-3.5 h-3.5 text-black" />
            <span>Biomechanical Kinematics</span>
          </div>
          <p className="text-zinc-700 text-[11px] leading-relaxed">{part.mechanicalRole}</p>
        </div>
      )}

      {/* Neurovascular & Clinical Supply Grid */}
      {(part.innervation || part.bloodSupply) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {part.innervation && (
            <div className="p-2.5 rounded border border-amber-200 bg-amber-50/50">
              <div className="flex items-center gap-1.5 font-bold text-amber-900 uppercase tracking-wider text-[10px] mb-0.5">
                <Zap className="w-3 h-3 text-amber-700" />
                <span>Innervation</span>
              </div>
              <p className="text-amber-950 font-medium text-[11px] leading-snug">{part.innervation}</p>
            </div>
          )}
          {part.bloodSupply && (
            <div className="p-2.5 rounded border border-rose-200 bg-rose-50/50">
              <div className="flex items-center gap-1.5 font-bold text-rose-900 uppercase tracking-wider text-[10px] mb-0.5">
                <Activity className="w-3 h-3 text-rose-700" />
                <span>Vascular Supply</span>
              </div>
              <p className="text-rose-950 font-medium text-[11px] leading-snug">{part.bloodSupply}</p>
            </div>
          )}
        </div>
      )}

      {/* Common Pathology */}
      {part.commonPathology && (
        <div className="p-2.5 rounded border border-red-200 bg-red-50/40 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-red-900 uppercase tracking-wider text-[10px] mb-0.5">
            <ShieldAlert className="w-3.5 h-3.5 text-red-700" />
            <span>Clinical Pathology</span>
          </div>
          <p className="text-red-950 font-medium text-[11px] leading-relaxed">{part.commonPathology}</p>
        </div>
      )}

      {/* USMLE High-Yield Fact + Backend Clinical Pearls */}
      <div className="p-3 rounded border border-zinc-200 bg-zinc-50 space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-900 uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5 text-black" />
          <span>High-Yield Clinical Synthesis</span>
        </div>
        <p className="text-xs text-zinc-800 font-medium leading-relaxed">
          {part.highYieldFact}
        </p>
        {part.clinicalPearls && part.clinicalPearls.length > 0 && (
          <ul className="space-y-1 pt-1 border-t border-zinc-200 text-[11px] text-zinc-700">
            {part.clinicalPearls.slice(0, 2).map((pearl, idx) => (
              <li key={idx} className="leading-snug">
                • {pearl}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Related 3D Structures */}
      {part.relatedStructures && part.relatedStructures.length > 0 && onFocusRelatedStructure && (
        <div className="space-y-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 flex items-center gap-1">
            <GitBranch className="w-3 h-3" />
            <span>Related 3D Structures (Click to Focus):</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {part.relatedStructures.map((rel) => (
              <button
                key={rel.rawName}
                type="button"
                onClick={() => onFocusRelatedStructure(rel.rawName)}
                className="px-2 py-1 rounded border border-zinc-200 bg-zinc-50 hover:bg-black hover:text-white text-[11px] font-medium transition-colors"
                title={rel.relation}
              >
                {rel.displayName}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Open-Source GitHub Repo Provenance Badges */}
      {part.githubSources && part.githubSources.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 text-[10px] text-zinc-500 font-mono">
          <span>Sources:</span>
          {part.githubSources.map((src) => (
            <span
              key={src}
              className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-700"
            >
              {src}
            </span>
          ))}
        </div>
      )}

      {/* Action Buttons: Solid Black */}
      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100">
        <button
          onClick={() =>
            onAskTutor(
              `Explain the clinical anatomy and mechanical function of the ${part.name} (${part.latinName})`
            )
          }
          className="flex-1 min-w-[140px] flex items-center justify-center gap-1.5 py-2 px-3 rounded bg-black hover:bg-zinc-800 text-white text-xs font-medium shadow-sm transition-colors"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Ask Clinical Tutor</span>
        </button>
        <button
          onClick={onPracticeMCQ}
          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded border border-zinc-300 hover:border-black text-zinc-800 hover:bg-zinc-50 text-xs font-medium transition-colors"
        >
          <span>Practice MCQs</span>
        </button>
      </div>
    </div>
  );
};
