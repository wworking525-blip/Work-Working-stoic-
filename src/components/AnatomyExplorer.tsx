import React, { useState, useRef, useEffect, useMemo, Suspense, lazy } from 'react';
import { loadSystemsMap, loadFemaleCatalog } from '../utils/anatomyAssetCache';
import { ANATOMICAL_SYSTEMS, AnatomySystem, AnatomyPartDef } from '../utils/anatomyData';
import { trackUserEvent } from '../utils/dataFlywheel';

import type {
  AnatomyCanvas3DHandle,
  AnatomicalLayerKey,
} from './AnatomyCanvas3D';

const AnatomyCanvas3D = lazy(() =>
  import('./AnatomyCanvas3D').then((m) => ({ default: m.AnatomyCanvas3D }))
);
import {
  BodySex,
  FemaleCatalogEntry,
  cleanFemaleMeshName,
  mapFemaleGroupToLayer,
} from '../utils/femaleAnatomyCatalog';
import {
  BookOpen,
  Box,
  RotateCw,
  Crosshair,
  Check,
  Activity,
  Tag,
  Search,
  X,
  User,
  Bone,
  Layers,
  Bookmark,
  Zap,
  Shield,
  Dumbbell,
  MapPin,
  Layers2,
} from 'lucide-react';
import {
  PHYSIO_REGIONS,
  PHYSIO_SYSTEM_FILTERS,
  PhysioRegionId,
  PhysioSystemFilter,
  mapSystemFilterToLayerSet,
} from '../utils/physioFilter';
import { PhysioStructureEntry } from '../utils/physioDataLoader';
import { PhysioInfoPanel } from './PhysioInfoPanel';
import { NeuroRootDrawer } from './NeuroRootDrawer';
import { PhysioCardDraft, PhysioStudyCardsModal } from './PhysioStudyCardsModal';
import { PhysioQuickQuiz } from './PhysioQuickQuiz';

function renderPhysioSystemIcon(id: PhysioSystemFilter) {
  switch (id) {
    case 'bones':
      return <Bone className="w-3.5 h-3.5 shrink-0" />;
    case 'muscles':
      return <Dumbbell className="w-3.5 h-3.5 shrink-0" />;
    case 'joints':
      return <Shield className="w-3.5 h-3.5 shrink-0" />;
    case 'nerves':
      return <Zap className="w-3.5 h-3.5 shrink-0" />;
    default:
      return <Layers className="w-3.5 h-3.5 shrink-0" />;
  }
}

interface StructureIndexItem {
  id: string;
  label: string;
  layer: AnatomicalLayerKey;
  layerLabel: string;
}

const SYSTEMS_JSON_TO_LAYER: Record<string, { layer: AnatomicalLayerKey; label: string }> = {
  muscular: { layer: 'muscles', label: 'Muscles' },
  skeletal: { layer: 'skeleton', label: 'Skeleton' },
  visceral: { layer: 'organs', label: 'Organs' },
  nervous: { layer: 'nervous', label: 'Nerves' },
  cardiovascular: { layer: 'circulatory', label: 'Vessels' },
  lymphatic: { layer: 'lymphatic', label: 'Lymphatic' },
  joints: { layer: 'joints', label: 'Joints' },
};

const LAYER_LABELS: Record<AnatomicalLayerKey, string> = {
  skin: 'Skin',
  muscles: 'Muscles',
  skeleton: 'Skeleton',
  organs: 'Organs',
  nervous: 'Nerves',
  circulatory: 'Vessels',
  lymphatic: 'Lymphatic',
  joints: 'Joints',
};

interface AnatomyExplorerProps {
  system?: AnatomySystem;
  onSelectSystem?: (system: AnatomySystem) => void;
  onSelectSystemForTutor: (system: AnatomySystem) => void;
  onSelectSystemForMCQ: (system: AnatomySystem) => void;
  onAskTutorWithTopic: (topic: string, material: string) => void;
  onPracticeMCQWithTopic?: (topic: string, material: string) => void;
  onGuestPartTapped?: (partName: string) => void;
  syncToCloud?: boolean;
}

