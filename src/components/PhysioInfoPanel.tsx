import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookmarkPlus,
  BookOpen,
  ClipboardCheck,
  Compass,
  Dumbbell,
  Hand,
  HelpCircle,
  Loader2,
  Stethoscope,
  Zap,
} from 'lucide-react';
import type { AnatomyPartDef } from '../utils/anatomyData';
import {
  PhysioStructureEntry,
  findPhysioStructureForPart,
} from '../utils/physioDataLoader';

interface PhysioInfoPanelProps {
  part: AnatomyPartDef;
  onGenerateMCQs: (topic: string, material: string) => void;
  onAskTutor: (topic: string, material: string) => void;
  onSaveStudyCard: (entry: PhysioStructureEntry | null, part: AnatomyPartDef) => void;
  onOpenNeuroRoots: (highlightRoots: string[]) => void;
}

export const PhysioInfoPanel: React.FC<PhysioInfoPanelProps> = ({
  part,
  onGenerateMCQs,
  onAskTutor,
  onSaveStudyCard,
  onOpenNeuroRoots,
}) => {
  const [entry, setEntry] = useState<PhysioStructureEntry | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    findPhysioStructureForPart(part.id, part.name)
      .then((found) => {
        if (active) setEntry(found);
      })
      .catch(() => {
        if (active) setEntry(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [part.id, part.name]);

  const buildStudyContext = () => {
    if (!entry) {
      return `${part.name} (${part.latinName})\nSystem: ${part.layer}\n${part.description}\nClinical Pearl: ${part.highYieldFact}`;
    }
    return [
      `${entry.name} (${part.latinName}) — ${entry.region.replace('_', ' ')}`,
      `Origin: ${entry.origin}`,
      `Insertion: ${entry.insertion}`,
      `Innervation: ${entry.innervation}`,
      `Blood Supply: ${entry.bloodSupply}`,
      `Primary Action: ${entry.actions.primary}`,
      `Secondary Action: ${entry.actions.secondary}`,
      `Normal ROM: ${entry.romReference}`,
      `Palpation: ${entry.palpation}`,
      `Special Tests: ${entry.specialTests.map((t) => `${t.name}: ${t.purpose}`).join('; ')}`,
      `Injuries & Red Flags: ${entry.injuriesAndRedFlags.join('; ')}`,
      `Rehab Progression: Acute: ${entry.rehabProgression.acute} | Mobility: ${entry.rehabProgression.mobility} | Strengthening: ${entry.rehabProgression.strengthening}`,
    ].join('\n');
  };

  if (loading) {
    return (
      <div className="p-4 flex items-center justify-center gap-2 text-xs text-zinc-500">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        <span>Loading physiotherapy profile...</span>
      </div>
    );
  }

  return (
    <div className="space-y-3 text-xs">
      {/* Header */}
      <div className="border-b border-zinc-200 pb-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="w-2 h-2 rounded-full bg-sky-600 shrink-0" />
          <h4 className="font-extrabold text-zinc-900 text-sm leading-tight">
            {entry ? entry.name : part.name}
          </h4>
          {part.ta2Id && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-sky-100 text-sky-800 border border-sky-200">
              {part.ta2Id}
            </span>
          )}
        </div>
        <p className="text-[11px] italic text-zinc-500 font-serif mt-0.5">
          {part.latinName}
        </p>
        {entry && entry.linkedRoots.length > 0 && (
          <div className="flex items-center gap-1 flex-wrap mt-1.5">
            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider mr-0.5">
              Roots:
            </span>
            {entry.linkedRoots.map((root) => (
              <button
                key={root}
                type="button"
                onClick={() => onOpenNeuroRoots(entry.linkedRoots)}
                className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-violet-100 hover:bg-violet-200 text-violet-900 border border-violet-200 transition-colors cursor-pointer"
                title={`View ${root} dermatome, myotome & reflex`}
              >
                {root}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Rich Structured Physio Profile when matched in local lazy JSON */}
      {entry ? (
        <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
          {/* Origin & Insertion */}
          <div className="grid grid-cols-1 gap-1.5 bg-white border border-zinc-200 rounded-lg p-2.5">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 block">
                Origin / Proximal Anchor
              </span>
              <p className="text-[11px] text-zinc-800 leading-snug">{entry.origin}</p>
            </div>
            <div className="border-t border-zinc-100 pt-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 block">
                Insertion / Distal Anchor
              </span>
              <p className="text-[11px] text-zinc-800 leading-snug">{entry.insertion}</p>
            </div>
          </div>

          {/* Innervation & Blood Supply */}
          <div className="grid grid-cols-1 gap-1.5">
            <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-2">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-900 mb-0.5">
                <Zap className="w-3 h-3 text-amber-700" />
                <span>Innervation</span>
              </div>
              <p className="text-[11px] text-amber-950 font-medium leading-snug">{entry.innervation}</p>
            </div>
            <div className="bg-rose-50/70 border border-rose-200 rounded-lg p-2">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-rose-900 mb-0.5">
                <Activity className="w-3 h-3 text-rose-700" />
                <span>Blood Supply</span>
              </div>
              <p className="text-[11px] text-rose-950 font-medium leading-snug">{entry.bloodSupply}</p>
            </div>
          </div>

          {/* Primary & Secondary Actions + Agonist/Antagonist */}
          <div className="bg-white border border-zinc-200 rounded-lg p-2.5 space-y-1.5">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-700">
              <Compass className="w-3 h-3 text-sky-600" />
              <span>Actions &amp; Biomechanics</span>
            </div>
            <p className="text-[11px] text-zinc-900 leading-snug">
              <span className="font-bold">Primary:</span> {entry.actions.primary}
            </p>
            <p className="text-[11px] text-zinc-700 leading-snug">
              <span className="font-bold">Secondary:</span> {entry.actions.secondary}
            </p>
            {(entry.actions.agonists.length > 0 || entry.actions.antagonists.length > 0) && (
              <div className="text-[10px] text-zinc-600 pt-1 border-t border-zinc-100 space-y-0.5">
                {entry.actions.agonists.length > 0 && (
                  <div>
                    <span className="font-bold text-emerald-700">Agonists:</span>{' '}
                    {entry.actions.agonists.join(', ')}
                  </div>
                )}
                {entry.actions.antagonists.length > 0 && (
                  <div>
                    <span className="font-bold text-rose-700">Antagonists:</span>{' '}
                    {entry.actions.antagonists.join(', ')}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Normal ROM Reference */}
          <div className="bg-sky-50/70 border border-sky-200 rounded-lg p-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-900 block mb-0.5">
              Normal Joint ROM Reference
            </span>
            <p className="text-[11px] text-sky-950 font-medium leading-snug">{entry.romReference}</p>
          </div>

          {/* Palpation & Surface Landmarks */}
          <div className="bg-white border border-zinc-200 rounded-lg p-2.5">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-700 mb-0.5">
              <Hand className="w-3 h-3 text-zinc-700" />
              <span>Palpation &amp; Surface Landmarks</span>
            </div>
            <p className="text-[11px] text-zinc-700 leading-snug">{entry.palpation}</p>
          </div>

          {/* Common MSK Injuries & Red Flags */}
          <div className="bg-red-50/60 border border-red-200 rounded-lg p-2.5 space-y-1">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-red-900">
              <AlertTriangle className="w-3 h-3 text-red-700" />
              <span>Common MSK Injuries &amp; Red Flags</span>
            </div>
            <ul className="space-y-1 text-[11px] text-red-950 list-disc pl-4 leading-snug">
              {entry.injuriesAndRedFlags.map((item, idx) => (
                <li key={idx} className={item.toLowerCase().includes('red flag') ? 'font-semibold' : ''}>
                  {item}
                </li>
              ))}
            </ul>
          </div>

          {/* Orthopedic Special Tests */}
          {entry.specialTests.length > 0 && (
            <div className="bg-white border border-zinc-200 rounded-lg p-2.5 space-y-1.5">
              <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-700">
                <Stethoscope className="w-3 h-3 text-indigo-600" />
                <span>Orthopedic Special Tests</span>
              </div>
              <div className="space-y-1.5">
                {entry.specialTests.map((t, idx) => (
                  <div key={idx} className="text-[11px] bg-indigo-50/50 border border-indigo-100 rounded p-1.5">
                    <div className="font-bold text-indigo-950">{t.name}</div>
                    <div className="text-zinc-700 leading-snug">{t.purpose}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Rehab & Exercise Progression */}
          <div className="bg-emerald-50/60 border border-emerald-200 rounded-lg p-2.5 space-y-1.5">
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-emerald-900">
              <Dumbbell className="w-3 h-3 text-emerald-700" />
              <span>Rehab Progression (Acute → Strengthening)</span>
            </div>
            <div className="space-y-1 text-[11px] text-emerald-950 leading-snug">
              <div><span className="font-bold">1. Acute:</span> {entry.rehabProgression.acute}</div>
              <div><span className="font-bold">2. Mobility:</span> {entry.rehabProgression.mobility}</div>
              <div><span className="font-bold">3. Strength:</span> {entry.rehabProgression.strengthening}</div>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <p className="text-zinc-700 text-[11px] leading-relaxed">{part.description}</p>
          {part.highYieldFact && (
            <div className="bg-white p-2 rounded border border-zinc-200 text-[11px] text-zinc-800">
              <span className="font-bold text-black">Clinical Pearl: </span>
              {part.highYieldFact}
            </div>
          )}
          <div className="text-[10px] text-zinc-500 bg-zinc-100 rounded p-2 border border-zinc-200 flex items-start gap-1.5">
            <ClipboardCheck className="w-3.5 h-3.5 text-zinc-500 shrink-0 mt-0.5" />
            <span>
              Core TA2 metadata loaded. Save a custom Physio Study Card below or query the AI Tutor for detailed origin, insertion, and special tests.
            </span>
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div className="pt-2 border-t border-zinc-200 grid grid-cols-1 gap-1.5">
        <button
          type="button"
          onClick={() => onGenerateMCQs(entry ? entry.name : part.name, buildStudyContext())}
          className="w-full py-1.5 px-2.5 bg-black hover:bg-zinc-800 text-white rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          <span>Generate Physio MCQs</span>
        </button>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onSaveStudyCard(entry, part)}
            className="py-1.5 px-2 bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Save Card</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onAskTutor(
                `Explain the MSK physiotherapy assessment, biomechanics, and rehab for: ${entry ? entry.name : part.name}`,
                buildStudyContext()
              )
            }
            className="py-1.5 px-2 border border-zinc-300 hover:border-black text-zinc-800 hover:bg-zinc-100 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>AI Tutor</span>
          </button>
        </div>
      </div>
    </div>
  );
};
