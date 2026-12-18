import React, { useState, useRef, useMemo, useCallback, useEffect, Suspense, lazy } from 'react';
import { ANATOMICAL_SYSTEMS, AnatomySystem, AnatomyPartDef } from '../utils/anatomyData';
import {
  ZAnatomySearchEntry,
  ZAnatomySystemKey,
  searchZAnatomyCatalog,
  isFemaleSpecificAnatomyName,
} from '../utils/zAnatomyCatalog';
import {
  FEMALE_QUICK_FOCUS_LANDMARKS,
  SEXUAL_DIMORPHISM_COMPARISONS,
} from '../utils/femaleAnatomyRepo';
import {
  AnatomyCanvas3D,
  AnatomyCanvas3DHandle,
  AnatomicalLayerKey,
  ReproductiveMode,
} from './AnatomyCanvas3D';
import { PartDossier } from './PartDossier';
import { SystemCardPreview } from './SystemCardPreview';

const MuscularAtlas3D = lazy(() =>
  import('./MuscularAtlas3D').then((m) => ({ default: m.MuscularAtlas3D }))
);
import {
  BookOpen,
  Box,
  Activity,
  Search,
  ExternalLink,
  CheckCircle2,
  X,
  Dumbbell,
  HelpCircle,
  Sparkles,
  Check,
  Zap,
  ShieldAlert,
  GitBranch,
  Layers,
} from 'lucide-react';

interface AnatomyExplorerProps {
  system?: AnatomySystem;
  onSelectSystem?: (system: AnatomySystem) => void;
  onSelectSystemForTutor: (system: AnatomySystem) => void;
  onSelectSystemForMCQ: (system: AnatomySystem) => void;
  onAskTutorWithTopic: (topic: string, material: string) => void;
}

type AtlasEngineMode = 'z-anatomy' | 'muscular-atlas';

const DEFAULT_ACTIVE_LAYERS: Record<AnatomicalLayerKey, boolean> = {
  muscles: true,
  skeleton: true,
  organs: true,
  nervous: true,
  circulatory: true,
  lymphatic: false,
  joints: false,
};

const SYSTEM_TO_LAYER: Record<ZAnatomySystemKey, AnatomicalLayerKey> = {
  skeletal: 'skeleton',
  visceral: 'organs',
  muscular: 'muscles',
  nervous: 'nervous',
  cardiovascular: 'circulatory',
  lymphatic: 'lymphatic',
  joints: 'joints',
};