export const AnatomyExplorer: React.FC<AnatomyExplorerProps> = ({
  system = ANATOMICAL_SYSTEMS[0],
  onSelectSystem,
  onSelectSystemForTutor,
  onSelectSystemForMCQ,
  onAskTutorWithTopic,
  onPracticeMCQWithTopic,
  onGuestPartTapped,
  syncToCloud = false,
}) => {
  const canvasRef = useRef<AnatomyCanvas3DHandle | null>(null);
  const infoPanelRef = useRef<HTMLDivElement | null>(null);

  const [bodySex, setBodySex] = useState<BodySex>(
    system?.id === 'female_reproductive' ? 'female' : 'male'
  );
  // Keep initial page load instant & 0 MB on phones: load WebGL + 3D models only on tap
  const [viewerStarted, setViewerStarted] = useState<boolean>(false);
  const [selectedPart, setSelectedPart] = useState<AnatomyPartDef | null>(null);
  const [isolatedPartId, setIsolatedPartId] = useState<string | null>(null);
  const [explodedProgress, setExplodedProgress] = useState<number>(0);
  const [superficialOpacity, setSuperficialOpacity] = useState<number>(1);
  const [peelSuperficial, setPeelSuperficial] = useState<boolean>(false);
  const [physioSystemFilter, setPhysioSystemFilter] = useState<PhysioSystemFilter>('all');
  const [regionFilter, setRegionFilter] = useState<PhysioRegionId>('all');
  const [renderMode, setRenderMode] = useState<'realistic' | 'xray' | 'wireframe'>('realistic');
  const [showPartLabels, setShowPartLabels] = useState<boolean>(true);
  const [neuroDrawerOpen, setNeuroDrawerOpen] = useState<boolean>(false);
  const [highlightRoots, setHighlightRoots] = useState<string[]>([]);
  const [studyCardsOpen, setStudyCardsOpen] = useState<boolean>(false);
  const [cardDraft, setCardDraft] = useState<PhysioCardDraft | null>(null);
  const [quickQuizOpen, setQuickQuizOpen] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Tap "Open Interactive 3D Body" to load only the layers you need.'
  );
  const [structureQuery, setStructureQuery] = useState<string>('');
  const [structureLayerFilter, setStructureLayerFilter] = useState<'all' | AnatomicalLayerKey>('all');
  const [maleStructures, setMaleStructures] = useState<StructureIndexItem[]>([]);
  const [femaleStructures, setFemaleStructures] = useState<StructureIndexItem[]>([]);

  // Load searchable structure index only after the user opens the 3D viewer (shared cache avoids double fetch)
  useEffect(() => {
    if (!viewerStarted) return;
    let active = true;

    loadSystemsMap()
      .then((data) => {
        if (!active || !data || typeof data !== 'object') return;
        const items: StructureIndexItem[] = [];
        for (const [sysKey, list] of Object.entries(data)) {
          const mapping = SYSTEMS_JSON_TO_LAYER[sysKey];
          if (!mapping || !Array.isArray(list)) continue;
          for (const rawName of list) {
            if (!rawName || /^[\s?]+(x(\.[lr])?)?$/i.test(rawName.trim()) || /^\?/.test(rawName.trim())) {
              continue;
            }
            const label = rawName
              .replace(/^\(|\)$/g, '')
              .replace(/\.l$/i, ' (Left)')
              .replace(/\.r$/i, ' (Right)')
              .replace(/[_]+/g, ' ')
              .trim();
            if (!label || /^\?/.test(label)) continue;
            items.push({
              id: rawName,
              label,
              layer: mapping.layer,
              layerLabel: mapping.label,
            });
          }
        }
        items.sort((a, b) => a.label.localeCompare(b.label));
        setMaleStructures(items);
      })
      .catch(() => {});

    loadFemaleCatalog()
      .then((cat) => {
        if (!active || !Array.isArray(cat)) return;
        const catMap = new Map(cat.map((c) => [c.key, c]));
        const items: StructureIndexItem[] = cat
          .filter((c) => c.sex !== 'male')
          .map((c) => {
            const layer = mapFemaleGroupToLayer(c.system, c.key);
            return {
              id: c.key,
              label: cleanFemaleMeshName(c.key, catMap),
              layer,
              layerLabel: LAYER_LABELS[layer],
            };
          })
          .sort((a, b) => a.label.localeCompare(b.label));
        setFemaleStructures(items);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [viewerStarted]);

  const filteredStructures = useMemo(() => {
    const source = bodySex === 'female' ? femaleStructures : maleStructures;
    const q = structureQuery.trim().toLowerCase();
    return source
      .filter((item) => {
        if (structureLayerFilter !== 'all' && item.layer !== structureLayerFilter) {
          return false;
        }
        if (!q) return true;
        return (
          item.label.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q) ||
          item.layerLabel.toLowerCase().includes(q)
        );
      })
      .slice(0, 60);
  }, [bodySex, femaleStructures, maleStructures, structureQuery, structureLayerFilter]);

  const handlePickStructureFromIndex = (item: StructureIndexItem) => {
    setIsolatedPartId(null);
    setActiveLayers((prev) => (prev[item.layer] ? prev : { ...prev, [item.layer]: true }));
    canvasRef.current?.focusStructure(item.id, item.layer);
    onGuestPartTapped?.(item.label);
  };

  // Track 3D Anatomy exploration into the Algorithmic Data Flywheel
  useEffect(() => {
    if (system?.id) {
      trackUserEvent({
        userId: 'student',
        category: 'anatomy_3d',
        action: 'view',
        systemId: system.id,
        topicTitle: system.name,
        implicitSignal: {
          dwellMs: 4000,
          interactionDepth: 1,
        },
      });
    }
  }, [system?.id]);

  // Default to lighter Skeleton + Joints on phones (2.6 MB vs 10.6 MB) so 3D opens fast without stalling;
  // users can tap Muscles, Nerves, or All MSK anytime to load more layers one at a time.
  const [activeLayers, setActiveLayers] = useState<Record<AnatomicalLayerKey, boolean>>(() => {
    const isPhone = typeof window !== 'undefined' && window.innerWidth < 768;
    return {
      skin: false,
      muscles: !isPhone,
      skeleton: true,
      organs: false,
      nervous: !isPhone,
      circulatory: false,
      lymphatic: false,
      joints: true,
    };
  });

  // Auto-align body model when user navigates into female/male reproductive systems externally
  useEffect(() => {
    if (system?.id === 'female_reproductive' && bodySex !== 'female') {
      setBodySex('female');
      setSelectedPart(null);
      setIsolatedPartId(null);
      setActiveLayers({
        skin: true,
        muscles: false,
        skeleton: true,
        organs: true,
        nervous: false,
        circulatory: false,
        lymphatic: false,
        joints: false,
      });
    } else if (system?.id === 'male_reproductive' && bodySex !== 'male') {
      setBodySex('male');
      setSelectedPart(null);
      setIsolatedPartId(null);
    }
  }, [system?.id]);

  const handleSelectBodySex = (nextSex: BodySex) => {
    if (nextSex === bodySex) return;
    setBodySex(nextSex);
    setSelectedPart(null);
    setIsolatedPartId(null);
    setExplodedProgress(0);
    if (nextSex === 'female') {
      setActiveLayers({
        skin: true,
        muscles: false,
        skeleton: true,
        organs: true,
        nervous: true,
        circulatory: true,
        lymphatic: false,
        joints: true,
      });
    } else {
      setActiveLayers({
        skin: false,
        muscles: true,
        skeleton: false,
        organs: true,
        nervous: true,
        circulatory: true,
        lymphatic: false,
        joints: false,
      });
    }
    canvasRef.current?.resetView();
  };

  const toggleLayer = (layerKey: AnatomicalLayerKey) => {
    setActiveLayers((prev) => ({
      ...prev,
      [layerKey]: !prev[layerKey],
    }));
  };

  const handleSetRenderMode = (mode: 'realistic' | 'xray' | 'wireframe') => {
    setRenderMode(mode);
    if (mode === 'xray') {
      // Automatically ensure skeletal system is active for authentic medical fluoroscopy / radiograph experience
      setActiveLayers((prev) => {
        if (!prev.skeleton) {
          return { ...prev, skeleton: true };
        }
        return prev;
      });
      setStatusMessage('X-Ray mode active: Fluoroscopic radiopacity shader enabled at 60 FPS.');
    } else if (mode === 'wireframe') {
      setStatusMessage('Wireframe mode active: High-precision anatomical polygon topology.');
    } else {
      setStatusMessage('Realistic mode active: Photorealistic medical PBR rendering.');
    }
  };

  const handleShowCompleteBody = () => {
    setPhysioSystemFilter('all');
    setRegionFilter('all');
    setPeelSuperficial(false);
    setSuperficialOpacity(1);
    setActiveLayers({
      skin: false,
      muscles: true,
      skeleton: true,
      organs: false,
      nervous: true,
      circulatory: false,
      lymphatic: false,
      joints: true,
    });
    setIsolatedPartId(null);
    setExplodedProgress(0);
    canvasRef.current?.unhideAll();
    canvasRef.current?.resetView();
  };

  const handleSelectPhysioSystem = (filter: PhysioSystemFilter) => {
    setPhysioSystemFilter(filter);
    setPeelSuperficial(false);
    setIsolatedPartId(null);
    setActiveLayers(mapSystemFilterToLayerSet(filter));
    if (filter === 'bones') setStructureLayerFilter('skeleton');
    else if (filter === 'muscles') setStructureLayerFilter('muscles');
    else if (filter === 'joints') setStructureLayerFilter('joints');
    else if (filter === 'nerves') setStructureLayerFilter('nervous');
    else setStructureLayerFilter('all');
  };

  const handleSelectRegion = (region: PhysioRegionId) => {
    setRegionFilter(region);
    setIsolatedPartId(null);
    canvasRef.current?.focusRegion(region);
  };

  const handleOpenDetails = () => {
    infoPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleSaveStudyCard = (entry: PhysioStructureEntry | null, part: AnatomyPartDef) => {
    setCardDraft({
      structureId: part.id,
      structureName: entry ? entry.name : part.name,
      region: entry ? entry.region : regionFilter !== 'all' ? regionFilter : 'general',
      origin: entry?.origin,
      insertion: entry?.insertion,
      nerve: entry?.innervation,
      action: entry?.actions.primary,
      specialTest: entry?.specialTests[0]?.name,
      notes: entry ? entry.palpation : part.highYieldFact,
    });
    setStudyCardsOpen(true);
  };

  const handleOpenNeuroRoots = (roots: string[]) => {
    setHighlightRoots(roots);
    setNeuroDrawerOpen(true);
  };

  const handleIsolateSelected = () => {
    if (selectedPart) {
      setIsolatedPartId(selectedPart.id);
    }
  };

  const handleShowAllStructures = () => {
    setIsolatedPartId(null);
    canvasRef.current?.showAllStructures();
  };

  return (
    <div className="space-y-3 sm:space-y-4 max-w-7xl mx-auto">
      {/* Top Header Card: Compact on phones so the 3D viewer CTA sits above the fold */}
      <div className="border border-zinc-200 rounded-xl p-3 sm:p-4 bg-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-black text-white text-[10px] sm:text-[11px] font-mono uppercase tracking-wider">
            <Box className="w-3.5 h-3.5" />
            <span>Physiotherapy 3D Atlas</span>
          </div>
          <h1 className="text-lg sm:text-2xl font-extrabold tracking-tight text-zinc-900 leading-tight">
            Interactive 3D Physiotherapy Atlas
          </h1>
          <p className="hidden sm:block text-xs text-zinc-600 max-w-2xl leading-relaxed">
            Musculoskeletal &amp; neuromuscular layers, exploded disassembly, muscle peeling, special tests, and C4–S2 dermatomes.
          </p>
        </div>

        {/* Global Quick Action Buttons + Male / Female Body Switcher */}
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div
            role="radiogroup"
            aria-label="Anatomical Body Model"
            className="inline-flex items-center p-0.5 rounded-lg bg-zinc-100 border border-zinc-200 text-xs font-semibold"
          >
            <button
              type="button"
              role="radio"
              aria-checked={bodySex === 'male'}
              onClick={() => handleSelectBodySex('male')}
              className={`px-3 py-1.5 min-h-[36px] rounded-md flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                bodySex === 'male'
                  ? 'bg-black text-white shadow-xs'
                  : 'text-zinc-600 hover:text-black'
              }`}
              title="Adult Male Whole Body (Z-Anatomy)"
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span>Male</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={bodySex === 'female'}
              onClick={() => handleSelectBodySex('female')}
              className={`px-3 py-1.5 min-h-[36px] rounded-md flex items-center gap-1 transition-all cursor-pointer whitespace-nowrap ${
                bodySex === 'female'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-zinc-600 hover:text-black'
              }`}
              title="Adult Female Whole Body (Human Reference Atlas + BodyParts3D)"
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span>Female</span>
            </button>
          </div>

          {selectedPart ? (
            <button
              onClick={() =>
                onAskTutorWithTopic(
                  `Explain the clinical anatomy, biomechanics, and pathology of: ${selectedPart.name}`,
                  `${selectedPart.name} (${selectedPart.latinName})\nSystem: ${selectedPart.layer}\nClinical Role: ${selectedPart.description}\nUSMLE Pearl: ${selectedPart.highYieldFact}`
                )
              }
              className="px-3 py-2 min-h-[36px] rounded-lg bg-black hover:bg-zinc-800 text-white font-medium text-xs flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate max-w-[180px] sm:max-w-none">Ask AI: {selectedPart.name}</span>
            </button>
          ) : (
            <button
              onClick={() =>
                onAskTutorWithTopic(
                  'Explain the systemic anatomical relationships between the skeletal, muscular, and visceral organ systems',
                  'Systemic Human Anatomy:\n- Skeletal framework supports viscera and muscular insertions\n- Circulatory and nervous trees coordinate metabolic function\n- Visceral organs fit within the thoracic cage and abdominopelvic cavity'
                )
              }
              className="px-3 py-2 min-h-[36px] rounded-lg bg-black hover:bg-zinc-800 text-white font-medium text-xs flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>AI Tutor</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setHighlightRoots([]);
              setNeuroDrawerOpen(true);
            }}
            className="px-3 py-2 min-h-[36px] rounded-lg border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-900 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            title="C4–S2 Dermatomes, Myotomes & Reflexes Quick-Lookup"
          >
            <Zap className="w-3.5 h-3.5 text-violet-700 shrink-0" />
            <span>C4–S2</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCardDraft(null);
              setStudyCardsOpen(true);
            }}
            className="px-3 py-2 min-h-[36px] rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            title="CozyNotes-style Physio Study Cards"
          >
            <Bookmark className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span>Cards</span>
          </button>

          <button
            type="button"
            onClick={() => setQuickQuizOpen(true)}
            className="px-3 py-2 min-h-[36px] rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-sm cursor-pointer whitespace-nowrap"
            title="Offline Muscle-Action & Special-Test Rapid-Fire Quiz"
          >
            <Activity className="w-3.5 h-3.5 shrink-0" />
            <span>Quiz</span>
          </button>

          <button
            onClick={handleShowCompleteBody}
            className="px-3 py-2 min-h-[36px] rounded-lg border border-zinc-300 hover:border-black text-zinc-900 hover:bg-zinc-50 font-medium text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCw className="w-3.5 h-3.5 text-black shrink-0" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* Physiotherapy System & Clinical Region Filter Strip (single-row swipe on phones so 3D stays above the fold) */}
      <div className="bg-white border border-zinc-200 rounded-xl p-2.5 sm:p-3 shadow-xs space-y-2 text-xs">
        <div className="flex sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
          <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider shrink-0 mr-0.5 flex items-center gap-1">
            <Layers className="w-3 h-3" />
            <span>System:</span>
          </span>
          {PHYSIO_SYSTEM_FILTERS.map((sf) => {
            const isActive = physioSystemFilter === sf.id;
            return (
              <button
                key={sf.id}
                type="button"
                onClick={() => handleSelectPhysioSystem(sf.id)}
                className={`px-3 py-1.5 min-h-[36px] rounded-lg font-semibold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-black text-white shadow-xs'
                    : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700'
                }`}
              >
                {renderPhysioSystemIcon(sf.id)}
                <span>{sf.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex sm:flex-wrap items-center gap-1.5 pt-2 border-t border-zinc-100 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
          <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider shrink-0 mr-0.5 flex items-center gap-1">
            <MapPin className="w-3 h-3" />
            <span>Region:</span>
          </span>
          {PHYSIO_REGIONS.map((reg) => {
            const isActive = regionFilter === reg.id;
            return (
              <button
                key={reg.id}
                type="button"
                onClick={() => handleSelectRegion(reg.id)}
                className={`px-3 py-1.5 min-h-[36px] rounded-full font-semibold transition-all shrink-0 cursor-pointer border whitespace-nowrap ${
                  isActive
                    ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                    : 'bg-zinc-50 hover:bg-sky-50 text-zinc-700 border-zinc-200 hover:border-sky-300'
                }`}
              >
                {reg.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Container: 3D Viewer + Sidebar Matching User HTML Reference */}
      <div className="flex flex-col lg:flex-row gap-4 items-stretch">
        {/* 3D Viewer Canvas (lazy-loaded on tap so phones stay fast & never freeze) */}
        <div className="flex-1 min-w-0">
          {viewerStarted ? (
            <Suspense
              fallback={
                <div className="w-full h-[360px] sm:h-[480px] md:h-[600px] rounded-xl bg-[#080d16] border border-zinc-300 flex flex-col items-center justify-center gap-3 text-white p-6 text-center">
                  <div className="w-8 h-8 rounded-full border-2 border-zinc-600 border-t-white animate-spin" />
                  <div className="text-sm font-bold">Loading 3D Body Viewer...</div>
                  <p className="text-xs text-zinc-400 max-w-xs">
                    Only the layers you need are loaded to keep your device smooth.
                  </p>
                </div>
              }
            >
              <AnatomyCanvas3D
                ref={canvasRef}
                system={system}
                bodySex={bodySex}
                onSelectPart={(part) => {
                  setSelectedPart(part);
                  if (part?.name) {
                    onGuestPartTapped?.(part.name);
                  }
                }}
                selectedPart={selectedPart}
                explodedProgress={explodedProgress}
                onExplodedProgressChange={setExplodedProgress}
                activeLayers={activeLayers}
                renderMode={renderMode}
                onStatusUpdate={setStatusMessage}
                isolatedPartId={isolatedPartId}
                onIsolatePart={setIsolatedPartId}
                showPartLabels={showPartLabels}
                onTogglePartLabels={setShowPartLabels}
                superficialOpacity={superficialOpacity}
                peelSuperficial={peelSuperficial}
                regionFilter={regionFilter}
                onOpenDetails={handleOpenDetails}
              />
            </Suspense>
          ) : (
            <div className="w-full h-[300px] sm:h-[460px] md:h-[540px] rounded-xl bg-[#0b1220] border border-zinc-300 flex flex-col items-center justify-center gap-3 sm:gap-4 p-5 sm:p-6 text-center text-white">
              <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center">
                <Box className="w-6 h-6 sm:w-7 sm:h-7 text-sky-400" />
              </div>
              <div className="space-y-1.5 max-w-sm">
                <h2 className="text-base sm:text-lg font-extrabold tracking-tight">
                  Interactive 3D Body Atlas
                </h2>
                <p className="text-xs text-zinc-300 leading-relaxed">
                  Paused on startup so the app opens fast and saves mobile data. Tap below to explore bones, muscles, joints, and nerves in 3D.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setViewerStarted(true);
                }}
                className="px-5 py-3 min-h-[44px] rounded-xl bg-white hover:bg-sky-100 text-zinc-950 font-bold text-sm flex items-center gap-2 transition-colors shadow-sm cursor-pointer"
              >
                <Box className="w-4 h-4" />
                <span>Open Interactive 3D Body</span>
              </button>
              <p className="text-[11px] text-zinc-400">
                Starts light on phones (Skeleton &amp; Joints first). Tap any layer to add more.
              </p>
            </div>
          )}
        </div>

        {/* Sidebar Matching User's Exact Layout & Sections */}
        <aside
          id="sidebar"
          className="w-full lg:w-[320px] bg-white border border-zinc-200 rounded-xl p-4 shadow-sm space-y-4 shrink-0 flex flex-col justify-between"
        >
          <div className="space-y-4">
            {/* Title & Subtitle */}
            <div className="border-b border-zinc-100 pb-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-extrabold text-zinc-900">Human Anatomy 3D</h2>
                  <p className="text-xs text-zinc-500">
                    {bodySex === 'female'
                      ? 'Female Atlas · HRA + BodyParts3D'
                      : 'Male Atlas · Z-Anatomy'}
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                    bodySex === 'female'
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-zinc-100 text-zinc-800 border-zinc-200'
                  }`}
                >
                  {bodySex === 'female' ? 'Female' : 'Male'}
                </span>
              </div>
            </div>

            {/* Searchable Muscle & Structure Picker */}
            <div className="section space-y-2 border-b border-zinc-100 pb-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-zinc-700 uppercase tracking-wider">
                  Structure Finder
                </h3>
                <span className="text-[10px] font-mono text-zinc-400">
                  {(bodySex === 'female' ? femaleStructures : maleStructures).length} parts
                </span>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={structureQuery}
                  onChange={(e) => setStructureQuery(e.target.value)}
                  placeholder="Search muscle, bone, organ..."
                  className="w-full pl-9 pr-8 py-2.5 sm:py-2 text-sm sm:text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-black focus:bg-white transition-colors"
                />
                {structureQuery && (
                  <button
                    type="button"
                    onClick={() => setStructureQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-black cursor-pointer"
                    aria-label="Clear structure search"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-semibold">
                {(
                  [
                    ['all', 'All'],
                    ['muscles', 'Muscles'],
                    ['skeleton', 'Skeleton'],
                    ['organs', 'Organs'],
                    ['circulatory', 'Vessels'],
                    ['nervous', 'Nerves'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStructureLayerFilter(key)}
                    className={`px-2.5 py-1.5 min-h-[36px] rounded-lg transition-colors cursor-pointer ${
                      structureLayerFilter === key
                        ? 'bg-black text-white'
                        : 'bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="max-h-40 overflow-y-auto border border-zinc-200 rounded-lg divide-y divide-zinc-100 bg-zinc-50/60">
                {filteredStructures.length > 0 ? (
                  filteredStructures.map((item) => {
                    const isPicked =
                      selectedPart &&
                      (selectedPart.id === item.id || selectedPart.name === item.label);
                    return (
                      <button
                        key={`${item.layer}-${item.id}`}
                        type="button"
                        onClick={() => handlePickStructureFromIndex(item)}
                        className={`w-full px-2.5 py-2 min-h-[36px] text-left text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isPicked
                            ? 'bg-black text-white font-semibold'
                            : 'hover:bg-zinc-100 text-zinc-800'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        <span
                          className={`text-[9px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                            isPicked
                              ? 'bg-white/20 text-white'
                              : 'bg-zinc-200/80 text-zinc-600'
                          }`}
                        >
                          {item.layerLabel}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="p-2.5 text-[11px] text-zinc-400 italic text-center">
                    No matching structures found.
                  </div>
                )}
              </div>
            </div>

            {/* Anatomical Systems Layer Checkboxes */}
            <div className="section space-y-2.5">
              <div className="flex flex-col gap-2">
                <h3 className="text-xs font-bold text-zinc-700 uppercase tracking-wider">
                  Anatomical Systems
                </h3>
                <div className="grid grid-cols-4 gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveLayers({
                        skin: false,
                        muscles: false,
                        skeleton: true,
                        organs: false,
                        nervous: false,
                        circulatory: false,
                        lymphatic: false,
                        joints: true,
                      })
                    }
                    className="text-zinc-800 hover:text-black font-bold px-2 py-1.5 min-h-[34px] rounded-lg bg-zinc-100 hover:bg-zinc-200 border border-zinc-200 whitespace-nowrap cursor-pointer"
                    title="Isolate complete skeletal system and articulatory joints"
                  >
                    Skeleton
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveLayers({
                        skin: bodySex === 'female',
                        muscles: true,
                        skeleton: false,
                        organs: true,
                        nervous: true,
                        circulatory: true,
                        lymphatic: false,
                        joints: false,
                      })
                    }
                    className="text-zinc-700 hover:text-black font-semibold px-2 py-1.5 min-h-[34px] rounded-lg bg-zinc-50 hover:bg-zinc-200 border border-zinc-200 whitespace-nowrap cursor-pointer"
                    title="Display muscular, visceral organ, and neurovascular systems"
                  >
                    Body
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveLayers({
                        skin: bodySex === 'female',
                        muscles: true,
                        skeleton: true,
                        organs: true,
                        nervous: true,
                        circulatory: true,
                        lymphatic: true,
                        joints: true,
                      })
                    }
                    className="text-zinc-600 hover:text-black font-semibold px-2 py-1.5 min-h-[34px] rounded-lg bg-zinc-50 hover:bg-zinc-200 border border-zinc-200 whitespace-nowrap cursor-pointer"
                  >
                    All On
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveLayers({
                        skin: false,
                        muscles: false,
                        skeleton: false,
                        organs: false,
                        nervous: false,
                        circulatory: false,
                        lymphatic: false,
                        joints: false,
                      })
                    }
                    className="text-zinc-600 hover:text-black font-semibold px-2 py-1.5 min-h-[34px] rounded-lg bg-zinc-50 hover:bg-zinc-200 border border-zinc-200 whitespace-nowrap cursor-pointer"
                  >
                    All Off
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                {bodySex === 'female' && (
                  <label className="flex items-center justify-between gap-2.5 p-2 bg-rose-50/70 hover:bg-rose-50 border border-rose-200 rounded-lg cursor-pointer text-xs font-medium text-rose-950 transition-colors">
                    <span className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={activeLayers.skin}
                        onChange={() => toggleLayer('skin')}
                        className="w-4 h-4 accent-rose-600 rounded"
                      />
                      <span>Body Surface (Skin)</span>
                    </span>
                    <span className="text-[10px] font-mono text-rose-600">Shell</span>
                  </label>
                )}

                <label className="flex items-center gap-2.5 p-2 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 rounded-lg cursor-pointer text-xs font-medium text-zinc-800 transition-colors">
                  <input
                    type="checkbox"
                    checked={activeLayers.muscles}
                    onChange={() => toggleLayer('muscles')}
                    className="w-4 h-4 accent-black rounded"
                  />
                  <span>Muscular System</span>
                </label>

                <label className="flex items-center gap-2.5 p-2 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 rounded-lg cursor-pointer text-xs font-medium text-zinc-800 transition-colors">
                  <input
                    type="checkbox"
                    checked={activeLayers.skeleton}
                    onChange={() => toggleLayer('skeleton')}
                    className="w-4 h-4 accent-black rounded"
                  />
                  <span>Skeletal System</span>
                </label>

                <label className="flex items-center gap-2.5 p-2 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 rounded-lg cursor-pointer text-xs font-medium text-zinc-800 transition-colors">
                  <input
                    type="checkbox"
                    checked={activeLayers.organs}
                    onChange={() => toggleLayer('organs')}
                    className="w-4 h-4 accent-black rounded"
                  />
                  <span>Internal Organs</span>
                </label>

                <label className="flex items-center gap-2.5 p-2 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 rounded-lg cursor-pointer text-xs font-medium text-zinc-800 transition-colors">
                  <input
                    type="checkbox"
                    checked={activeLayers.nervous}
                    onChange={() => toggleLayer('nervous')}
                    className="w-4 h-4 accent-black rounded"
                  />
                  <span>Nervous System</span>
                </label>

                <label className="flex items-center gap-2.5 p-2 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 rounded-lg cursor-pointer text-xs font-medium text-zinc-800 transition-colors">
                  <input
                    type="checkbox"
                    checked={activeLayers.circulatory}
                    onChange={() => toggleLayer('circulatory')}
                    className="w-4 h-4 accent-black rounded"
                  />
                  <span>Circulatory System</span>
                </label>

                <label className="flex items-center gap-2.5 p-2 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 rounded-lg cursor-pointer text-xs font-medium text-zinc-800 transition-colors">
                  <input
                    type="checkbox"
                    checked={activeLayers.lymphatic}
                    onChange={() => toggleLayer('lymphatic')}
                    className="w-4 h-4 accent-black rounded"
                  />
                  <span>Lymphatic System</span>
                </label>

                <label className="flex items-center gap-2.5 p-2 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 rounded-lg cursor-pointer text-xs font-medium text-zinc-800 transition-colors">
                  <input
                    type="checkbox"
                    checked={activeLayers.joints}
                    onChange={() => toggleLayer('joints')}
                    className="w-4 h-4 accent-black rounded"
                  />
                  <span>Joints &amp; Ligaments</span>
                </label>
              </div>
            </div>

            {/* Model Controls */}
            <div className="section space-y-2 border-t border-zinc-100 pt-3">
              <h3 className="text-xs font-bold text-zinc-700 uppercase tracking-wider">
                Model Controls
              </h3>

              <div className="grid grid-cols-1 gap-1.5">
                <button
                  onClick={handleShowCompleteBody}
                  className="w-full py-2 px-3 bg-black hover:bg-zinc-800 text-white rounded-lg text-xs font-semibold transition-colors shadow-sm"
                >
                  Show Complete Human Body
                </button>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={handleIsolateSelected}
                    disabled={!selectedPart}
                    className="py-2.5 px-2.5 min-h-[38px] border border-zinc-300 hover:border-black text-zinc-800 disabled:opacity-40 disabled:pointer-events-none hover:bg-zinc-50 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Isolate Selected
                  </button>

                  <button
                    onClick={handleShowAllStructures}
                    className="py-2.5 px-2.5 min-h-[38px] border border-zinc-300 hover:border-black text-zinc-800 hover:bg-zinc-50 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Show All Structures
                  </button>
                </div>

                {/* 3D Part Names & Labels Visibility Toggle */}
                <button
                  onClick={() => setShowPartLabels(!showPartLabels)}
                  className={`w-full py-2.5 px-3 min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-between border transition-all cursor-pointer ${
                    showPartLabels
                      ? 'bg-sky-50 border-sky-300 text-sky-900 font-bold shadow-xs'
                      : 'bg-zinc-50 border-zinc-200 text-zinc-600 hover:bg-zinc-100'
                  }`}
                  title="Toggle 3D Anatomical Part Names & Labels (Keyboard shortcut: L)"
                >
                  <div className="flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-sky-600" />
                    <span>3D Part Names &amp; Labels</span>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                      showPartLabels ? 'bg-sky-600 text-white' : 'bg-zinc-200 text-zinc-600'
                    }`}
                  >
                    {showPartLabels ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>

              {/* Exploded Separation Slider */}
              <div className="space-y-1 pt-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-zinc-700">
                  <span>Exploded View (Spread Apart):</span>
                  <span className="font-mono bg-zinc-100 px-1.5 py-0.5 rounded border border-zinc-200">
                    {Math.round(explodedProgress * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={explodedProgress}
                  onChange={(e) => setExplodedProgress(parseFloat(e.target.value))}
                  className="w-full accent-black cursor-pointer h-1.5 bg-zinc-200 rounded-lg"
                />
              </div>

              {/* Layer Peeling & Muscle Depth Transparency */}
              <div className="space-y-1.5 pt-2 border-t border-zinc-100">
                <div className="flex items-center justify-between text-[11px] font-bold text-zinc-700">
                  <span>Muscle Depth / Opacity:</span>
                  <span className="font-mono bg-zinc-100 px-1.5 py-0.5 rounded border border-zinc-200">
                    {peelSuperficial ? 'Peeled' : `${Math.round(superficialOpacity * 100)}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min="0.05"
                  max="1"
                  step="0.01"
                  value={superficialOpacity}
                  disabled={peelSuperficial}
                  onChange={(e) => setSuperficialOpacity(parseFloat(e.target.value))}
                  className="w-full accent-sky-600 cursor-pointer h-1.5 bg-zinc-200 rounded-lg disabled:opacity-40"
                />
                <button
                  type="button"
                  onClick={() => setPeelSuperficial((prev) => !prev)}
                  className={`w-full py-2.5 px-3 min-h-[38px] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                    peelSuperficial
                      ? 'bg-amber-500 text-white border-amber-500 shadow-xs'
                      : 'bg-zinc-50 hover:bg-zinc-100 text-zinc-800 border-zinc-200'
                  }`}
                  title="Peel back superficial muscles to inspect rotator cuff, ligaments, joint capsules & nerves"
                >
                  <Layers2 className="w-3.5 h-3.5" />
                  <span>{peelSuperficial ? 'Restore Superficial Muscles' : 'Peel Layer (Inspect Deep)'}</span>
                </button>
              </div>

              {/* Render Modes */}
              <div className="space-y-1 pt-1">
                <span className="text-[11px] font-bold text-zinc-700 block">Visual Render Mode:</span>
                <div className="grid grid-cols-3 gap-1 bg-zinc-100 p-1 rounded-lg border border-zinc-200 text-xs font-semibold">
                  <button
                    onClick={() => handleSetRenderMode('realistic')}
                    className={`py-2 min-h-[34px] rounded transition-colors cursor-pointer ${
                      renderMode === 'realistic'
                        ? 'bg-black text-white shadow-sm'
                        : 'text-zinc-600 hover:text-black'
                    }`}
                  >
                    Realistic
                  </button>
                  <button
                    onClick={() => handleSetRenderMode('xray')}
                    className={`py-2 min-h-[34px] rounded transition-colors cursor-pointer ${
                      renderMode === 'xray'
                        ? 'bg-black text-white shadow-sm'
                        : 'text-zinc-600 hover:text-black'
                    }`}
                  >
                    X-Ray
                  </button>
                  <button
                    onClick={() => handleSetRenderMode('wireframe')}
                    className={`py-2 min-h-[34px] rounded transition-colors cursor-pointer ${
                      renderMode === 'wireframe'
                        ? 'bg-black text-white shadow-sm'
                        : 'text-zinc-600 hover:text-black'
                    }`}
                  >
                    Wireframe
                  </button>
                </div>
              </div>
            </div>

            {/* Structured Physiotherapy Info Panel */}
            <div ref={infoPanelRef} className="section space-y-2 border-t border-zinc-100 pt-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-zinc-700 uppercase tracking-wider">
                  Physio Structure Details
                </h3>
                {selectedPart && (
                  <button
                    onClick={() => setSelectedPart(null)}
                    className="text-[11px] text-zinc-400 hover:text-black cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div
                id="info"
                className="bg-zinc-50 border border-zinc-200 p-3 rounded-lg text-xs leading-relaxed overflow-wrap-anywhere space-y-2"
              >
                {selectedPart ? (
                  <PhysioInfoPanel
                    part={selectedPart}
                    onGenerateMCQs={(topic, mat) => {
                      if (onPracticeMCQWithTopic) {
                        onPracticeMCQWithTopic(topic, mat);
                      } else {
                        onSelectSystemForMCQ(system);
                      }
                    }}
                    onAskTutor={onAskTutorWithTopic}
                    onSaveStudyCard={handleSaveStudyCard}
                    onOpenNeuroRoots={handleOpenNeuroRoots}
                  />
                ) : (
                  <p className="text-zinc-500 italic text-[11px]">
                    Click any muscle, bone, joint/ligament, or nerve in the 3D viewer to inspect Origin/Insertion, Innervation, ROM, Palpation, Red Flags, Special Tests &amp; Rehab Progression.
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Status bar */}
          <div
            id="status"
            className="text-[11px] text-zinc-500 border-t border-zinc-100 pt-3 leading-normal"
          >
            {statusMessage}
          </div>
        </aside>
      </div>

      {/* International Anatomical Nomenclature Footer */}
      <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-xl text-xs text-zinc-500 flex flex-col sm:flex-row items-center justify-between gap-2 shadow-2xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-zinc-800">Terminologia Anatomica 2 (TA2)</span>
          <span className="text-zinc-300">•</span>
          <span>14,711 Multilingual Anatomical Structures</span>
        </div>
        <div className="text-[11px] text-zinc-400 shrink-0">
          {bodySex === 'female'
            ? 'Female Model: Human Reference Atlas (HuBMAP), BodyParts3D & MakeHuman (CC BY 4.0)'
            : 'International Anatomical Nomenclature'}
        </div>
      </div>
      {/* Physiotherapy Study Tool Drawers & Modals (Lazy-Loaded Local JSON) */}
      <NeuroRootDrawer
        isOpen={neuroDrawerOpen}
        onClose={() => setNeuroDrawerOpen(false)}
        highlightRoots={highlightRoots}
      />

      <PhysioStudyCardsModal
        isOpen={studyCardsOpen}
        onClose={() => setStudyCardsOpen(false)}
        initialDraft={cardDraft}
        syncToCloud={syncToCloud}
      />

      <PhysioQuickQuiz
        isOpen={quickQuizOpen}
        onClose={() => setQuickQuizOpen(false)}
      />
    </div>
  );
};
