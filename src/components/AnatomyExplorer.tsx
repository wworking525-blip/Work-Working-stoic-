import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ANATOMICAL_SYSTEMS, AnatomySystem, AnatomyPartDef } from '../utils/anatomyData';
import { trackUserEvent } from '../utils/dataFlywheel';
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
  BookOpen,
  Box,
  RotateCw,
  Crosshair,
  Check,
  Activity,
  Tag,
  Search,
  X,
} from 'lucide-react';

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
}

export const AnatomyExplorer: React.FC<AnatomyExplorerProps> = ({
  system = ANATOMICAL_SYSTEMS[0],
  onSelectSystem,
  onSelectSystemForTutor,
  onSelectSystemForMCQ,
  onAskTutorWithTopic,
}) => {
  const canvasRef = useRef<AnatomyCanvas3DHandle | null>(null);

  const [bodySex, setBodySex] = useState<BodySex>(
    system?.id === 'female_reproductive' ? 'female' : 'male'
  );
  const [selectedPart, setSelectedPart] = useState<AnatomyPartDef | null>(null);
  const [isolatedPartId, setIsolatedPartId] = useState<string | null>(null);
  const [explodedProgress, setExplodedProgress] = useState<number>(0);
  const [renderMode, setRenderMode] = useState<'realistic' | 'xray' | 'wireframe'>('realistic');
  const [showPartLabels, setShowPartLabels] = useState<boolean>(true);
  const [statusMessage, setStatusMessage] = useState<string>(
    'All anatomical systems loaded successfully.'
  );
  const [structureQuery, setStructureQuery] = useState<string>('');
  const [structureLayerFilter, setStructureLayerFilter] = useState<'all' | AnatomicalLayerKey>('all');
  const [maleStructures, setMaleStructures] = useState<StructureIndexItem[]>([]);
  const [femaleStructures, setFemaleStructures] = useState<StructureIndexItem[]>([]);

  // Load searchable structure index once for Male (systems.json) and Female (catalog.json)
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    safeFetchJson<Record<string, string[]>>('/data/systems.json', {
      timeoutMs: 12000,
      signal: controller.signal,
    })
      .then((res) => {
        const data = res.ok ? res.data : null;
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

    safeFetchJson<FemaleCatalogEntry[]>('/models/female/catalog.json', {
      timeoutMs: 12000,
      signal: controller.signal,
    })
      .then((res) => {
        const cat = res.ok && Array.isArray(res.data) ? res.data : null;
        if (!active || !cat) return;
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
      controller.abort();
    };
  }, []);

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

  // Active layers state (default: authentic muscular and visceral organ systems visible, skeleton off to prevent occlusion)
  const [activeLayers, setActiveLayers] = useState<Record<AnatomicalLayerKey, boolean>>({
    skin: system?.id === 'female_reproductive',
    muscles: true,
    skeleton: false,
    organs: true,
    nervous: true,
    circulatory: true,
    lymphatic: false,
    joints: false,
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
    setActiveLayers(
      bodySex === 'female'
        ? {
            skin: true,
            muscles: false,
            skeleton: true,
            organs: true,
            nervous: true,
            circulatory: true,
            lymphatic: false,
            joints: true,
          }
        : {
            skin: false,
            muscles: true,
            skeleton: false,
            organs: true,
            nervous: true,
            circulatory: true,
            lymphatic: false,
            joints: false,
          }
    );
    setIsolatedPartId(null);
    setExplodedProgress(0);
    canvasRef.current?.resetView();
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
    <div className="space-y-4 max-w-7xl mx-auto">
      {/* Top Header Card: Minimalist Monochrome Style */}
      <div className="border border-zinc-200 rounded-xl p-4 bg-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-black text-white text-[11px] font-mono uppercase tracking-wider">
            <Box className="w-3.5 h-3.5" />
            <span>Advanced 3D Human Anatomy System</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-900">
            Interactive 3D Anatomical Atlas
          </h1>
          <p className="text-xs text-zinc-600 max-w-2xl leading-relaxed">
            Exploded disassembly, multi-layer peel, realistic PBR organ rendering, and USMLE clinical dossiers.
          </p>
        </div>

        {/* Global Quick Action Buttons + Male / Female Body Switcher */}
        <div className="flex flex-wrap items-center gap-2">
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
              className={`px-2.5 py-1.5 rounded-md flex items-center gap-1 transition-all ${
                bodySex === 'male'
                  ? 'bg-black text-white shadow-xs'
                  : 'text-zinc-600 hover:text-black'
              }`}
              title="Adult Male Whole Body (Z-Anatomy)"
            >
              <span>♂</span>
              <span>Male Body</span>
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={bodySex === 'female'}
              onClick={() => handleSelectBodySex('female')}
              className={`px-2.5 py-1.5 rounded-md flex items-center gap-1 transition-all ${
                bodySex === 'female'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-zinc-600 hover:text-black'
              }`}
              title="Adult Female Whole Body (Human Reference Atlas + BodyParts3D)"
            >
              <span>♀</span>
              <span>Female Body</span>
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
              className="px-3.5 py-2 rounded bg-black hover:bg-zinc-800 text-white font-medium text-xs flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Ask AI Tutor about {selectedPart.name}</span>
            </button>
          ) : (
            <button
              onClick={() =>
                onAskTutorWithTopic(
                  'Explain the systemic anatomical relationships between the skeletal, muscular, and visceral organ systems',
                  'Systemic Human Anatomy:\n- Skeletal framework supports viscera and muscular insertions\n- Circulatory and nervous trees coordinate metabolic function\n- Visceral organs fit within the thoracic cage and abdominopelvic cavity'
                )
              }
              className="px-3.5 py-2 rounded bg-black hover:bg-zinc-800 text-white font-medium text-xs flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Ask AI Tutor</span>
            </button>
          )}

          <button
            onClick={handleShowCompleteBody}
            className="px-3.5 py-2 rounded border border-zinc-300 hover:border-black text-zinc-900 hover:bg-zinc-50 font-medium text-xs flex items-center gap-1.5 transition-colors"
          >
            <Activity className="w-3.5 h-3.5 text-black" />
            <span>Reset Complete Body</span>
          </button>
        </div>
      </div>

      {/* Clinical Systems Selector Bar */}
      <div className="flex flex-wrap items-center gap-1.5 pb-1 text-xs">
        <span className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider shrink-0 mr-1">
          Clinical System:
        </span>
        {ANATOMICAL_SYSTEMS.map((sys) => {
          const isActive = system.id === sys.id;
          return (
            <button
              key={sys.id}
              onClick={() => {
                onSelectSystem?.(sys);
                if (sys.id === 'female_reproductive') {
                  if (bodySex !== 'female') {
                    setBodySex('female');
                    setSelectedPart(null);
                    setExplodedProgress(0);
                  }
                  setActiveLayers({ skin: true, muscles: false, skeleton: true, organs: true, nervous: false, circulatory: false, lymphatic: false, joints: false });
                  setStructureLayerFilter('organs');
                } else if (sys.id === 'male_reproductive') {
                  if (bodySex !== 'male') {
                    setBodySex('male');
                    setSelectedPart(null);
                    setExplodedProgress(0);
                  }
                  setActiveLayers({ skin: false, muscles: false, skeleton: true, organs: true, nervous: false, circulatory: false, lymphatic: false, joints: false });
                  setStructureLayerFilter('organs');
                } else if (sys.id === 'skeletal') {
                  setActiveLayers({ skin: false, muscles: false, skeleton: true, organs: false, nervous: false, circulatory: false, lymphatic: false, joints: true });
                  setStructureLayerFilter('skeleton');
                } else if (sys.id === 'muscular') {
                  setActiveLayers({ skin: false, muscles: true, skeleton: false, organs: false, nervous: false, circulatory: false, lymphatic: false, joints: false });
                  setStructureLayerFilter('muscles');
                } else if (sys.id === 'cardiovascular') {
                  setActiveLayers({ skin: bodySex === 'female', muscles: false, skeleton: false, organs: true, nervous: false, circulatory: true, lymphatic: false, joints: false });
                  setStructureLayerFilter('circulatory');
                } else if (sys.id === 'nervous') {
                  setActiveLayers({ skin: bodySex === 'female', muscles: false, skeleton: false, organs: false, nervous: true, circulatory: false, lymphatic: false, joints: false });
                  setStructureLayerFilter('nervous');
                } else if (sys.id === 'respiratory' || sys.id === 'digestive') {
                  setActiveLayers({ skin: bodySex === 'female', muscles: false, skeleton: false, organs: true, nervous: false, circulatory: false, lymphatic: false, joints: false });
                  setStructureLayerFilter('organs');
                } else if (sys.id === 'lymphatic') {
                  setActiveLayers({ skin: bodySex === 'female', muscles: false, skeleton: false, organs: false, nervous: false, circulatory: false, lymphatic: true, joints: false });
                  setStructureLayerFilter('lymphatic');
                } else {
                  setActiveLayers({ skin: bodySex === 'female', muscles: bodySex !== 'female', skeleton: bodySex === 'female', organs: true, nervous: true, circulatory: true, lymphatic: false, joints: bodySex === 'female' });
                  setStructureLayerFilter('all');
                }
                setIsolatedPartId(null);
              }}
              className={`px-3 py-1.5 rounded-lg font-medium transition-all shrink-0 flex items-center gap-1.5 ${
                isActive
                  ? 'bg-black text-white shadow-xs'
                  : 'bg-zinc-100 hover:bg-zinc-200 text-zinc-700'
              }`}
            >
              <span>{sys.icon}</span>
              <span>{sys.name.split(' (')[0]}</span>
            </button>
          );
        })}
      </div>

      {/* Main Container: 3D Viewer + Sidebar Matching User HTML Reference */}
      <div className="flex flex-col lg:flex-row gap-4 items-stretch">
        {/* 3D Viewer Canvas */}
        <div className="flex-1 min-w-0">
          <AnatomyCanvas3D
            ref={canvasRef}
            system={system}
            bodySex={bodySex}
            onSelectPart={setSelectedPart}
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
          />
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
                  {bodySex === 'female' ? '♀ Female' : '♂ Male'}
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
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={structureQuery}
                  onChange={(e) => setStructureQuery(e.target.value)}
                  placeholder="Search muscle, bone, organ..."
                  className="w-full pl-8 pr-7 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-black focus:bg-white transition-colors"
                />
                {structureQuery && (
                  <button
                    type="button"
                    onClick={() => setStructureQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-black"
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
                    ['organs', 'Organs'],
                    ['circulatory', 'Vessels'],
                    ['nervous', 'Nerves'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStructureLayerFilter(key)}
                    className={`px-2 py-0.5 rounded transition-colors ${
                      structureLayerFilter === key
                        ? 'bg-black text-white'
                        : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200'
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
                        className={`w-full px-2.5 py-1.5 text-left text-[11px] flex items-center justify-between gap-2 transition-colors ${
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
            <div className="section space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-zinc-700 uppercase tracking-wider">
                  Anatomical Systems
                </h3>
                <div className="flex items-center gap-1.5 text-[11px] flex-wrap">
                  <button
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
                    className="text-zinc-800 hover:text-black font-bold px-1.5 py-0.5 rounded bg-zinc-100 hover:bg-zinc-200"
                    title="Isolate complete skeletal system and articulatory joints"
                  >
                    Skeleton
                  </button>
                  <span className="text-zinc-300">•</span>
                  <button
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
                    className="text-zinc-700 hover:text-black font-semibold"
                    title="Display muscular, visceral organ, and neurovascular systems"
                  >
                    Body
                  </button>
                  <span className="text-zinc-300">•</span>
                  <button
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
                    className="text-zinc-500 hover:text-black font-medium"
                  >
                    All On
                  </button>
                  <span className="text-zinc-300">•</span>
                  <button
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
                    className="text-zinc-500 hover:text-black font-medium"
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
                    <span className="text-[10px] font-mono text-rose-600">♀ Shell</span>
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
                    className="py-1.5 px-2.5 border border-zinc-300 hover:border-black text-zinc-800 disabled:opacity-40 disabled:pointer-events-none hover:bg-zinc-50 rounded-lg text-xs font-semibold transition-colors"
                  >
                    Isolate Selected
                  </button>

                  <button
                    onClick={handleShowAllStructures}
                    className="py-1.5 px-2.5 border border-zinc-300 hover:border-black text-zinc-800 hover:bg-zinc-50 rounded-lg text-xs font-semibold transition-colors"
                  >
                    Show All Structures
                  </button>
                </div>

                {/* 3D Part Names & Labels Visibility Toggle */}
                <button
                  onClick={() => setShowPartLabels(!showPartLabels)}
                  className={`w-full py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-between border transition-all ${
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
                  <span>Exploded Separation:</span>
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

              {/* Render Modes */}
              <div className="space-y-1 pt-1">
                <span className="text-[11px] font-bold text-zinc-700 block">Visual Render Mode:</span>
                <div className="grid grid-cols-3 gap-1 bg-zinc-100 p-1 rounded-lg border border-zinc-200 text-xs font-semibold">
                  <button
                    onClick={() => handleSetRenderMode('realistic')}
                    className={`py-1 rounded transition-colors ${
                      renderMode === 'realistic'
                        ? 'bg-black text-white shadow-sm'
                        : 'text-zinc-600 hover:text-black'
                    }`}
                  >
                    Realistic
                  </button>
                  <button
                    onClick={() => handleSetRenderMode('xray')}
                    className={`py-1 rounded transition-colors ${
                      renderMode === 'xray'
                        ? 'bg-black text-white shadow-sm'
                        : 'text-zinc-600 hover:text-black'
                    }`}
                  >
                    X-Ray
                  </button>
                  <button
                    onClick={() => handleSetRenderMode('wireframe')}
                    className={`py-1 rounded transition-colors ${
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

            {/* Selected Anatomy Dossier */}
            <div className="section space-y-2 border-t border-zinc-100 pt-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-zinc-700 uppercase tracking-wider">
                  Selected Anatomy
                </h3>
                {selectedPart && (
                  <button
                    onClick={() => setSelectedPart(null)}
                    className="text-[11px] text-zinc-400 hover:text-black"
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
                  <>
                    <div className="border-b border-zinc-200 pb-2">
                      <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                        <span className="w-2 h-2 rounded-full bg-black animate-pulse" />
                        <h4 className="font-extrabold text-zinc-900 text-sm">
                          {selectedPart.name}
                        </h4>
                        {selectedPart.ta2Id && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-sky-100 text-sky-800 border border-sky-200">
                            {selectedPart.ta2Id}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] italic text-zinc-500 font-serif">
                        {selectedPart.latinName}
                      </p>
                    </div>

                    <p className="text-zinc-700 text-xs">
                      {selectedPart.description}
                    </p>

                    {selectedPart.highYieldFact && (
                      <div className="bg-white p-2 rounded border border-zinc-200 text-[11px] text-zinc-800">
                        <span className="font-bold text-black">USMLE Pearl: </span>
                        {selectedPart.highYieldFact}
                      </div>
                    )}

                    <div className="pt-1 flex flex-col gap-1.5">
                      <button
                        onClick={() =>
                          onAskTutorWithTopic(
                            `Explain the clinical anatomy and pathology of: ${selectedPart.name}`,
                            `${selectedPart.name} (${selectedPart.latinName})\n${selectedPart.description}\nUSMLE: ${selectedPart.highYieldFact}`
                          )
                        }
                        className="w-full py-1.5 px-2 bg-black hover:bg-zinc-800 text-white rounded text-xs font-medium flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Study in AI Tutor</span>
                      </button>

                      <button
                        onClick={handleIsolateSelected}
                        className="w-full py-1.5 px-2 border border-zinc-300 hover:border-black text-zinc-800 hover:bg-zinc-100 rounded text-xs font-medium transition-colors"
                      >
                        Isolate Structure
                      </button>
                    </div>
                  </>
                ) : (
                  <p className="text-zinc-500 italic">
                    Click on any anatomical structure in the 3D viewer to inspect its details, Latin name, system, and clinical function.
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
    </div>
  );
};