export const AnatomyExplorer: React.FC<AnatomyExplorerProps> = ({
  system = ANATOMICAL_SYSTEMS[0],
  onSelectSystem,
  onSelectSystemForTutor,
  onSelectSystemForMCQ,
  onAskTutorWithTopic,
}) => {
  const canvasRef = useRef<AnatomyCanvas3DHandle | null>(null);
  const explodeBadgeRef = useRef<HTMLSpanElement | null>(null);
  const explodeSliderRef = useRef<HTMLInputElement | null>(null);

  const [atlasEngine, setAtlasEngine] = useState<AtlasEngineMode>('z-anatomy');
  const [selectedPart, setSelectedPart] = useState<AnatomyPartDef | null>(null);
  const [selectedDossierPart, setSelectedDossierPart] = useState<AnatomyPartDef | null>(null);
  const [isolatedPartId, setIsolatedPartId] = useState<string | null>(null);
  const [explodedProgress, setExplodedProgress] = useState<number>(0);
  const [renderMode, setRenderMode] = useState<'realistic' | 'xray' | 'wireframe'>('realistic');
  const [showFascia, setShowFascia] = useState<boolean>(false);
  const [reproductiveMode, setReproductiveMode] = useState<ReproductiveMode>('male');
  const [showDimorphismGuide, setShowDimorphismGuide] = useState<boolean>(false);
  const [activeClinicalSysId, setActiveClinicalSysId] = useState<string>(system.id);
  const prevExternalSystemIdRef = useRef<string>(system.id);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Initializing 3D anatomical atlas...'
  );

  const activeSystem = useMemo(
    () =>
      ANATOMICAL_SYSTEMS.find(
        (s) => s.id === (onSelectSystem ? system.id : activeClinicalSysId)
      ) || system,
    [onSelectSystem, system, activeClinicalSysId]
  );

  // Z-Anatomy structure search
  const [catalog, setCatalog] = useState<ZAnatomySearchEntry[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchFocused, setSearchFocused] = useState<boolean>(false);

  const [activeLayers, setActiveLayers] = useState<Record<AnatomicalLayerKey, boolean>>(
    DEFAULT_ACTIVE_LAYERS
  );

  const searchResults = useMemo(() => {
    if (!searchQuery.trim() && !searchFocused) return [];
    return searchZAnatomyCatalog(catalog, searchQuery, 10);
  }, [catalog, searchQuery, searchFocused]);

  const toggleLayer = (layerKey: AnatomicalLayerKey) => {
    setActiveLayers((prev) => ({
      ...prev,
      [layerKey]: !prev[layerKey],
    }));
  };

  const handleEnsureLayerVisible = useCallback((layerKey: AnatomicalLayerKey) => {
    setActiveLayers((prev) => (prev[layerKey] ? prev : { ...prev, [layerKey]: true }));
  }, []);

  const applyExplodePreset = useCallback((val: number) => {
    const clamped = Math.max(0, Math.min(1, val));
    if (explodeSliderRef.current) explodeSliderRef.current.value = String(clamped);
    if (explodeBadgeRef.current) {
      explodeBadgeRef.current.textContent = `${Math.round(clamped * 100)}%`;
    }
    canvasRef.current?.setExplodedLevel(clamped);
    setExplodedProgress(clamped);
  }, []);

  const handleShowCompleteBody = () => {
    setActiveLayers(DEFAULT_ACTIVE_LAYERS);
    setShowFascia(false);
    setIsolatedPartId(null);
    applyExplodePreset(0);
    setSelectedPart(null);
    setSearchQuery('');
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

  const handleSelectSearchEntry = (entry: ZAnatomySearchEntry) => {
    if (isFemaleSpecificAnatomyName(entry.rawName) && reproductiveMode !== 'female') {
      setReproductiveMode('female');
    }
    const layerKey = SYSTEM_TO_LAYER[entry.system];
    if (layerKey) {
      handleEnsureLayerVisible(layerKey);
    }
    setSearchQuery(entry.displayName);
    setSearchFocused(false);
    requestAnimationFrame(() => {
      canvasRef.current?.focusStructure(entry.rawName);
    });
  };

  const applySystemPresetTo3D = useCallback(
    (sys: AnatomySystem) => {
      setIsolatedPartId(null);
      setSelectedDossierPart(null);

      if (sys.id === 'master_knolling') {
        setAtlasEngine('z-anatomy');
        setShowFascia(false);
        setActiveLayers({
          muscles: true,
          skeleton: true,
          organs: true,
          nervous: true,
          circulatory: true,
          lymphatic: true,
          joints: true,
        });
        applyExplodePreset(0.65);
        canvasRef.current?.resetView();
      } else if (sys.id === 'skeletal') {
        setShowFascia(false);
        applyExplodePreset(0);
        setActiveLayers({
          muscles: false,
          skeleton: true,
          organs: false,
          nervous: false,
          circulatory: false,
          lymphatic: false,
          joints: true,
        });
        canvasRef.current?.resetView();
      } else if (sys.id === 'cardiovascular') {
        setShowFascia(false);
        applyExplodePreset(0);
        setActiveLayers({
          muscles: false,
          skeleton: false,
          organs: true,
          nervous: false,
          circulatory: true,
          lymphatic: false,
          joints: false,
        });
        setTimeout(() => canvasRef.current?.focusStructure('Left ventricle'), 90);
      } else if (sys.id === 'respiratory') {
        setShowFascia(false);
        applyExplodePreset(0);
        setActiveLayers({
          muscles: false,
          skeleton: true,
          organs: true,
          nervous: false,
          circulatory: false,
          lymphatic: false,
          joints: false,
        });
        setTimeout(() => canvasRef.current?.focusStructure('Superior lobe of left lung'), 90);
      } else if (sys.id === 'nervous') {
        setShowFascia(false);
        applyExplodePreset(0);
        setActiveLayers({
          muscles: false,
          skeleton: true,
          organs: false,
          nervous: true,
          circulatory: false,
          lymphatic: false,
          joints: false,
        });
        setTimeout(() => canvasRef.current?.focusStructure('Precentral gyrus.l'), 90);
      } else if (sys.id === 'digestive') {
        setShowFascia(false);
        applyExplodePreset(0);
        setActiveLayers({
          muscles: false,
          skeleton: true,
          organs: true,
          nervous: false,
          circulatory: false,
          lymphatic: false,
          joints: false,
        });
        setTimeout(() => canvasRef.current?.focusStructure('Stomach'), 90);
      } else if (sys.id === 'muscular') {
        setShowFascia(false);
        applyExplodePreset(0);
        setActiveLayers({
          muscles: true,
          skeleton: true,
          organs: false,
          nervous: false,
          circulatory: false,
          lymphatic: false,
          joints: true,
        });
        canvasRef.current?.resetView();
      } else if (sys.id === 'urinary') {
        setShowFascia(false);
        applyExplodePreset(0);
        setActiveLayers({
          muscles: false,
          skeleton: true,
          organs: true,
          nervous: false,
          circulatory: true,
          lymphatic: false,
          joints: false,
        });
        setTimeout(() => canvasRef.current?.focusStructure('Kidney.l'), 90);
      } else if (sys.id === 'endocrine') {
        setShowFascia(false);
        applyExplodePreset(0);
        setActiveLayers({
          muscles: false,
          skeleton: true,
          organs: true,
          nervous: true,
          circulatory: false,
          lymphatic: false,
          joints: false,
        });
        setTimeout(() => canvasRef.current?.focusStructure('Thyroid gland'), 90);
      } else if (sys.id === 'lymphatic') {
        setShowFascia(false);
        applyExplodePreset(0);
        setActiveLayers({
          muscles: false,
          skeleton: true,
          organs: true,
          nervous: false,
          circulatory: true,
          lymphatic: true,
          joints: false,
        });
        setTimeout(() => canvasRef.current?.focusStructure('Spleen'), 90);
      } else if (sys.id === 'integumentary') {
        applyExplodePreset(0);
        setShowFascia(true);
        setActiveLayers(DEFAULT_ACTIVE_LAYERS);
        canvasRef.current?.resetView();
      } else if (sys.id === 'female_reproductive') {
        setAtlasEngine('z-anatomy');
        setShowFascia(false);
        applyExplodePreset(0);
        setReproductiveMode('female');
        setActiveLayers({
          muscles: false,
          skeleton: true,
          organs: true,
          nervous: false,
          circulatory: true,
          lymphatic: false,
          joints: false,
        });
        setTimeout(() => {
          canvasRef.current?.focusStructure('Uterus');
        }, 90);
      } else if (sys.id === 'male_reproductive') {
        setAtlasEngine('z-anatomy');
        setShowFascia(false);
        applyExplodePreset(0);
        setReproductiveMode('male');
        setActiveLayers({
          muscles: false,
          skeleton: true,
          organs: true,
          nervous: false,
          circulatory: true,
          lymphatic: false,
          joints: false,
        });
        setTimeout(() => {
          canvasRef.current?.focusStructure('Prostate');
        }, 90);
      } else {
        setShowFascia(false);
        applyExplodePreset(0);
        setActiveLayers(DEFAULT_ACTIVE_LAYERS);
      }
    },
    [applyExplodePreset]
  );

  // Sync if user selects a system externally from FrontHub or global search
  useEffect(() => {
    if (prevExternalSystemIdRef.current !== system.id) {
      prevExternalSystemIdRef.current = system.id;
      setActiveClinicalSysId(system.id);
      applySystemPresetTo3D(system);
    }
  }, [system, applySystemPresetTo3D]);

  // Silently enrich selected 3D anatomy structure from backend GitHub repositories & ontology cache
  const selectedPartId = selectedPart?.id || '';
  const selectedPartLayer = selectedPart?.layer || 'muscular';
  useEffect(() => {
    if (!selectedPartId) return;
    const controller = new AbortController();
    const sysHint =
      selectedPartLayer === 'skeletal'
        ? 'skeletal'
        : selectedPartLayer === 'visceral'
        ? 'visceral'
        : selectedPartLayer === 'nervous_vascular'
        ? 'nervous'
        : 'muscular';
    const isFemalePart = isFemaleSpecificAnatomyName(selectedPartId);
    const enrichQueryName = isFemalePart
      ? (selectedPart?.name || selectedPartId).split(' (')[0].trim()
      : selectedPartId;
    fetch(
      `/api/anatomy/enrich?name=${encodeURIComponent(enrichQueryName)}&system=${encodeURIComponent(sysHint)}`,
      { signal: controller.signal }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((enriched) => {
        if (!enriched || controller.signal.aborted) return;
        setSelectedPart((prev) => {
          if (!prev || prev.id !== selectedPartId) return prev;
          return {
            ...prev,
            description: isFemalePart ? prev.description : enriched.description || prev.description,
            mechanicalRole: isFemalePart
              ? prev.mechanicalRole
              : enriched.mechanicalRole || prev.mechanicalRole,
            attachments: isFemalePart ? prev.attachments : enriched.attachments || prev.attachments,
            innervation: isFemalePart ? prev.innervation : enriched.innervation || prev.innervation,
            bloodSupply: isFemalePart ? prev.bloodSupply : enriched.bloodSupply || prev.bloodSupply,
            commonPathology: isFemalePart
              ? prev.commonPathology
              : enriched.commonPathology || prev.commonPathology,
            highYieldFact: isFemalePart
              ? prev.highYieldFact
              : enriched.highYieldFact || prev.highYieldFact,
            clinicalPearls: isFemalePart
              ? prev.clinicalPearls
              : enriched.clinicalPearls || prev.clinicalPearls,
            uberonId: enriched.uberonId || prev.uberonId,
            fmaId: enriched.fmaId || prev.fmaId,
            feneisCode: enriched.feneisCode || prev.feneisCode,
            sections: isFemalePart
              ? prev.sections
              : Array.isArray(enriched.sections) && enriched.sections.length > 0
                ? enriched.sections
                : prev.sections,
            relatedStructures: isFemalePart
              ? prev.relatedStructures
              : Array.isArray(enriched.relatedStructures) && enriched.relatedStructures.length > 0
                ? enriched.relatedStructures
                : prev.relatedStructures,
            githubSources: isFemalePart
              ? prev.githubSources
              : Array.isArray(enriched.githubSources) && enriched.githubSources.length > 0
                ? enriched.githubSources
                : prev.githubSources,
            wikipediaUrl: enriched.wikipediaUrl || prev.wikipediaUrl,
          };
        });
      })
      .catch(() => {
        // Offline or aborted: keep local instant metadata cleanly
      });

    return () => controller.abort();
  }, [selectedPartId, selectedPartLayer]);

  const selectedDossierPartId = selectedDossierPart?.id || '';
  const selectedDossierPartName = selectedDossierPart?.name || '';
  useEffect(() => {
    if (!selectedDossierPartId || !selectedDossierPartName) return;
    const controller = new AbortController();
    const queryTerm = selectedDossierPartName.split(' (')[0];
    fetch(`/api/anatomy/enrich?name=${encodeURIComponent(queryTerm)}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((enriched) => {
        if (!enriched || controller.signal.aborted) return;
        setSelectedDossierPart((prev) => {
          if (!prev || prev.id !== selectedDossierPartId) return prev;
          return {
            ...prev,
            uberonId: enriched.uberonId || prev.uberonId,
            fmaId: enriched.fmaId || prev.fmaId,
            attachments: prev.attachments || enriched.attachments,
            innervation: prev.innervation || enriched.innervation,
            bloodSupply: prev.bloodSupply || enriched.bloodSupply,
            commonPathology: prev.commonPathology || enriched.commonPathology,
            clinicalPearls: enriched.clinicalPearls || prev.clinicalPearls,
            relatedStructures: enriched.relatedStructures || prev.relatedStructures,
            githubSources: enriched.githubSources || prev.githubSources,
            wikipediaUrl: prev.wikipediaUrl || enriched.wikipediaUrl,
          };
        });
      })
      .catch(() => {
        // Offline graceful fallback
      });

    return () => controller.abort();
  }, [selectedDossierPartId, selectedDossierPartName]);

  const handleClinicalSystemSelect = (sys: AnatomySystem) => {
    prevExternalSystemIdRef.current = sys.id;
    setActiveClinicalSysId(sys.id);
    onSelectSystem?.(sys);
    applySystemPresetTo3D(sys);
  };

  const handleInspectSystemPart = (part: AnatomyPartDef) => {
    setSelectedDossierPart(part);
    const searchMap: Record<string, string> = {
      knolling_muscular_body: 'Clavicular head of pectoralis major muscle.l',
      knolling_muscular_calves: 'Lateral head of gastrocnemius.l',
      knolling_cranium: 'Frontal bone',
      knolling_brain: 'Precentral gyrus.l',
      knolling_vertebral_column: 'Vertebra L3',
      knolling_spinal_cord: 'Anterior horn of spinal cord',
      knolling_ribcage_left: 'Costal cartilage of first rib.l',
      knolling_ribcage_right: 'Costal cartilage of first rib.r',
      knolling_pelvis_left: 'Hip bone.l',
      knolling_pelvis_right: 'Hip bone.r',
      knolling_femur_left: 'Femur.l',
      knolling_femur_right: 'Femur.r',
      knolling_tibia_left: 'Tibia.l',
      knolling_tibia_right: 'Tibia.r',
      knolling_venous_tree: 'Inferior vena cava (abdominal part)',
      knolling_arterial_tree: 'Abdominal aorta',
      knolling_kidneys: 'Kidney.l',
      knolling_digestive_liver: 'Liver',
      knolling_digestive_stomach: 'Stomach',
      knolling_digestive_colon: 'Ascending colon',
      knolling_digestive_small_intestine: 'Jejunum',
      knolling_cardiovascular_heart: 'Left ventricle',
      knolling_respiratory_trachea: 'Trachea',
      knolling_respiratory_lungs: 'Superior lobe of left lung',
      knolling_respiratory_diaphragm: 'Diaphragm',
      cranium: 'Frontal bone',
      cervical_spine: 'Atlas (C1)',
      thoracic_cage: 'Body of sternum',
      lumbar_spine: 'Vertebra L3',
      pelvic_girdle: 'Sacrum',
      femurs: 'Femur.l',
      heart_ventricles: 'Left ventricle',
      aorta_arch: 'Ascending aorta',
      vena_cava: 'Inferior vena cava (abdominal part)',
      trachea_tree: 'Trachea',
      right_lung: 'Superior lobe of right lung',
      left_lung: 'Superior lobe of left lung',
      cerebrum: 'Precentral gyrus.l',
      spinal_cord: 'Anterior horn of spinal cord',
      liver: 'Liver',
      stomach: 'Stomach',
      intestines: 'Ascending colon',
      pectoralis: 'Clavicular head of pectoralis major muscle.l',
      rectus_abdominis: 'Rectus abdominis muscle.l',
      quadriceps: 'Rectus femoris muscle.l',
      kidneys: 'Kidney.l',
      bladder: 'Urinary bladder',
      pituitary: 'Adenohypophysis',
      thyroid: 'Thyroid gland',
      adrenals: 'Suprarenal gland.l',
      spleen: 'Spleen',
      lymph_nodes: 'Anterior axillary nodes.l',
      epidermis_silhouette: 'Clavicular head of pectoralis major muscle.l',
      uterus: 'Uterus',
      ovaries: 'Ovary.l',
      prostate: 'Prostate',
      testes: 'Testis.l',
    };
    const focusName = searchMap[part.id] || part.name.split(' (')[0];
    if (atlasEngine === 'z-anatomy') {
      canvasRef.current?.focusStructure(focusName);
    }
  };

  return (
    <div className="space-y-3 max-w-7xl mx-auto">
      {/* Top Header Card */}
      <div className="border border-zinc-200 rounded-xl p-3 sm:px-4 sm:py-3 bg-white shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-black text-white text-[10px] font-mono uppercase tracking-wider">
              <Box className="w-3 h-3" />
              <span>3D Human Anatomy Atlas</span>
            </div>
            {/* Engine Switcher */}
            <div className="inline-flex rounded-lg bg-zinc-100 p-0.5 border border-zinc-200 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setAtlasEngine('z-anatomy')}
                className={`px-2.5 py-1 rounded-md transition-colors flex items-center gap-1 ${
                  atlasEngine === 'z-anatomy'
                    ? 'bg-black text-white shadow-xs'
                    : 'text-zinc-600 hover:text-black'
                }`}
              >
                <Box className="w-3 h-3" />
                <span>Full Body (7 Systems + Pelvis)</span>
              </button>
              <button
                type="button"
                onClick={() => setAtlasEngine('muscular-atlas')}
                className={`px-2.5 py-1 rounded-md transition-colors flex items-center gap-1 ${
                  atlasEngine === 'muscular-atlas'
                    ? 'bg-emerald-700 text-white shadow-xs'
                    : 'text-zinc-600 hover:text-black'
                }`}
              >
                <Dumbbell className="w-3 h-3" />
                <span>Muscular &amp; Exercise Atlas</span>
              </button>
            </div>
          </div>

          <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-zinc-900">
            Interactive 3D Anatomical Atlas
          </h1>
          <p className="text-[11px] sm:text-xs text-zinc-600 max-w-2xl leading-snug">
            {atlasEngine === 'z-anatomy'
              ? 'Full 7-system 3D human anatomy with X-Ray transparency, Exploded View & Male/Female pelvic anatomy.'
              : 'High-resolution 3D muscular anatomy: 126 sculpted muscle subdivisions with muscle fibre maps, joint landmarks, and Exercise Library.'}
          </p>
        </div>

        {/* Global Quick Action Buttons */}
        <div className="flex flex-wrap items-center gap-2">
          {atlasEngine === 'z-anatomy' && selectedPart ? (
            <button
              type="button"
              onClick={() =>
                onAskTutorWithTopic(
                  `Explain the clinical anatomy, biomechanics, and pathology of: ${selectedPart.name}`,
                  `${selectedPart.name} (${selectedPart.latinName})\nSystem: ${selectedPart.layer}\nClinical Role: ${selectedPart.description}\nUSMLE Pearl: ${selectedPart.highYieldFact}`
                )
              }
              className="px-3.5 py-2 rounded bg-black hover:bg-zinc-800 text-white font-medium text-xs flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Ask Clinical Tutor about {selectedPart.name}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                onAskTutorWithTopic(
                  'Explain the systemic anatomical relationships between the skeletal, muscular, and visceral organ systems',
                  'Systemic Human Anatomy:\n- Skeletal framework supports viscera and muscular insertions\n- Circulatory and nervous trees coordinate metabolic function\n- Visceral organs fit within the thoracic cage and abdominopelvic cavity'
                )
              }
              className="px-3.5 py-2 rounded bg-black hover:bg-zinc-800 text-white font-medium text-xs flex items-center gap-1.5 transition-colors shadow-sm"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Ask Clinical Tutor</span>
            </button>
          )}

          {atlasEngine === 'z-anatomy' && (
            <button
              type="button"
              onClick={handleShowCompleteBody}
              className="px-3.5 py-2 rounded border border-zinc-300 hover:border-black text-zinc-900 hover:bg-zinc-50 font-medium text-xs flex items-center gap-1.5 transition-colors"
            >
              <Activity className="w-3.5 h-3.5 text-black" />
              <span>Reset Complete Body</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode 2: Muscular & Exercise Atlas */}
      {atlasEngine === 'muscular-atlas' ? (
        <Suspense
          fallback={
            <div className="h-[460px] rounded-xl bg-zinc-900 border border-zinc-200 flex items-center justify-center text-xs font-mono text-white">
              Loading 3D Muscular Atlas...
            </div>
          }
        >
          <MuscularAtlas3D onAskTutorWithTopic={onAskTutorWithTopic} />
        </Suspense>
      ) : (
        <>
          {/* Clinical Systems Selector Bar */}
          <div className="bg-white border border-zinc-200 rounded-xl p-2.5 shadow-sm flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider shrink-0 mr-1 px-1">
              Clinical System:
            </span>
            {ANATOMICAL_SYSTEMS.map((sys) => {
              const isActive = activeSystem.id === sys.id;
              return (
                <button
                  key={sys.id}
                  type="button"
                  onClick={() => handleClinicalSystemSelect(sys)}
                  style={
                    isActive
                      ? { backgroundColor: sys.accent, borderColor: sys.accent, color: '#ffffff' }
                      : undefined
                  }
                  className={`px-2.5 py-1.5 rounded-lg border font-semibold transition-colors shrink-0 flex items-center gap-1.5 ${
                    isActive
                      ? 'shadow-xs'
                      : 'bg-zinc-50 text-zinc-700 border-zinc-200 hover:bg-zinc-100 hover:border-zinc-400 hover:text-black'
                  }`}
                >
                  <span aria-hidden="true">{sys.icon}</span>
                  <span>{sys.name.split(' (')[0]}</span>
                </button>
              );
            })}
          </div>

          {/* Main Container: Sticky 3D Viewer + Sidebar */}
          <div className="flex flex-col lg:flex-row gap-4 items-start">
            <div className="flex-1 min-w-0 w-full lg:sticky lg:top-20 self-start">
              <AnatomyCanvas3D
                ref={canvasRef}
                onSelectPart={setSelectedPart}
                selectedPart={selectedPart}
                explodedProgress={explodedProgress}
                onExplodedProgressChange={setExplodedProgress}
                activeLayers={activeLayers}
                showFascia={showFascia}
                reproductiveMode={reproductiveMode}
                renderMode={renderMode}
                onStatusUpdate={setStatusMessage}
                isolatedPartId={isolatedPartId}
                onIsolatePart={setIsolatedPartId}
                onCatalogReady={setCatalog}
                onEnsureLayerVisible={handleEnsureLayerVisible}
              />
            </div>

            <aside
              id="sidebar"
              className="w-full lg:w-[340px] bg-white border border-zinc-200 rounded-xl p-4 shadow-sm space-y-4 shrink-0 flex flex-col justify-between"
            >
              <div className="space-y-4">
                {/* Z-Anatomy Structure Search & Focus */}
                <div className="relative space-y-1.5 border-b border-zinc-100 pb-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-base font-extrabold text-zinc-900">Full-Body 3D Atlas</h2>
                    <span className="text-[10px] font-mono text-zinc-500">
                      {catalog.length > 0 ? `${catalog.length.toLocaleString()} structures` : 'Loading index'}
                    </span>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onFocus={() => setSearchFocused(true)}
                      onBlur={() => {
                        setTimeout(() => setSearchFocused(false), 180);
                      }}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setSearchFocused(true);
                      }}
                      placeholder="Search structures (e.g. Uterus, Femur)..."
                      aria-label="Search anatomy structures"
                      className="w-full pl-8 pr-7 py-1.5 text-xs bg-zinc-50 border border-zinc-200 rounded-lg focus:outline-none focus:border-black text-zinc-900 placeholder:text-zinc-400"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear structure search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-black"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {searchFocused && searchResults.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 z-40 bg-white border border-zinc-200 rounded-lg shadow-lg max-h-56 overflow-y-auto divide-y divide-zinc-100">
                        {searchResults.map((entry) => (
                          <button
                            key={`${entry.system}-${entry.rawName}`}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectSearchEntry(entry);
                            }}
                            onClick={() => handleSelectSearchEntry(entry)}
                            className="w-full text-left px-2.5 py-2 hover:bg-zinc-50 transition-colors flex flex-col gap-0.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-zinc-900 truncate">
                                {entry.displayName}
                              </span>
                              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-600 shrink-0">
                                {entry.system}
                              </span>
                            </div>
                            {entry.latinName && (
                              <span className="text-[11px] italic text-zinc-500 font-serif truncate">
                                {entry.latinName}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Anatomical Body Variant Switcher (Male vs Female) */}
                <div className="space-y-2 border-b border-zinc-100 pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-zinc-700 uppercase tracking-wider">
                      Anatomical Body Variant
                    </span>
                    {reproductiveMode === 'female' && (
                      <button
                        type="button"
                        onClick={() => setShowDimorphismGuide((v) => !v)}
                        className="text-[10px] font-semibold text-rose-700 hover:text-rose-900 underline underline-offset-2"
                      >
                        {showDimorphismGuide ? 'Hide Sex Diffs' : 'Male vs Female'}
                      </button>
                    )}
                  </div>
                  <div
                    className="grid grid-cols-2 gap-1.5 bg-zinc-100 p-1 rounded-lg border border-zinc-200 text-xs font-semibold"
                    role="group"
                    aria-label="Anatomical body variant"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setReproductiveMode('male');
                        setShowDimorphismGuide(false);
                        setActiveLayers((prev) => ({ ...prev, organs: true }));
                        setTimeout(() => canvasRef.current?.focusStructure('Prostate'), 60);
                      }}
                      className={`py-1.5 px-2 rounded transition-colors flex items-center justify-center gap-1 ${
                        reproductiveMode === 'male'
                          ? 'bg-sky-700 text-white shadow-xs'
                          : 'text-zinc-600 hover:text-black'
                      }`}
                    >
                      <span>♂ Male Body</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReproductiveMode('female');
                        setActiveLayers((prev) => ({
                          ...prev,
                          organs: true,
                          skeleton: true,
                          circulatory: true,
                        }));
                        setTimeout(() => canvasRef.current?.focusStructure('body'), 90);
                      }}
                      className={`py-1.5 px-2 rounded transition-colors flex items-center justify-center gap-1 ${
                        reproductiveMode === 'female'
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'text-zinc-600 hover:text-black'
                      }`}
                    >
                      <span>♀ Female Body</span>
                    </button>
                  </div>

                  {reproductiveMode === 'female' && (
                    <div className="space-y-2 pt-1">
                      <div className="flex flex-wrap gap-1">
                        {FEMALE_QUICK_FOCUS_LANDMARKS.map((lm) => {
                          const isCurrent =
                            selectedPart?.id === lm.targetRawName ||
                            selectedPart?.name
                              .toLowerCase()
                              .includes(lm.label.split(' ')[0].toLowerCase());
                          return (
                            <button
                              key={lm.id}
                              type="button"
                              onClick={() => {
                                handleEnsureLayerVisible(
                                  lm.targetRawName === 'uterine-arteries'
                                    ? 'circulatory'
                                    : 'organs'
                                );
                                setTimeout(
                                  () => canvasRef.current?.focusStructure(lm.targetRawName),
                                  50
                                );
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] font-semibold border transition-colors ${
                                isCurrent
                                  ? 'bg-rose-600 text-white border-rose-600'
                                  : 'bg-rose-50/70 hover:bg-rose-100 text-rose-900 border-rose-200'
                              }`}
                            >
                              {lm.label}
                            </button>
                          );
                        })}
                      </div>

                      {showDimorphismGuide && (
                        <div className="bg-rose-50/60 border border-rose-200 rounded-lg p-2.5 space-y-2 max-h-60 overflow-y-auto">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-rose-900">
                            Sexual Dimorphism Clinical Atlas
                          </div>
                          {SEXUAL_DIMORPHISM_COMPARISONS.map((cmp) => (
                            <div
                              key={cmp.feature}
                              className="bg-white border border-rose-100 rounded p-2 text-[10px] space-y-0.5"
                            >
                              <div className="font-bold text-zinc-900">{cmp.feature}</div>
                              <div className="text-rose-800">
                                <span className="font-semibold">♀ Female: </span>
                                {cmp.femaleAnatomy}
                              </div>
                              <div className="text-sky-800">
                                <span className="font-semibold">♂ Male: </span>
                                {cmp.maleAnatomy}
                              </div>
                              <div className="text-zinc-600 pt-0.5">
                                {cmp.clinicalRelevance}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Selected Anatomy Dossier */}
                {selectedPart && (
                  <div className="section space-y-2 border-b border-zinc-100 pb-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-zinc-700 uppercase tracking-wider">
                        Selected Anatomy
                      </h3>
                      <button
                        type="button"
                        onClick={() => setSelectedPart(null)}
                        className="text-[11px] text-zinc-400 hover:text-black"
                      >
                        Clear
                      </button>
                    </div>

                    <div
                      id="info"
                      className="bg-zinc-50 border border-zinc-200 p-3 rounded-lg text-xs leading-relaxed break-words space-y-2.5 max-h-[540px] overflow-y-auto"
                    >
                      <div className="border-b border-zinc-200 pb-2 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <h4 className="font-extrabold text-zinc-900 text-sm leading-snug">
                            {selectedPart.name}
                          </h4>
                          {selectedPart.isOfficialTA && (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-semibold shrink-0"
                              title="Official Terminologia Anatomica entry"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>TA</span>
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] italic text-zinc-500 font-serif">
                          {selectedPart.latinName}
                          {selectedPart.feneisCode ? ` • ${selectedPart.feneisCode}` : ''}
                        </p>
                        {(selectedPart.uberonId || selectedPart.fmaId) && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {selectedPart.uberonId && (
                              <span className="px-1.5 py-0.5 rounded bg-white border border-zinc-200 text-zinc-700 text-[10px] font-mono">
                                {selectedPart.uberonId}
                              </span>
                            )}
                            {selectedPart.fmaId && (
                              <span className="px-1.5 py-0.5 rounded bg-white border border-zinc-200 text-zinc-700 text-[10px] font-mono">
                                {selectedPart.fmaId}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <p className="text-zinc-700 text-xs">{selectedPart.description}</p>

                      {selectedPart.sections && selectedPart.sections.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-600 flex items-center gap-1">
                            <Layers className="w-3 h-3" />
                            <span>Reference Sections</span>
                          </div>
                          {selectedPart.sections.slice(0, 3).map((sec, sIdx) => (
                            <div
                              key={sIdx}
                              className="bg-white p-2 rounded border border-zinc-200 text-[11px] text-zinc-700 leading-snug"
                            >
                              <span className="font-bold text-zinc-900">{sec.heading}: </span>
                              <span>{sec.content}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {selectedPart.attachments && (
                        <div className="bg-white p-2 rounded border border-zinc-200 text-[11px] text-zinc-700">
                          <span className="font-bold text-zinc-900 block text-[10px] uppercase tracking-wider mb-0.5">
                            Origin, Attachments &amp; Relations
                          </span>
                          <span>{selectedPart.attachments}</span>
                        </div>
                      )}

                      {(selectedPart.innervation || selectedPart.bloodSupply) && (
                        <div className="space-y-1.5">
                          {selectedPart.innervation && (
                            <div className="p-2 rounded border border-amber-200 bg-amber-50/60 text-[11px] text-amber-950">
                              <span className="font-bold uppercase tracking-wider text-[10px] flex items-center gap-1 text-amber-900 mb-0.5">
                                <Zap className="w-3 h-3 text-amber-700" />
                                <span>Innervation</span>
                              </span>
                              <span>{selectedPart.innervation}</span>
                            </div>
                          )}
                          {selectedPart.bloodSupply && (
                            <div className="p-2 rounded border border-rose-200 bg-rose-50/60 text-[11px] text-rose-950">
                              <span className="font-bold uppercase tracking-wider text-[10px] flex items-center gap-1 text-rose-900 mb-0.5">
                                <Activity className="w-3 h-3 text-rose-700" />
                                <span>Vascular Supply</span>
                              </span>
                              <span>{selectedPart.bloodSupply}</span>
                            </div>
                          )}
                        </div>
                      )}

                      {selectedPart.mechanicalRole && (
                        <div className="bg-white p-2 rounded border border-zinc-200 text-[11px] text-zinc-700">
                          <span className="font-bold text-zinc-900 block text-[10px] uppercase tracking-wider mb-0.5">
                            Biomechanical Role
                          </span>
                          <span>{selectedPart.mechanicalRole}</span>
                        </div>
                      )}

                      {selectedPart.commonPathology && (
                        <div className="p-2 rounded border border-red-200 bg-red-50/40 text-[11px] text-red-950">
                          <span className="font-bold uppercase tracking-wider text-[10px] flex items-center gap-1 text-red-900 mb-0.5">
                            <ShieldAlert className="w-3 h-3 text-red-700" />
                            <span>Clinical Pathology</span>
                          </span>
                          <span>{selectedPart.commonPathology}</span>
                        </div>
                      )}

                      {selectedPart.highYieldFact && (
                        <div className="bg-white p-2 rounded border border-zinc-200 text-[11px] text-zinc-800 space-y-1">
                          <div>
                            <span className="font-bold text-black">Clinical Focus: </span>
                            {selectedPart.highYieldFact}
                          </div>
                          {selectedPart.clinicalPearls &&
                            selectedPart.clinicalPearls.slice(0, 2).map((p, idx) => (
                              <div key={idx} className="text-zinc-600 border-t border-zinc-100 pt-1">
                                • {p}
                              </div>
                            ))}
                        </div>
                      )}

                      {selectedPart.relatedStructures && selectedPart.relatedStructures.length > 0 && (
                        <div className="space-y-1">
                          <span className="font-bold text-zinc-600 text-[10px] uppercase tracking-wider flex items-center gap-1">
                            <GitBranch className="w-3 h-3" />
                            <span>Related 3D Structures</span>
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {selectedPart.relatedStructures.map((rel) => (
                              <button
                                key={rel.rawName}
                                type="button"
                                onClick={() => canvasRef.current?.focusStructure(rel.rawName)}
                                className="px-2 py-0.5 rounded bg-white border border-zinc-200 hover:bg-black hover:text-white text-[10px] font-medium transition-colors"
                                title={rel.relation}
                              >
                                {rel.displayName}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      {selectedPart.wikipediaUrl && (
                        <a
                          href={selectedPart.wikipediaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-700 hover:text-sky-900 underline underline-offset-2"
                        >
                          <span>Read Anatomical Reference</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}

                      {selectedPart.githubSources && selectedPart.githubSources.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {selectedPart.githubSources.map((src) => (
                            <span
                              key={src}
                              className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-zinc-600 text-[9px] font-mono"
                            >
                              {src}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="pt-1 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            onAskTutorWithTopic(
                              `Explain the clinical anatomy and pathology of: ${selectedPart.name}`,
                              `${selectedPart.name} (${selectedPart.latinName})\nOverview: ${selectedPart.description}\n${selectedPart.attachments ? `Relations: ${selectedPart.attachments}\n` : ''}${selectedPart.innervation ? `Innervation: ${selectedPart.innervation}\n` : ''}${selectedPart.bloodSupply ? `Vascular Supply: ${selectedPart.bloodSupply}\n` : ''}${selectedPart.commonPathology ? `Pathology: ${selectedPart.commonPathology}\n` : ''}Clinical Pearl: ${selectedPart.highYieldFact}`
                            )
                          }
                          className="flex-1 py-1.5 px-2 bg-black hover:bg-zinc-800 text-white rounded text-xs font-medium flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Study in Tutor</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onSelectSystemForMCQ(activeSystem)}
                          className="py-1.5 px-2.5 border border-zinc-300 hover:border-black text-zinc-800 hover:bg-zinc-100 rounded text-xs font-medium flex items-center gap-1 transition-colors"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                          <span>MCQs</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleIsolateSelected}
                          className="py-1.5 px-2.5 border border-zinc-300 hover:border-black text-zinc-800 hover:bg-zinc-100 rounded text-xs font-medium transition-colors"
                        >
                          Isolate
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Anatomical Systems Layer Checkboxes */}
                <div className="section space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h3 className="text-xs font-bold text-zinc-700 uppercase tracking-wider">
                      Anatomical Systems
                    </h3>
                    <div className="flex items-center gap-1.5 text-[11px] flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveLayers(DEFAULT_ACTIVE_LAYERS);
                          setShowFascia(false);
                        }}
                        className="text-zinc-800 hover:text-black font-semibold"
                      >
                        Full Ecorché
                      </button>
                      <span className="text-zinc-300">•</span>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveLayers({
                            muscles: false,
                            skeleton: true,
                            organs: false,
                            nervous: false,
                            circulatory: false,
                            lymphatic: false,
                            joints: true,
                          })
                        }
                        className="text-zinc-500 hover:text-black font-medium"
                      >
                        Skeleton
                      </button>
                      <span className="text-zinc-300">•</span>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveLayers({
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
                        type="button"
                        onClick={() =>
                          setActiveLayers({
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
                        Off
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-1.5">
                    {(
                      [
                        ['muscles', 'Muscular System'],
                        ['skeleton', 'Skeletal System'],
                        ['organs', 'Internal Organs (Viscera)'],
                        ['nervous', 'Nervous System'],
                        ['circulatory', 'Cardiovascular System'],
                        ['lymphatic', 'Lymphatic System'],
                        ['joints', 'Joints & Ligaments'],
                      ] as [AnatomicalLayerKey, string][]
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="flex items-center gap-2.5 p-2 bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 rounded-lg cursor-pointer text-xs font-medium text-zinc-800 transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={activeLayers[key]}
                          onChange={() => toggleLayer(key)}
                          className="w-4 h-4 accent-black rounded"
                        />
                        <span>{label}</span>
                      </label>
                    ))}

                    <label className="flex items-center justify-between gap-2.5 p-2 bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg cursor-pointer text-xs font-medium text-sky-900 transition-colors">
                      <span className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={showFascia}
                          onChange={(e) => setShowFascia(e.target.checked)}
                          className="w-4 h-4 accent-sky-700 rounded"
                        />
                        <span>Fascia &amp; Membranes (Translucent)</span>
                      </span>
                    </label>
                  </div>
                </div>

                {/* Dissection Controls */}
                <div className="section space-y-2 border-t border-zinc-100 pt-3">
                  <h3 className="text-xs font-bold text-zinc-700 uppercase tracking-wider">
                    Dissection Controls
                  </h3>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={handleIsolateSelected}
                      disabled={!selectedPart}
                      className="py-1.5 px-2.5 border border-zinc-300 hover:border-black text-zinc-800 disabled:opacity-40 disabled:pointer-events-none hover:bg-zinc-50 rounded-lg text-xs font-semibold transition-colors"
                    >
                      Isolate Selected
                    </button>

                    <button
                      type="button"
                      onClick={handleShowAllStructures}
                      className="py-1.5 px-2.5 border border-zinc-300 hover:border-black text-zinc-800 hover:bg-zinc-50 rounded-lg text-xs font-semibold transition-colors"
                    >
                      Show All Parts
                    </button>
                  </div>

                  {/* Imperative 60fps Exploded Separation Slider (commits React state only on release) */}
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-zinc-700">
                      <span>Exploded Separation:</span>
                      <span
                        ref={explodeBadgeRef}
                        data-testid="explode-badge"
                        className="font-mono bg-zinc-100 px-1.5 py-0.5 rounded border border-zinc-200"
                      >
                        {Math.round(explodedProgress * 100)}%
                      </span>
                    </div>
                    <input
                      ref={explodeSliderRef}
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      defaultValue={explodedProgress}
                      onInput={(e) => {
                        const val = parseFloat((e.target as HTMLInputElement).value);
                        if (explodeBadgeRef.current) {
                          explodeBadgeRef.current.textContent = `${Math.round(val * 100)}%`;
                        }
                        canvasRef.current?.setExplodedLevel(val);
                      }}
                      onPointerUp={(e) =>
                        setExplodedProgress(parseFloat((e.currentTarget as HTMLInputElement).value))
                      }
                      onTouchEnd={(e) =>
                        setExplodedProgress(parseFloat((e.currentTarget as HTMLInputElement).value))
                      }
                      onKeyUp={(e) =>
                        setExplodedProgress(parseFloat((e.currentTarget as HTMLInputElement).value))
                      }
                      onBlur={(e) =>
                        setExplodedProgress(parseFloat((e.currentTarget as HTMLInputElement).value))
                      }
                      aria-label="Exploded anatomical separation"
                      className="w-full accent-black cursor-pointer h-1.5 bg-zinc-200 rounded-lg"
                    />
                    <div className="grid grid-cols-4 gap-1 text-[10px] font-semibold">
                      {[0, 0.35, 0.7, 1].map((preset) => {
                        const isActive = Math.abs(explodedProgress - preset) < 0.04;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => applyExplodePreset(preset)}
                            className={`py-1 rounded border transition-colors ${
                              isActive
                                ? 'bg-black text-white border-black'
                                : 'bg-zinc-50 hover:bg-zinc-100 text-zinc-700 border-zinc-200'
                            }`}
                          >
                            {Math.round(preset * 100)}%
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Render Modes */}
                  <div className="space-y-1 pt-1">
                    <span className="text-[11px] font-bold text-zinc-700 block">
                      Visual Render Mode:
                    </span>
                    <div className="grid grid-cols-3 gap-1 bg-zinc-100 p-1 rounded-lg border border-zinc-200 text-xs font-semibold">
                      {(
                        [
                          ['realistic', 'Realistic'],
                          ['xray', 'X-Ray'],
                          ['wireframe', 'Wireframe'],
                        ] as const
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setRenderMode(mode)}
                          className={`py-1 rounded transition-colors ${
                            renderMode === mode
                              ? 'bg-black text-white shadow-sm'
                              : 'text-zinc-600 hover:text-black'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {!selectedPart && (
                  <div className="section space-y-2 border-t border-zinc-100 pt-3">
                    <h3 className="text-xs font-bold text-zinc-700 uppercase tracking-wider">
                      Selected Anatomy
                    </h3>
                    <div
                      id="info"
                      className="bg-zinc-50 border border-zinc-200 p-3 rounded-lg text-xs leading-relaxed text-zinc-500 italic"
                    >
                      Click any structure in the 3D viewport or switch between Male Body and Female Body to inspect sexual dimorphism, HuBMAP female pelvic organs, and clinical notes.
                    </div>
                  </div>
                )}
              </div>

              <div
                id="status"
                className="text-[11px] text-zinc-500 border-t border-zinc-100 pt-3 leading-normal space-y-1"
              >
                <div>{statusMessage}</div>
                <div className="text-[10px] text-zinc-400">
                  Full-Body 7-System &amp; Muscular 3D Atlas
                </div>
              </div>
            </aside>
          </div>

          {/* Pre-Rebuild Clinical System Overview, Interactive Parts Matrix & PartDossier */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start pt-1">
            <div className={`${selectedDossierPart ? 'lg:col-span-7' : 'lg:col-span-12'} bg-white border border-zinc-200 rounded-xl p-5 shadow-sm space-y-4`}>
              <div className="flex flex-col md:flex-row gap-5 items-start">
                <div className="w-full md:w-44 h-52 rounded-xl bg-zinc-50 border border-zinc-200 shrink-0 flex items-center justify-center group">
                  <SystemCardPreview systemId={activeSystem.id} accent={activeSystem.accent} />
                </div>

                <div className="flex-1 space-y-3 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xl" aria-hidden="true">{activeSystem.icon}</span>
                      <div>
                        <h2 className="text-base sm:text-lg font-extrabold text-zinc-900">
                          {activeSystem.name}
                        </h2>
                        <p className="text-xs text-zinc-500">{activeSystem.shortSummary}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectSystemForTutor(activeSystem)}
                        className="px-3 py-1.5 rounded-lg bg-black hover:bg-zinc-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Study System in Tutor</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectSystemForMCQ(activeSystem)}
                        className="px-3 py-1.5 rounded-lg border border-zinc-300 hover:border-black text-zinc-800 hover:bg-zinc-50 text-xs font-semibold flex items-center gap-1.5 transition-colors"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        <span>Practice System MCQs</span>
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-zinc-700 leading-relaxed">
                    {activeSystem.fullOverview}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="bg-zinc-50 border border-zinc-200 rounded-lg p-3 space-y-1.5">
                      <div className="font-bold text-zinc-900 uppercase tracking-wider text-[10px]">
                        Primary Physiological Functions
                      </div>
                      <ul className="space-y-1 text-zinc-700">
                        {activeSystem.primaryFunctions.map((fn, idx) => (
                          <li key={idx} className="flex items-start gap-1.5">
                            <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                            <span>{fn}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="bg-amber-50/60 border border-amber-200 rounded-lg p-3 space-y-1.5">
                      <div className="font-bold text-amber-950 uppercase tracking-wider text-[10px] flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5 text-amber-700" />
                        <span>High-Yield Clinical &amp; USMLE Pearls</span>
                      </div>
                      <p className="text-[11px] text-amber-950 leading-relaxed font-medium">
                        {activeSystem.highYieldUSMLE}
                      </p>
                    </div>
                  </div>

                  {/* Key Anatomical Parts Launcher */}
                  <div className="space-y-1.5 pt-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 block">
                      Key Anatomical Parts ({activeSystem.parts.length}) — Click to Focus in 3D &amp; Open Clinical Dossier:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {activeSystem.parts.map((part) => {
                        const isPartActive = selectedDossierPart?.id === part.id;
                        return (
                          <button
                            key={part.id}
                            type="button"
                            onClick={() => handleInspectSystemPart(part)}
                            className={`px-2.5 py-1 rounded-lg border text-xs font-medium transition-colors flex items-center gap-1.5 ${
                              isPartActive
                                ? 'bg-black text-white border-black'
                                : 'bg-zinc-50 text-zinc-800 border-zinc-200 hover:bg-zinc-100 hover:border-zinc-400'
                            }`}
                          >
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: part.color }}
                            />
                            <span>{part.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {selectedDossierPart && (
              <div className="lg:col-span-5">
                <PartDossier
                  part={selectedDossierPart}
                  system={activeSystem}
                  onClose={() => setSelectedDossierPart(null)}
                  onFocusRelatedStructure={(rawName) => canvasRef.current?.focusStructure(rawName)}
                  onAskTutor={(topic) =>
                    onAskTutorWithTopic(
                      topic,
                      `${selectedDossierPart.name} (${selectedDossierPart.latinName})\nSystem: ${activeSystem.name}\n${selectedDossierPart.description}\n${selectedDossierPart.attachments ? `Relations: ${selectedDossierPart.attachments}\n` : ''}${selectedDossierPart.innervation ? `Innervation: ${selectedDossierPart.innervation}\n` : ''}${selectedDossierPart.bloodSupply ? `Vascular Supply: ${selectedDossierPart.bloodSupply}\n` : ''}Biomechanical Role: ${selectedDossierPart.mechanicalRole}\nHigh-Yield: ${selectedDossierPart.highYieldFact}`
                    )
                  }
                  onPracticeMCQ={() => onSelectSystemForMCQ(activeSystem)}
                />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
