import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnatomyPartDef } from '../utils/anatomyData';
import { safeFetchJson } from '../utils/safeFetch';
import {
  AnatomyCanvas3D,
  AnatomyCanvas3DHandle,
  AnatomicalLayerKey,
} from './AnatomyCanvas3D';
import {
  BodySex,
  FemaleCatalogEntry,
  cleanFemaleMeshName,
  mapFemaleGroupToLayer,
} from '../utils/femaleAnatomyCatalog';
import {
  Activity,
  Bone,
  Bookmark,
  Box,
  ChevronRight,
  Dumbbell,
  EyeOff,
  Focus,
  Layers,
  Layers2,
  MapPin,
  RotateCw,
  Search,
  Shield,
  Tag,
  User,
  X,
  Zap,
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
import type { PhysioCardDraft } from './PhysioStudyCardsModal';

const NeuroRootDrawer = lazy(() =>
  import('./NeuroRootDrawer').then((m) => ({ default: m.NeuroRootDrawer }))
);
const PhysioStudyCardsModal = lazy(() =>
  import('./PhysioStudyCardsModal').then((m) => ({ default: m.PhysioStudyCardsModal }))
);
const PhysioQuickQuiz = lazy(() =>
  import('./PhysioQuickQuiz').then((m) => ({ default: m.PhysioQuickQuiz }))
);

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

export const AnatomyExplorer: React.FC = () => {
  const canvasRef = useRef<AnatomyCanvas3DHandle | null>(null);
  const explodeValueRef = useRef<HTMLSpanElement | null>(null);
  const explodeStageRef = useRef<HTMLDivElement | null>(null);
  const explodeInputRef = useRef<HTMLInputElement | null>(null);
  const opacityValueRef = useRef<HTMLSpanElement | null>(null);
  const opacityInputRef = useRef<HTMLInputElement | null>(null);

  const [bodySex, setBodySex] = useState<BodySex>('male');
  // Lightweight selection state (shows callout line & name ONLY — does NOT open info box)
  const [selectedPart, setSelectedPart] = useState<AnatomyPartDef | null>(null);
  // Separate detail drawer state (opened ONLY when user taps the muscle's name!)
  const [inspectedPart, setInspectedPart] = useState<AnatomyPartDef | null>(null);

  const [isolatedPartId, setIsolatedPartId] = useState<string | null>(null);
  const [fadeOthers, setFadeOthers] = useState<boolean>(false);
  const [peelSuperficial, setPeelSuperficial] = useState<boolean>(false);
  const [showFascia, setShowFascia] = useState<boolean>(false);
  const [physioSystemFilter, setPhysioSystemFilter] = useState<PhysioSystemFilter>('all');
  const [regionFilter, setRegionFilter] = useState<PhysioRegionId>('all');
  const [renderMode, setRenderMode] = useState<'realistic' | 'xray' | 'wireframe'>('realistic');
  const [showPartLabels, setShowPartLabels] = useState<boolean>(false);
  const [neuroDrawerOpen, setNeuroDrawerOpen] = useState<boolean>(false);
  const [highlightRoots, setHighlightRoots] = useState<string[]>([]);
  const [studyCardsOpen, setStudyCardsOpen] = useState<boolean>(false);
  const [cardDraft, setCardDraft] = useState<PhysioCardDraft | null>(null);
  const [quickQuizOpen, setQuickQuizOpen] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Tap any muscle to show its callout; tap the name for details.'
  );
  const [structureQuery, setStructureQuery] = useState<string>('');
  const [structureLayerFilter, setStructureLayerFilter] = useState<'all' | AnatomicalLayerKey>('all');
  const [maleStructures, setMaleStructures] = useState<StructureIndexItem[]>([]);
  const [femaleStructures, setFemaleStructures] = useState<StructureIndexItem[]>([]);
  const [maleIndexError, setMaleIndexError] = useState<string | null>(null);
  const [femaleIndexError, setFemaleIndexError] = useState<string | null>(null);
  const [indexRetryNonce, setIndexRetryNonce] = useState<number>(0);

  // Default strictly to Physiotherapy MSK & Neuromuscular layers
  const [activeLayers, setActiveLayers] = useState<Record<AnatomicalLayerKey, boolean>>({
    skin: false,
    muscles: true,
    skeleton: true,
    organs: false,
    nervous: true,
    circulatory: false,
    lymphatic: false,
    joints: true,
  });

  // Load searchable structure index once
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setMaleIndexError(null);
    setFemaleIndexError(null);

    safeFetchJson<Record<string, string[]>>('/data/systems.json', {
      timeoutMs: 12000,
      signal: controller.signal,
    })
      .then((res) => {
        if (!active) return;
        const data = res.ok ? res.data : null;
        if (!data || typeof data !== 'object') {
          setMaleIndexError(res.error || 'Could not load male structure index.');
          return;
        }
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
      .catch(() => {
        if (active) setMaleIndexError('Could not load male structure index.');
      });

    safeFetchJson<FemaleCatalogEntry[]>('/models/female/catalog.json', {
      timeoutMs: 12000,
      signal: controller.signal,
    })
      .then((res) => {
        if (!active) return;
        const cat = res.ok && Array.isArray(res.data) ? res.data : null;
        if (!cat) {
          setFemaleIndexError(res.error || 'Could not load female structure catalog.');
          return;
        }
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
      .catch(() => {
        if (active) setFemaleIndexError('Could not load female structure catalog.');
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [indexRetryNonce]);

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

  // Stable callbacks so memoized AnatomyCanvas3D doesn't re-render unnecessarily
  const handleSelectPart = useCallback((part: AnatomyPartDef | null) => {
    setSelectedPart(part);
    if (!part) {
      setInspectedPart(null);
      setFadeOthers(false);
    }
  }, []);

  const handleToggleFadeOthers = useCallback((next: boolean) => {
    setIsolatedPartId(null);
    setFadeOthers(next);
  }, []);

  const handleOpenPartDetails = useCallback((part: AnatomyPartDef) => {
    setInspectedPart(part);
  }, []);

  const handleStatusUpdate = useCallback((msg: string) => {
    setStatusMessage(msg);
  }, []);

  const handlePickStructureFromIndex = (item: StructureIndexItem) => {
    setIsolatedPartId(null);
    setActiveLayers((prev) => (prev[item.layer] ? prev : { ...prev, [item.layer]: true }));
    canvasRef.current?.focusStructure(item.id, item.layer);
  };

  const getExplodeStageLabel = (val: number): string => {
    if (val <= 0.01) return 'Assembled';
    if (val < 0.28) return 'Stage 1 · Fascia & Superficial';
    if (val < 0.48) return 'Stage 2 · Deep Muscles';
    if (val < 0.62) return 'Stage 3 · Viscera & Joints';
    return 'Stage 4 · Full Skeletal Core';
  };

  const applyExplodeValue = (val: number) => {
    if (explodeInputRef.current) explodeInputRef.current.value = String(val);
    if (explodeValueRef.current) {
      explodeValueRef.current.textContent = `${Math.round(val * 100)}%`;
    }
    if (explodeStageRef.current) {
      explodeStageRef.current.textContent = getExplodeStageLabel(val);
    }
    canvasRef.current?.setExplodedProgress(val);
  };

  // Zero-rerender imperative slider handlers
  const handleExplodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    applyExplodeValue(parseFloat(e.target.value));
  };

  const handleOpacityChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    if (opacityValueRef.current) {
      opacityValueRef.current.textContent = `${Math.round(val * 100)}%`;
    }
    canvasRef.current?.setSuperficialOpacity(val);
  };

  const resetImperativeSliders = () => {
    applyExplodeValue(0);
    if (opacityInputRef.current) opacityInputRef.current.value = '1';
    if (opacityValueRef.current) opacityValueRef.current.textContent = '100%';
    canvasRef.current?.setSuperficialOpacity(1);
  };

  const handleSelectBodySex = (nextSex: BodySex) => {
    if (nextSex === bodySex) return;
    setBodySex(nextSex);
    setSelectedPart(null);
    setInspectedPart(null);
    setIsolatedPartId(null);
    setFadeOthers(false);
    setPeelSuperficial(false);
    setShowFascia(false);
    resetImperativeSliders();
    if (nextSex === 'female') {
      setActiveLayers({
        skin: true,
        muscles: true,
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
        skeleton: true,
        organs: false,
        nervous: true,
        circulatory: false,
        lymphatic: false,
        joints: true,
      });
    }
    canvasRef.current?.resetView();
  };

  const toggleLayer = (layerKey: AnatomicalLayerKey) => {
    setActiveLayers((prev) => ({ ...prev, [layerKey]: !prev[layerKey] }));
  };

  const handleSetRenderMode = (mode: 'realistic' | 'xray' | 'wireframe') => {
    setRenderMode(mode);
    if (mode === 'xray') {
      setActiveLayers((prev) => (prev.skeleton ? prev : { ...prev, skeleton: true }));
      setStatusMessage('X-Ray fluoroscopy active.');
    } else if (mode === 'wireframe') {
      setStatusMessage('Wireframe topology active.');
    } else {
      setStatusMessage('Realistic PBR mode active.');
    }
  };

  const handleShowCompleteBody = () => {
    setPhysioSystemFilter('all');
    setRegionFilter('all');
    setPeelSuperficial(false);
    setShowFascia(false);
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
    setFadeOthers(false);
    resetImperativeSliders();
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

  const handleTogglePeel = () => {
    setPeelSuperficial((prev) => {
      const next = !prev;
      if (opacityValueRef.current) {
        opacityValueRef.current.textContent = next
          ? 'Peeled'
          : `${Math.round(parseFloat(opacityInputRef.current?.value || '1') * 100)}%`;
      }
      return next;
    });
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
    if (selectedPart) setIsolatedPartId(selectedPart.id);
  };

  const handleShowAllStructures = () => {
    setIsolatedPartId(null);
    canvasRef.current?.showAllStructures();
  };

  return (
    <div className="space-y-4 max-w-7xl mx-auto">
      {/* Compact Header Toolbar */}
      <div className="border border-zinc-200 rounded-xl p-3.5 sm:p-4 bg-white shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-black text-white text-[10px] font-mono uppercase tracking-wider">
            <Box className="w-3 h-3" />
            <span>Interactive 3D Anatomy</span>
          </div>
          <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-zinc-900">
            Physiotherapy 3D MSK &amp; Neuro Atlas
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Male / Female Switcher */}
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
              className={`px-2.5 py-1.5 rounded-md flex items-center gap-1 transition-all cursor-pointer ${
                bodySex === 'male' ? 'bg-black text-white shadow-xs' : 'text-zinc-600 hover:text-black'
              }`}
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span>Male</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={bodySex === 'female'}
              onClick={() => handleSelectBodySex('female')}
              className={`px-2.5 py-1.5 rounded-md flex items-center gap-1 transition-all cursor-pointer ${
                bodySex === 'female' ? 'bg-rose-600 text-white shadow-xs' : 'text-zinc-600 hover:text-black'
              }`}
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span>Female</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setHighlightRoots([]);
              setNeuroDrawerOpen(true);
            }}
            className="px-2.5 py-1.5 rounded-lg border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-900 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5 text-violet-700" />
            <span>C2–S4 Roots</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setCardDraft(null);
              setStudyCardsOpen(true);
            }}
            className="px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Bookmark className="w-3.5 h-3.5 text-amber-700" />
            <span>Cards</span>
          </button>

          <button
            type="button"
            onClick={() => setQuickQuizOpen(true)}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Quiz</span>
          </button>

          <button
            type="button"
            onClick={handleShowCompleteBody}
            className="px-2.5 py-1.5 rounded-lg border border-zinc-300 hover:border-black text-zinc-900 hover:bg-zinc-50 font-medium text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* System & Region Filter Strip */}
      <div className="bg-white border border-zinc-200 rounded-xl p-2.5 sm:p-3 shadow-xs space-y-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider shrink-0 mr-1 flex items-center gap-1">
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
                className={`px-2.5 py-1 rounded-lg font-semibold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                  isActive ? 'bg-black text-white shadow-xs' : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700'
                }`}
              >
                {renderPhysioSystemIcon(sf.id)}
                <span>{sf.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-zinc-100">
          <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider shrink-0 mr-1 flex items-center gap-1">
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
                className={`px-2.5 py-0.5 rounded-full font-semibold transition-all shrink-0 cursor-pointer border ${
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

      {/* Main 3D Viewport + Sidebar */}
      <div className="flex flex-col lg:flex-row gap-4 items-stretch">
        <div className="flex-1 min-w-0 space-y-2">
          <AnatomyCanvas3D
            ref={canvasRef}
            bodySex={bodySex}
            onSelectPart={handleSelectPart}
            onOpenPartDetails={handleOpenPartDetails}
            selectedPart={selectedPart}
            activeLayers={activeLayers}
            renderMode={renderMode}
            onStatusUpdate={handleStatusUpdate}
            isolatedPartId={isolatedPartId}
            onIsolatePart={setIsolatedPartId}
            fadeOthers={fadeOthers}
            onToggleFadeOthers={handleToggleFadeOthers}
            showPartLabels={showPartLabels}
            onTogglePartLabels={setShowPartLabels}
            peelSuperficial={peelSuperficial}
            showFascia={showFascia}
            regionFilter={regionFilter}
          />

          {/* Compact Selection Hint Strip (tapping opens info box separately) */}
          {selectedPart && (
            <div className="bg-white border border-sky-200 rounded-xl px-3 py-2 shadow-xs flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => setInspectedPart(selectedPart)}
                className="flex items-center gap-2 text-left min-w-0 group cursor-pointer"
                title="Open detailed clinical info box"
              >
                <span className="w-2 h-2 rounded-full bg-sky-500 shrink-0" />
                <span className="font-bold text-zinc-900 group-hover:text-sky-700 truncate">
                  {selectedPart.name}
                </span>
                <span className="text-[11px] text-sky-600 font-semibold hidden sm:inline whitespace-nowrap">
                  Open details
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-sky-500 shrink-0" />
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => canvasRef.current?.zoomToSelectedPart()}
                  className="px-2 py-1 rounded-md bg-zinc-100 hover:bg-zinc-200 text-zinc-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Focus className="w-3 h-3" />
                  <span>Zoom</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleFadeOthers(!fadeOthers)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                    fadeOthers && !isolatedPartId
                      ? 'bg-red-600 text-white'
                      : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-800'
                  }`}
                  title="Dim surrounding layers to 15% opacity"
                >
                  <Layers className="w-3 h-3" />
                  <span>{fadeOthers && !isolatedPartId ? 'Unfade' : 'Fade Others'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => (isolatedPartId ? handleShowAllStructures() : handleIsolateSelected())}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                    isolatedPartId
                      ? 'bg-red-600 text-white'
                      : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-800'
                  }`}
                >
                  <Layers2 className="w-3 h-3" />
                  <span>{isolatedPartId ? 'Show All' : 'Isolate'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => canvasRef.current?.hideSelectedPart()}
                  className="px-2 py-1 rounded-md bg-zinc-100 hover:bg-amber-100 text-zinc-800 hover:text-amber-900 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <EyeOff className="w-3 h-3" />
                  <span>Hide</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sidebar Controls */}
        <aside
          id="sidebar"
          className="w-full lg:w-[310px] bg-white border border-zinc-200 rounded-xl p-4 shadow-xs space-y-4 shrink-0 flex flex-col justify-between"
        >
          <div className="space-y-4">
            {/* Structure Finder */}
            <div className="space-y-2 border-b border-zinc-100 pb-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-zinc-700 uppercase tracking-wider">
                  Structure Finder
                </h3>
                <span className="text-[10px] font-mono text-zinc-400">
                  {(bodySex === 'female' ? femaleStructures : maleStructures).length} parts
                </span>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={structureQuery}
                  onChange={(e) => setStructureQuery(e.target.value)}
                  placeholder="Search muscle, bone, nerve..."
                  className="w-full pl-8 pr-7 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-black focus:bg-white transition-colors"
                />
                {structureQuery && (
                  <button
                    type="button"
                    onClick={() => setStructureQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-black cursor-pointer"
                    aria-label="Clear structure search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1 flex-wrap text-[10px] font-semibold">
                {(
                  [
                    ['all', 'All'],
                    ['muscles', 'Muscles'],
                    ['skeleton', 'Skeleton'],
                    ['joints', 'Joints'],
                    ['nervous', 'Nerves'],
                    ['organs', 'Organs'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStructureLayerFilter(key)}
                    className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                      structureLayerFilter === key
                        ? 'bg-black text-white'
                        : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="max-h-36 overflow-y-auto border border-zinc-200 rounded-lg divide-y divide-zinc-100 bg-zinc-50/60">
                {(bodySex === 'female' ? femaleIndexError : maleIndexError) &&
                (bodySex === 'female' ? femaleStructures : maleStructures).length === 0 ? (
                  <div className="p-2.5 text-[11px] text-red-800 bg-red-50 text-center space-y-1.5">
                    <div>{bodySex === 'female' ? femaleIndexError : maleIndexError}</div>
                    <button
                      type="button"
                      onClick={() => setIndexRetryNonce((n) => n + 1)}
                      className="px-2 py-0.5 rounded bg-black text-white text-[10px] font-semibold cursor-pointer"
                    >
                      Retry
                    </button>
                  </div>
                ) : filteredStructures.length > 0 ? (
                  filteredStructures.map((item) => {
                    const isPicked =
                      selectedPart &&
                      (selectedPart.id === item.id || selectedPart.name === item.label);
                    return (
                      <button
                        key={`${item.layer}-${item.id}`}
                        type="button"
                        onClick={() => handlePickStructureFromIndex(item)}
                        className={`w-full px-2.5 py-1.5 text-left text-[11px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          isPicked ? 'bg-black text-white font-semibold' : 'hover:bg-zinc-100 text-zinc-800'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        <span
                          className={`text-[9px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                            isPicked ? 'bg-white/20 text-white' : 'bg-zinc-200/80 text-zinc-600'
                          }`}
                        >
                          {item.layerLabel}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="p-2.5 text-[11px] text-zinc-400 italic text-center">
                    No matching structures.
                  </div>
                )}
              </div>
            </div>

            {/* Anatomical Systems Checkboxes */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-zinc-700 uppercase tracking-wider">Layers</h3>
                <div className="flex items-center gap-1.5 text-[11px]">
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
                    className="text-zinc-500 hover:text-black font-medium cursor-pointer"
                  >
                    All On
                  </button>
                  <span className="text-zinc-300">•</span>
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
                    className="text-zinc-500 hover:text-black font-medium cursor-pointer"
                  >
                    All Off
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {bodySex === 'female' && (
                  <label className="col-span-2 flex items-center justify-between gap-2 p-2 bg-rose-50/70 border border-rose-200 rounded-lg cursor-pointer text-[11px] font-medium text-rose-950">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={activeLayers.skin}
                        onChange={() => toggleLayer('skin')}
                        className="w-3.5 h-3.5 accent-rose-600 rounded"
                      />
                      <span>Body Surface (Skin)</span>
                    </span>
                    <span className="text-[9px] font-mono text-rose-600">Shell</span>
                  </label>
                )}

                {(
                  [
                    ['muscles', 'Muscles'],
                    ['skeleton', 'Skeleton'],
                    ['joints', 'Joints'],
                    ['nervous', 'Nerves'],
                    ['organs', 'Organs'],
                    ['circulatory', 'Vessels'],
                    ['lymphatic', 'Lymphatic'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 p-2 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 rounded-lg cursor-pointer text-[11px] font-medium text-zinc-800 transition-colors"
                  >
                    <input
                      type="checkbox"
                      checked={activeLayers[key]}
                      onChange={() => toggleLayer(key)}
                      className="w-3.5 h-3.5 accent-black rounded"
                    />
                    <span>{label}</span>
                  </label>
                ))}

                {bodySex === 'male' && (
                  <label className="col-span-2 flex items-center justify-between gap-2 p-2 bg-sky-50/70 hover:bg-sky-50 border border-sky-200 rounded-lg cursor-pointer text-[11px] font-medium text-sky-950 transition-colors">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={showFascia}
                        onChange={() => setShowFascia((v) => !v)}
                        className="w-3.5 h-3.5 accent-sky-600 rounded"
                      />
                      <span>Fascia Overlay</span>
                    </span>
                    <span className="text-[9px] font-mono text-sky-700">Deep Sheet</span>
                  </label>
                )}
              </div>
            </div>

            {/* Sliders & Display Mode (Imperative Zero-Rerender Sliders!) */}
            <div className="space-y-3 border-t border-zinc-100 pt-3">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-zinc-700">
                  <span>Staged Explode:</span>
                  <span
                    ref={explodeValueRef}
                    className="font-mono bg-zinc-100 px-1.5 py-0.5 rounded border border-zinc-200"
                  >
                    0%
                  </span>
                </div>
                <input
                  ref={explodeInputRef}
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  defaultValue="0"
                  onChange={handleExplodeChange}
                  className="w-full accent-black cursor-pointer h-1.5 bg-zinc-200 rounded-lg"
                />
                <div
                  ref={explodeStageRef}
                  className="text-[10px] font-mono text-zinc-500"
                >
                  Assembled
                </div>
                <div className="grid grid-cols-4 gap-1 text-[10px] font-semibold">
                  {(
                    [
                      [0, '0%'],
                      [0.3, '30%'],
                      [0.6, '60%'],
                      [1, '100%'],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => applyExplodeValue(val)}
                      className="py-0.5 rounded border border-zinc-200 bg-zinc-50 hover:bg-zinc-200/70 text-zinc-700 cursor-pointer"
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-bold text-zinc-700">
                  <span>Muscle Opacity:</span>
                  <span
                    ref={opacityValueRef}
                    className="font-mono bg-zinc-100 px-1.5 py-0.5 rounded border border-zinc-200"
                  >
                    {peelSuperficial ? 'Peeled' : '100%'}
                  </span>
                </div>
                <input
                  ref={opacityInputRef}
                  type="range"
                  min="0.05"
                  max="1"
                  step="0.01"
                  defaultValue="1"
                  disabled={peelSuperficial}
                  onChange={handleOpacityChange}
                  className="w-full accent-sky-600 cursor-pointer h-1.5 bg-zinc-200 rounded-lg disabled:opacity-40"
                />
                <button
                  type="button"
                  onClick={handleTogglePeel}
                  className={`w-full py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                    peelSuperficial
                      ? 'bg-amber-500 text-white border-amber-500'
                      : 'bg-zinc-50 hover:bg-zinc-100 text-zinc-800 border-zinc-200'
                  }`}
                >
                  <Layers2 className="w-3.5 h-3.5" />
                  <span>{peelSuperficial ? 'Restore Superficial Muscles' : 'Peel Superficial Layer'}</span>
                </button>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-bold text-zinc-700 block">Render Mode:</span>
                <div className="grid grid-cols-3 gap-1 bg-zinc-100 p-1 rounded-lg border border-zinc-200 text-xs font-semibold">
                  {(['realistic', 'xray', 'wireframe'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleSetRenderMode(mode)}
                      className={`py-1 rounded transition-colors cursor-pointer capitalize ${
                        renderMode === mode ? 'bg-black text-white shadow-xs' : 'text-zinc-600 hover:text-black'
                      }`}
                    >
                      {mode === 'xray' ? 'X-Ray' : mode}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowPartLabels((v) => !v)}
                className={`w-full py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-between border transition-all cursor-pointer ${
                  showPartLabels
                    ? 'bg-sky-50 border-sky-300 text-sky-900 font-bold'
                    : 'bg-zinc-50 border-zinc-200 text-zinc-600 hover:bg-zinc-100'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-sky-600" />
                  <span>Ambient 3D Labels</span>
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${
                    showPartLabels ? 'bg-sky-600 text-white' : 'bg-zinc-200 text-zinc-600'
                  }`}
                >
                  {showPartLabels ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </div>

          <div
            id="status"
            className="text-[11px] text-zinc-500 border-t border-zinc-100 pt-2.5 leading-normal"
          >
            {statusMessage}
          </div>
        </aside>
      </div>

      {/* Separate Detailed Info Drawer (opened ONLY when user taps the muscle's name!) */}
      {inspectedPart && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Details for ${inspectedPart.name}`}
          className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-black/40 backdrop-blur-[1px]"
          onClick={() => setInspectedPart(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:w-[400px] max-h-[82vh] sm:max-h-full bg-white rounded-t-2xl sm:rounded-none sm:border-l border-zinc-200 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-zinc-200 bg-zinc-50 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                  Structure Details
                </div>
                <div className="text-sm font-extrabold text-zinc-900 truncate">
                  {inspectedPart.name}
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    canvasRef.current?.zoomToSelectedPart();
                    setInspectedPart(null);
                  }}
                  className="p-1.5 rounded-lg hover:bg-zinc-200/80 text-zinc-700 cursor-pointer"
                  title="Zoom to structure"
                >
                  <Focus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isolatedPartId) handleShowAllStructures();
                    else handleIsolateSelected();
                  }}
                  className={`p-1.5 rounded-lg cursor-pointer ${
                    isolatedPartId
                      ? 'bg-sky-600 text-white'
                      : 'hover:bg-zinc-200/80 text-zinc-700'
                  }`}
                  title="Isolate structure"
                >
                  <Layers2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setInspectedPart(null)}
                  className="p-1.5 rounded-lg hover:bg-zinc-200/80 text-zinc-500 hover:text-black cursor-pointer"
                  aria-label="Close structure details"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="px-4 py-2 border-b border-zinc-200 bg-white flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleToggleFadeOthers(!fadeOthers)}
                className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                  fadeOthers && !isolatedPartId
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-zinc-50 hover:bg-zinc-100 text-zinc-800 border-zinc-200'
                }`}
                title="Dim surrounding layers to 15% opacity"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{fadeOthers && !isolatedPartId ? 'Unfade Others' : 'Fade Others'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isolatedPartId) handleShowAllStructures();
                  else handleIsolateSelected();
                }}
                className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                  isolatedPartId
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-zinc-50 hover:bg-zinc-100 text-zinc-800 border-zinc-200'
                }`}
                title="Isolate selected structure"
              >
                <Layers2 className="w-3.5 h-3.5" />
                <span>{isolatedPartId ? 'Show All' : 'Isolate'}</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
              <PhysioInfoPanel
                part={inspectedPart}
                onSaveStudyCard={handleSaveStudyCard}
                onOpenNeuroRoots={handleOpenNeuroRoots}
              />
            </div>
          </div>
        </div>
      )}

      {/* Lazy-Loaded Physiotherapy Drawers & Modals */}
      {neuroDrawerOpen && (
        <Suspense fallback={null}>
          <NeuroRootDrawer
            isOpen={neuroDrawerOpen}
            onClose={() => setNeuroDrawerOpen(false)}
            highlightRoots={highlightRoots}
          />
        </Suspense>
      )}

      {studyCardsOpen && (
        <Suspense fallback={null}>
          <PhysioStudyCardsModal
            isOpen={studyCardsOpen}
            onClose={() => setStudyCardsOpen(false)}
            initialDraft={cardDraft}
            syncToCloud={false}
          />
        </Suspense>
      )}

      {quickQuizOpen && (
        <Suspense fallback={null}>
          <PhysioQuickQuiz isOpen={quickQuizOpen} onClose={() => setQuickQuizOpen(false)} />
        </Suspense>
      )}
    </div>
  );
};
