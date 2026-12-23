import React, {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { MeshBVH } from 'three-mesh-bvh';
import { safeFetchJson } from '../utils/safeFetch';
import { AnatomyPartDef } from '../utils/anatomyData';
import { lookupMaleTa2Entry } from '../utils/anatomyTA2Aliases';
import {
  BodySex,
  FemaleCatalogEntry,
  FEMALE_PART_CLINICAL_NOTES,
  cleanFemaleMeshName,
  getFemaleTa2LookupKeys,
  mapFemaleGroupToLayer,
} from '../utils/femaleAnatomyCatalog';
import {
  AlertTriangle,
  ChevronRight,
  Crosshair,
  Eye,
  Keyboard,
  RotateCw,
  Tag,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  PhysioRegionId,
  doesMeshMatchPhysioRegion,
  getPhysioRegionDef,
} from '../utils/physioFilter';

export type AnatomicalLayerKey =
  | 'skin'
  | 'muscles'
  | 'skeleton'
  | 'organs'
  | 'nervous'
  | 'circulatory'
  | 'lymphatic'
  | 'joints';

export type CameraViewPreset = 'front' | 'side' | 'back' | 'top' | 'perspective';

export interface AnatomyCanvas3DHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  toggleRotate: () => void;
  resetView: () => void;
  setView: (view: CameraViewPreset) => void;
  isolateCurrentPart: () => void;
  showAllStructures: () => void;
  unhideAll: () => void;
  hideSelectedPart: () => void;
  zoomToSelectedPart: () => void;
  focusRegion: (regionId: PhysioRegionId) => void;
  focusStructure: (meshId: string, layerId?: AnatomicalLayerKey) => void;
  setExplodedProgress: (progress: number) => void;
  setSuperficialOpacity: (opacity: number) => void;
}

export interface AnatomyCanvas3DProps {
  bodySex?: BodySex;
  onSelectPart: (part: AnatomyPartDef | null) => void;
  /** Called only when the user taps the callout name pill to open the detail info box */
  onOpenPartDetails?: (part: AnatomyPartDef) => void;
  selectedPart: AnatomyPartDef | null;
  activeLayers: Record<AnatomicalLayerKey, boolean>;
  renderMode: 'realistic' | 'xray' | 'wireframe';
  onStatusUpdate?: (status: string) => void;
  isolatedPartId?: string | null;
  onIsolatePart?: (partId: string | null) => void;
  /** When true, dims all surrounding layers to 15% opacity while keeping selected structure opaque */
  fadeOthers?: boolean;
  onToggleFadeOthers?: (fade: boolean) => void;
  showPartLabels?: boolean;
  onTogglePartLabels?: (show: boolean) => void;
  /** Initial / fallback opacity for superficial muscle layer (0.05..1) */
  superficialOpacity?: number;
  /** When true, peels away superficial muscle layer to reveal deep joints, ligaments & nerves */
  peelSuperficial?: boolean;
  /** When true, displays the separated translucent fascia overlay from muscular.glb (hidden by default) */
  showFascia?: boolean;
  /** Clinical physiotherapy region filter for highlight & framing */
  regionFilter?: PhysioRegionId;
}

export type ExplodeTier =
  | 'skin'
  | 'fascia'
  | 'superficial_muscle'
  | 'deep_muscle'
  | 'viscera'
  | 'joints'
  | 'skeleton';

interface StructureRecord {
  id: string; // raw mesh name / originalName
  cleanName: string;
  layer: AnatomicalLayerKey;
  explodeTier: ExplodeTier;
  isSkinMesh: boolean;
  isFasciaMesh?: boolean;
  geometry: THREE.BufferGeometry & { boundsTree?: MeshBVH };
  batchMesh?: THREE.BatchedMesh;
  instanceId: number;
  isInstancedJoint?: boolean;
  baseWorldMatrix: THREE.Matrix4;
  currentWorldMatrix: THREE.Matrix4;
  baseColor: THREE.Color;
  localCenter: THREE.Vector3;
  worldCenter: THREE.Vector3;
  baseWorldBox: THREE.Box3;
  worldBox: THREE.Box3;
  radialDir: THREE.Vector3;
  visible: boolean;
  matchesRegion: boolean;
  bboxCenterY: number;
  bboxCenterAbsX: number;
  baseOpacity?: number;
}

interface LayerBatchEntry {
  layerId: AnatomicalLayerKey;
  batch?: THREE.BatchedMesh;
  instanced?: THREE.InstancedMesh;
  material: THREE.MeshStandardMaterial;
  records: StructureRecord[];
}

interface BvhTask {
  geometry: THREE.BufferGeometry & { boundsTree?: MeshBVH };
  sessionId: number;
}

const LAYER_CONFIGS: {
  id: AnatomicalLayerKey;
  name: string;
  file: string;
  defaultColor: number;
}[] = [
  { id: 'skeleton', name: 'Skeletal System', file: '/models/skeletal.glb', defaultColor: 0xe8ecef },
  { id: 'organs', name: 'Internal Organs', file: '/models/visceral.glb', defaultColor: 0xc96f5d },
  { id: 'muscles', name: 'Muscular System', file: '/models/muscular.glb', defaultColor: 0xc2410c },
  { id: 'nervous', name: 'Nervous System', file: '/models/nervous.glb', defaultColor: 0xeab308 },
  { id: 'circulatory', name: 'Circulatory System', file: '/models/cardiovascular.glb', defaultColor: 0xdc2626 },
  { id: 'lymphatic', name: 'Lymphatic System', file: '/models/lymphatic.glb', defaultColor: 0x10b981 },
  { id: 'joints', name: 'Joints & Ligaments', file: '/models/joints.glb', defaultColor: 0x38bdf8 },
];

const BODY_CENTER = new THREE.Vector3(0, 0.95, 0);
const DEFAULT_CAMERA_DIST = 2.45;
const MAX_DPR = 2;
const FADE_OTHERS_OPACITY = 0.15;
const LABEL_POOL_SIZE_DESKTOP = 18;
const LABEL_POOL_SIZE_MOBILE = 10;
const CALLOUT_THROTTLE_MS_MOBILE = 33;
const CALLOUT_THROTTLE_MS_DESKTOP = 16;
const LABEL_THROTTLE_MS_MOBILE = 120;
const LABEL_THROTTLE_MS_DESKTOP = 80;
const BVH_TIME_BUDGET_MS = 5;

const STAGED_EXPLODE_TIERS: Record<
  ExplodeTier,
  { start: number; end: number; maxDist: number }
> = {
  skin: { start: 0.0, end: 0.45, maxDist: 0.72 },
  fascia: { start: 0.0, end: 0.52, maxDist: 0.56 },
  superficial_muscle: { start: 0.1, end: 0.68, maxDist: 0.46 },
  deep_muscle: { start: 0.28, end: 0.84, maxDist: 0.28 },
  viscera: { start: 0.36, end: 0.9, maxDist: 0.2 },
  joints: { start: 0.48, end: 0.95, maxDist: 0.12 },
  skeleton: { start: 0.62, end: 1.0, maxDist: 0.07 },
};

const DEEP_MUSCLE_PATTERN =
  /deep|profund|intermedius|minimus|brevis|rotator|supraspinatus|infraspinatus|subscapularis|teres|multifidus|rotatores|interspinal|intertransvers|semispinalis|longissimus|iliocostalis|spinalis|scalene|longus colli|longus capitis|suboccipit|transversus|internal oblique|quadratus lumborum|iliopsoas|psoas|iliacus|piriformis|obturator|gemell|quadratus femoris|pectineus|brachialis|supinator|pronator|anconeus|popliteus|soleus|tibialis posterior|flexor digitorum longus|flexor hallucis longus|interosse|lumbrical|intercostal|diaphragm|pelvic floor|levator ani|coccygeus|bursa|ligament|capsule|cartilage/i;

function classifyExplodeTier(
  layer: AnatomicalLayerKey,
  rawName: string,
  isSkinMesh: boolean,
  isFasciaMesh: boolean
): ExplodeTier {
  if (isSkinMesh) return 'skin';
  if (isFasciaMesh) return 'fascia';
  if (layer === 'muscles') {
    return DEEP_MUSCLE_PATTERN.test(rawName) ? 'deep_muscle' : 'superficial_muscle';
  }
  if (layer === 'skeleton') return 'skeleton';
  if (layer === 'joints') return 'joints';
  return 'viscera';
}

function getStagedExplodeDistance(tier: ExplodeTier, progress: number): number {
  const cfg = STAGED_EXPLODE_TIERS[tier];
  if (progress <= cfg.start) return 0;
  const raw = Math.min(1, (progress - cfg.start) / (cfg.end - cfg.start));
  const eased = raw * raw * (3 - 2 * raw); // smoothstep
  return eased * cfg.maxDist;
}

const LAYER_ACCENT_COLOR: Record<AnatomicalLayerKey, string> = {
  skin: '#38bdf8',
  skeleton: '#fbbf24',
  muscles: '#f43f5e',
  organs: '#10b981',
  circulatory: '#ef4444',
  nervous: '#a855f7',
  lymphatic: '#22c55e',
  joints: '#fb923c',
};

// Reusable scratch math objects (zero GC allocations during animation, explode, or raycasting)
const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpVecC = new THREE.Vector3();
const _tmpMatA = new THREE.Matrix4();
const _tmpInvMat = new THREE.Matrix4();
const _tmpTransMat = new THREE.Matrix4();
const _tmpZeroScaleMat = new THREE.Matrix4().makeScale(0, 0, 0);
const _tmpRay = new THREE.Ray();
const _tmpColor = new THREE.Color();
const _tmpFrustum = new THREE.Frustum();
const _tmpProjScreenMat = new THREE.Matrix4();
const _tmpHitPoint = new THREE.Vector3();
const _tmpSize = new THREE.Vector2();

const XRAY_BONE_COLOR = new THREE.Color(0xebf8ff);
const XRAY_ORGAN_COLOR = new THREE.Color(0x60a5fa);
const XRAY_SOFT_COLOR = new THREE.Color(0x38bdf8);
const XRAY_DIM_COLOR = new THREE.Color(0x1e293b);

function getIsMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.innerWidth < 768 ||
    Boolean(window.matchMedia?.('(pointer: coarse)').matches)
  );
}

function getCappedPixelRatio(): number {
  if (typeof window === 'undefined') return 1;
  return Math.min(window.devicePixelRatio || 1, MAX_DPR);
}

/**
 * Normalizes a GLB geometry to a consistent indexed (position + normal) signature
 * so all meshes in an anatomical layer pack into a single THREE.BatchedMesh draw call.
 */
function normalizeGeometryForBatch(
  src: THREE.BufferGeometry
): THREE.BufferGeometry & { boundsTree?: MeshBVH } {
  const geo = src.clone() as THREE.BufferGeometry & { boundsTree?: MeshBVH };

  // Strip unused attributes so every geometry shares exact attributes: position + normal
  for (const attrName of Object.keys(geo.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal') {
      geo.deleteAttribute(attrName);
    }
  }

  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
  }

  if (!geo.index && geo.attributes.position) {
    const count = geo.attributes.position.count;
    const indices = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
    for (let i = 0; i < count; i++) indices[i] = i;
    geo.setIndex(new THREE.BufferAttribute(indices, 1));
  }

  if (!geo.boundingBox) geo.computeBoundingBox();
  if (!geo.boundingSphere) geo.computeBoundingSphere();

  return geo;
}

/**
 * Reverses triangle winding on a cloned indexed geometry so mirrored GLB nodes
 * with negative-determinant scale (e.g. Z-Anatomy left-side [-1, -1, -1]) keep
 * gl_FrontFacing=true and outward PBR normals identical to their right-side pair.
 */
function flipGeometryWinding(
  src: THREE.BufferGeometry & { boundsTree?: MeshBVH }
): THREE.BufferGeometry & { boundsTree?: MeshBVH } {
  const geo = src.clone() as THREE.BufferGeometry & { boundsTree?: MeshBVH };
  const idx = geo.index;
  if (idx) {
    const arr = idx.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    idx.needsUpdate = true;
  }
  return geo;
}

function extractBaseColor(
  mat: THREE.Material | THREE.Material[] | undefined,
  fallbackHex: number
): THREE.Color {
  const m = Array.isArray(mat) ? mat[0] : mat;
  if (m && (m as THREE.MeshStandardMaterial).color) {
    return (m as THREE.MeshStandardMaterial).color.clone();
  }
  return new THREE.Color(fallbackHex);
}

function disposeSceneResources(root: THREE.Object3D | null | undefined): void {
  if (!root) return;
  root.traverse((obj) => {
    const batched = obj as THREE.BatchedMesh;
    if (batched.isBatchedMesh) {
      batched.dispose();
    }
    const inst = obj as THREE.InstancedMesh;
    if (inst.isInstancedMesh) {
      inst.geometry?.dispose();
    }
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    const mat = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m?.dispose());
    } else if (mat) {
      mat.dispose();
    }
  });
}

function isFasciaMaterial(mat: THREE.Material | THREE.Material[] | undefined): boolean {
  const m = Array.isArray(mat) ? mat[0] : mat;
  return Boolean(m?.name && m.name.trim().toLowerCase() === 'fascia');
}

function createFasciaMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.25,
    metalness: 0.02,
    side: THREE.FrontSide,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    emissive: new THREE.Color(0x38bdf8),
    emissiveIntensity: 0.08,
  });
}

function createLayerMaterial(layerId: AnatomicalLayerKey): THREE.MeshStandardMaterial {
  const isSkin = layerId === 'skin';
  return new THREE.MeshStandardMaterial({
    // Keep white base so BatchedMesh / InstancedMesh per-instance color stays exact
    color: 0xffffff,
    roughness: layerId === 'skeleton' ? 0.55 : layerId === 'muscles' ? 0.58 : isSkin ? 0.45 : 0.44,
    metalness: layerId === 'skeleton' ? 0.06 : 0.04,
    side: isSkin ? THREE.FrontSide : THREE.DoubleSide,
    transparent: isSkin,
    opacity: isSkin ? 0.24 : 1.0,
    depthWrite: !isSkin,
    emissive: isSkin ? new THREE.Color(0xd98c6a) : new THREE.Color(0x000000),
    emissiveIntensity: isSkin ? 0.14 : 0,
  });
}

const AnatomyCanvas3DImpl = forwardRef<AnatomyCanvas3DHandle, AnatomyCanvas3DProps>(
  (
    {
      bodySex = 'male',
      onSelectPart,
      onOpenPartDetails,
      selectedPart,
      activeLayers,
      renderMode,
      onStatusUpdate,
      isolatedPartId,
      onIsolatePart,
      fadeOthers = false,
      onToggleFadeOthers,
      showPartLabels: propShowPartLabels,
      onTogglePartLabels,
      superficialOpacity: propSuperficialOpacity = 1,
      peelSuperficial = false,
      showFascia = false,
      regionFilter = 'all',
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    // Direct-DOM Callout Line refs (zero React re-renders during orbit, zoom, explode)
    const calloutSvgRef = useRef<SVGSVGElement>(null);
    const calloutLine1Ref = useRef<SVGLineElement>(null);
    const calloutLine2Ref = useRef<SVGLineElement>(null);
    const calloutDotRef = useRef<SVGCircleElement>(null);
    const calloutRingRef = useRef<SVGCircleElement>(null);
    const calloutBtnRef = useRef<HTMLButtonElement>(null);
    const calloutGroupRef = useRef<HTMLDivElement>(null);
    const calloutFadeBtnRef = useRef<HTMLButtonElement>(null);
    const calloutIsolateBtnRef = useRef<HTMLButtonElement>(null);
    const calloutBadgeDotRef = useRef<HTMLSpanElement>(null);
    const calloutNameRef = useRef<HTMLSpanElement>(null);

    // Pooled direct-DOM ambient label refs
    const isMobileRef = useRef<boolean>(getIsMobileDevice());
    const labelPoolSize = isMobileRef.current ? LABEL_POOL_SIZE_MOBILE : LABEL_POOL_SIZE_DESKTOP;
    const labelPoolRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const labelPoolRecordRef = useRef<(StructureRecord | null)[]>([]);

    // Three.js core refs
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const masterGroupRef = useRef<THREE.Group | null>(null);
    const highlightMeshRef = useRef<THREE.Mesh | null>(null);
    const layerBatchesRef = useRef<Map<AnatomicalLayerKey, LayerBatchEntry>>(new Map());
    const fasciaBatchRef = useRef<LayerBatchEntry | null>(null);
    const recordsRef = useRef<StructureRecord[]>([]);
    const ownedGeometriesRef = useRef<(THREE.BufferGeometry & { boundsTree?: MeshBVH })[]>([]);
    const hiddenIdsRef = useRef<Set<string>>(new Set());

    // Selected structure tracking (decoupled from React)
    const selectedRecordRef = useRef<StructureRecord | null>(null);
    const selectedAnchorLocalRef = useRef<THREE.Vector3>(new THREE.Vector3());
    const selectedPartObjRef = useRef<AnatomyPartDef | null>(null);
    const isolatedRecordRef = useRef<StructureRecord | null>(null);

    // Non-blocking BVH background build queue
    const bvhQueueRef = useRef<BvhTask[]>([]);
    const bvhTimerRef = useRef<number | null>(null);

    // Dictionaries
    const definitionsRef = useRef<Record<string, string>>({});
    const lexiconRef = useRef<Record<string, { la?: string; official?: boolean }>>({});
    const systemsMapRef = useRef<Record<string, string[]>>({});
    const ta2DictionaryRef = useRef<
      Record<string, { id?: string; en?: string; la?: string; fr?: string; es?: string; pt?: string; it?: string }>
    >({});

    // Minimal React UI state (only for toolbar buttons / modals / recovery)
    const [hiddenCount, setHiddenCount] = useState(0);
    const [showPartLabels, setShowPartLabels] = useState<boolean>(
      propShowPartLabels !== undefined ? propShowPartLabels : false
    );
    const showPartLabelsRef = useRef(showPartLabels);
    showPartLabelsRef.current = showPartLabels;

    const [isRotating, setIsRotating] = useState(false);
    const isRotatingRef = useRef(false);
    const [loadedLayersCount, setLoadedLayersCount] = useState(0);
    const [totalLayersCount, setTotalLayersCount] = useState(LAYER_CONFIGS.length);
    const [showShortcutsModal, setShowShortcutsModal] = useState(false);
    const [contextLost, setContextLost] = useState(false);
    const [webglError, setWebglError] = useState<string | null>(null);
    const [viewportNonce, setViewportNonce] = useState(0);
    const contextLostRef = useRef(false);

    // Imperative slider refs (never re-render React on drag!)
    const explodedProgressRef = useRef<number>(0);
    const superficialOpacityRef = useRef<number>(propSuperficialOpacity);
    const peelSuperficialRef = useRef<boolean>(peelSuperficial);
    peelSuperficialRef.current = peelSuperficial;
    const showFasciaRef = useRef<boolean>(showFascia);
    showFasciaRef.current = showFascia;
    const regionFilterRef = useRef<PhysioRegionId>(regionFilter);
    regionFilterRef.current = regionFilter;

    // Refs for stable callbacks/props inside Three.js event loop
    const bodySexRef = useRef<BodySex>(bodySex);
    bodySexRef.current = bodySex;
    const femaleCatalogRef = useRef<Map<string, FemaleCatalogEntry>>(new Map());
    const femaleCatalogListRef = useRef<FemaleCatalogEntry[]>([]);
    const loadedMaleLayersRef = useRef<Set<AnatomicalLayerKey>>(new Set());
    const loadingMaleLayersRef = useRef<Set<AnatomicalLayerKey>>(new Set());
    const modelSessionIdRef = useRef<number>(0);
    const dracoLoaderRef = useRef<DRACOLoader | null>(null);
    const gltfLoaderRef = useRef<GLTFLoader | null>(null);
    const cameraAnimRef = useRef<{ targetLook: THREE.Vector3; targetPos: THREE.Vector3 } | null>(null);
    const pendingFocusRef = useRef<{ id: string; layer?: AnatomicalLayerKey } | null>(null);

    const onSelectPartRef = useRef(onSelectPart);
    onSelectPartRef.current = onSelectPart;
    const onOpenPartDetailsRef = useRef(onOpenPartDetails);
    onOpenPartDetailsRef.current = onOpenPartDetails;
    const onIsolatePartRef = useRef(onIsolatePart);
    onIsolatePartRef.current = onIsolatePart;
    const fadeOthersRef = useRef<boolean>(fadeOthers);
    fadeOthersRef.current = fadeOthers;
    const onToggleFadeOthersRef = useRef(onToggleFadeOthers);
    onToggleFadeOthersRef.current = onToggleFadeOthers;
    const isolatedPartIdRef = useRef<string | null | undefined>(isolatedPartId);
    isolatedPartIdRef.current = isolatedPartId;
    const onStatusUpdateRef = useRef(onStatusUpdate);
    onStatusUpdateRef.current = onStatusUpdate;
    const activeLayersRef = useRef(activeLayers);
    activeLayersRef.current = activeLayers;
    const renderModeRef = useRef(renderMode);
    renderModeRef.current = renderMode;

    // Frame-demand scheduler & overlay throttlers
    const framesToRenderRef = useRef<number>(0);
    const lastCalloutUpdateRef = useRef<number>(0);
    const lastLabelUpdateRef = useRef<number>(0);
    const calloutDirtyRef = useRef<boolean>(false);
    const labelsDirtyRef = useRef<boolean>(false);

    const requestFrames = useCallback((count = 30) => {
      framesToRenderRef.current = Math.max(framesToRenderRef.current, count);
      calloutDirtyRef.current = true;
      labelsDirtyRef.current = true;
    }, []);

    useEffect(() => {
      if (propShowPartLabels !== undefined) {
        setShowPartLabels(propShowPartLabels);
      }
    }, [propShowPartLabels]);

    // Sync props into imperative refs cleanly
    useEffect(() => {
      superficialOpacityRef.current = propSuperficialOpacity;
    }, [propSuperficialOpacity]);

    // Load medical dictionaries once on mount
    useEffect(() => {
      let active = true;
      const controller = new AbortController();
      async function loadDicts() {
        try {
          const [defsRes, lexRes, sysRes, ta2Res] = await Promise.all([
            safeFetchJson<Record<string, string>>('/data/definitions.json', { timeoutMs: 12000, signal: controller.signal }),
            safeFetchJson<Record<string, { la?: string; official?: boolean }>>('/data/lexicon.json', { timeoutMs: 12000, signal: controller.signal }),
            safeFetchJson<Record<string, string[]>>('/data/systems.json', { timeoutMs: 12000, signal: controller.signal }),
            safeFetchJson<Record<string, { id?: string; en?: string; la?: string; fr?: string; es?: string; pt?: string; it?: string }>>('/data/ta2_dictionary.json', { timeoutMs: 12000, signal: controller.signal }),
          ]);
          if (!active) return;
          if (defsRes.ok && defsRes.data) definitionsRef.current = defsRes.data;
          if (lexRes.ok && lexRes.data) lexiconRef.current = lexRes.data;
          if (sysRes.ok && sysRes.data) systemsMapRef.current = sysRes.data;
          if (ta2Res.ok && ta2Res.data) ta2DictionaryRef.current = ta2Res.data;
        } catch (err) {
          console.warn('Could not load anatomical definitions JSON:', err);
        }
      }
      loadDicts();
      return () => {
        active = false;
        controller.abort();
      };
    }, []);

    const cleanMeshName = useCallback((rawName: string) => {
      if (bodySexRef.current === 'female') {
        return cleanFemaleMeshName(rawName, femaleCatalogRef.current);
      }
      return rawName
        .replace(/^\(|\)$/g, '')
        .replace(/\.l$/i, ' (Left)')
        .replace(/\.r$/i, ' (Right)')
        .replace(/[_]+/g, ' ')
        .trim();
    }, []);

    const getPartDossierInfo = useCallback(
      (meshName: string, layerId: AnatomicalLayerKey): AnatomyPartDef => {
        const isFemale = bodySexRef.current === 'female';
        const cleaned = cleanMeshName(meshName);
        const bareName = meshName.replace(/\.[lr]$/i, '').replace(/^\(|\)$/g, '').trim();

        const femaleClinical = isFemale ? FEMALE_PART_CLINICAL_NOTES[meshName] : undefined;
        const femaleCatalogItem = isFemale ? femaleCatalogRef.current.get(meshName) : undefined;

        const lexEntry =
          lexiconRef.current[meshName] ||
          lexiconRef.current[bareName] ||
          lexiconRef.current[`(${bareName})`];

        let ta2Entry:
          | { id?: string; en?: string; la?: string; fr?: string; es?: string; pt?: string; it?: string }
          | undefined;
        if (isFemale) {
          for (const key of getFemaleTa2LookupKeys(meshName, cleaned)) {
            if (ta2DictionaryRef.current[key]) {
              ta2Entry = ta2DictionaryRef.current[key];
              break;
            }
          }
        } else {
          ta2Entry = lookupMaleTa2Entry(meshName, cleaned, ta2DictionaryRef.current);
        }

        const latinName = femaleClinical?.latinName || ta2Entry?.la || lexEntry?.la || `${cleaned} Humani`;
        const ta2Id = ta2Entry?.id ? `TA2: ${ta2Entry.id}` : undefined;
        const translations = ta2Entry
          ? { es: ta2Entry.es, fr: ta2Entry.fr, pt: ta2Entry.pt, it: ta2Entry.it }
          : undefined;

        let defText =
          femaleClinical?.description ||
          definitionsRef.current[meshName] ||
          definitionsRef.current[bareName] ||
          definitionsRef.current[`(${bareName})`] ||
          definitionsRef.current[cleaned.replace(/\s*\((Left|Right)\)$/i, '')];

        if (!defText) {
          defText = `The ${cleaned} is a fundamental structural component of the ${
            femaleCatalogItem?.category?.toLowerCase() || layerId
          } system, providing anatomical coordination, biomechanical integrity, and physiological support.`;
        } else {
          defText = defText.replace(/==.*?==/g, '').replace(/\s+/g, ' ').trim();
        }

        let systemName = femaleCatalogItem?.category || layerId;
        if (!isFemale) {
          for (const [sys, list] of Object.entries(systemsMapRef.current)) {
            if (list.includes(meshName) || list.includes(bareName)) {
              systemName = sys;
              break;
            }
          }
        }

        const highYield =
          femaleClinical?.highYieldFact ||
          `High-yield landmark for clinical assessment, surgical margins, innervations, and regional pathology of the ${systemName} system.`;

        const mappedLayer =
          layerId === 'skin'
            ? 'integumentary'
            : layerId === 'muscles'
            ? 'muscular'
            : layerId === 'skeleton' || layerId === 'joints'
            ? 'skeletal'
            : layerId === 'organs' || layerId === 'lymphatic'
            ? 'visceral'
            : 'nervous_vascular';

        return {
          id: meshName,
          name: cleaned,
          latinName,
          ta2Id,
          translations,
          source: isFemale
            ? 'Human Reference Atlas (HuBMAP), BodyParts3D & MakeHuman (CC BY 4.0)'
            : 'BodyParts3D & Anatomical Standard (CC-BY-SA 4.0)',
          layer: mappedLayer,
          geometryType: 'sphere',
          color: femaleCatalogItem?.color || LAYER_ACCENT_COLOR[layerId],
          position: [0, 0, 0],
          scale: [1, 1, 1],
          explosionDir: [0, 0, 0],
          mechanicalRole: `Primary anatomical unit of the ${systemName} system.`,
          description: defText,
          highYieldFact: highYield,
        };
      },
      [cleanMeshName]
    );
    const getPartDossierInfoRef = useRef(getPartDossierInfo);
    getPartDossierInfoRef.current = getPartDossierInfo;

    // Non-blocking BVH worker loop (<= 5 ms budget per slice)
    const scheduleBvhQueue = useCallback(() => {
      if (bvhTimerRef.current !== null || bvhQueueRef.current.length === 0) return;

      const runSlice = () => {
        bvhTimerRef.current = null;
        const start = performance.now();
        const queue = bvhQueueRef.current;

        while (queue.length > 0 && performance.now() - start < BVH_TIME_BUDGET_MS) {
          const task = queue.shift()!;
          if (task.sessionId !== modelSessionIdRef.current) continue;
          const geo = task.geometry;
          if (!geo.boundsTree && geo.attributes.position && geo.index) {
            try {
              geo.boundsTree = new MeshBVH(geo, { targetLeafSize: 12 });
            } catch {
              // Ignore degenerate geometry gracefully
            }
          }
        }

        if (queue.length > 0) {
          const w = window as Window & {
            requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
          };
          if (typeof w.requestIdleCallback === 'function') {
            bvhTimerRef.current = w.requestIdleCallback(runSlice, { timeout: 60 });
          } else {
            bvhTimerRef.current = window.setTimeout(runSlice, 16);
          }
        }
      };

      bvhTimerRef.current = window.setTimeout(runSlice, 16);
    }, []);

    // Direct-DOM Callout Line updater (zero React setState!)
    const hideCalloutDom = useCallback(() => {
      if (calloutSvgRef.current) calloutSvgRef.current.style.opacity = '0';
      if (calloutGroupRef.current) {
        calloutGroupRef.current.style.opacity = '0';
        calloutGroupRef.current.style.pointerEvents = 'none';
      }
    }, []);

    const updateCalloutDom = useCallback((force = false) => {
      const rec = selectedRecordRef.current;
      const partObj = selectedPartObjRef.current;
      const container = containerRef.current;
      const camera = cameraRef.current;
      const svg = calloutSvgRef.current;
      const group = calloutGroupRef.current;

      if (!rec || !partObj || !rec.visible || !container || !camera || !svg || !group) {
        hideCalloutDom();
        return;
      }

      const now = performance.now();
      const throttle = isMobileRef.current ? CALLOUT_THROTTLE_MS_MOBILE : CALLOUT_THROTTLE_MS_DESKTOP;
      if (!force && now - lastCalloutUpdateRef.current < throttle) return;
      lastCalloutUpdateRef.current = now;
      calloutDirtyRef.current = false;

      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width <= 0 || height <= 0) return;

      // Project exact anchor point on the muscle surface (moves smoothly with explode!)
      _tmpVecA.copy(selectedAnchorLocalRef.current).applyMatrix4(rec.currentWorldMatrix);
      _tmpVecA.project(camera);

      if (_tmpVecA.z > 1.0 || _tmpVecA.z < -1.0) {
        hideCalloutDom();
        return;
      }

      const ax = (_tmpVecA.x * 0.5 + 0.5) * width;
      const ay = (-_tmpVecA.y * 0.5 + 0.5) * height;

      if (ax < -16 || ax > width + 16 || ay < -16 || ay > height + 16) {
        hideCalloutDom();
        return;
      }

      const isRightSide = ax < width * 0.55;
      const dx = isMobileRef.current ? 46 : 74;
      const dy = ay > height * 0.34 ? -44 : 44;
      const elbowX = Math.max(24, Math.min(width - 24, ax + (isRightSide ? dx * 0.65 : -dx * 0.65)));
      const elbowY = Math.max(70, Math.min(height - 78, ay + dy));
      const endX = isRightSide
        ? Math.min(width - 170, elbowX + 26)
        : Math.max(170, elbowX - 26);

      const accent = '#dc2626';

      svg.style.opacity = '1';
      if (calloutLine1Ref.current) {
        calloutLine1Ref.current.setAttribute('x1', ax.toFixed(1));
        calloutLine1Ref.current.setAttribute('y1', ay.toFixed(1));
        calloutLine1Ref.current.setAttribute('x2', elbowX.toFixed(1));
        calloutLine1Ref.current.setAttribute('y2', elbowY.toFixed(1));
        calloutLine1Ref.current.setAttribute('stroke', accent);
      }
      if (calloutLine2Ref.current) {
        calloutLine2Ref.current.setAttribute('x1', elbowX.toFixed(1));
        calloutLine2Ref.current.setAttribute('y1', elbowY.toFixed(1));
        calloutLine2Ref.current.setAttribute('x2', endX.toFixed(1));
        calloutLine2Ref.current.setAttribute('y2', elbowY.toFixed(1));
        calloutLine2Ref.current.setAttribute('stroke', accent);
      }
      if (calloutDotRef.current) {
        calloutDotRef.current.setAttribute('cx', ax.toFixed(1));
        calloutDotRef.current.setAttribute('cy', ay.toFixed(1));
        calloutDotRef.current.setAttribute('fill', accent);
      }
      if (calloutRingRef.current) {
        calloutRingRef.current.setAttribute('cx', ax.toFixed(1));
        calloutRingRef.current.setAttribute('cy', ay.toFixed(1));
        calloutRingRef.current.setAttribute('stroke', accent);
      }

      if (calloutBadgeDotRef.current) {
        calloutBadgeDotRef.current.style.backgroundColor = accent;
      }
      if (calloutNameRef.current && calloutNameRef.current.textContent !== partObj.name) {
        calloutNameRef.current.textContent = partObj.name;
      }

      group.style.opacity = '1';
      group.style.pointerEvents = 'auto';
      group.style.alignItems = isRightSide ? 'flex-start' : 'flex-end';
      const anchorShiftX = isRightSide ? '0%' : '-100%';
      group.style.transform = `translate3d(${endX.toFixed(1)}px, ${elbowY.toFixed(1)}px, 0) translate(${anchorShiftX}, -22%)`;
    }, [hideCalloutDom]);

    // Direct-DOM pooled ambient labels updater (throttled, zero React setState!)
    const clearLabelPoolDom = useCallback(() => {
      const nodes = labelPoolRefs.current;
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        if (node) node.style.display = 'none';
        labelPoolRecordRef.current[i] = null;
      }
    }, []);

    const updateLabelsDom = useCallback((force = false) => {
      if (!showPartLabelsRef.current) {
        clearLabelPoolDom();
        return;
      }
      const container = containerRef.current;
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!container || !camera) return;

      const now = performance.now();
      const throttle = isMobileRef.current ? LABEL_THROTTLE_MS_MOBILE : LABEL_THROTTLE_MS_DESKTOP;
      if (!force && now - lastLabelUpdateRef.current < throttle) return;
      lastLabelUpdateRef.current = now;
      labelsDirtyRef.current = false;

      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width <= 0 || height <= 0) return;

      const target = controls ? controls.target : BODY_CENTER;
      const dist = camera.position.distanceTo(target);
      const poolLimit = labelPoolRefs.current.length;
      const maxLabels = Math.min(poolLimit, dist < 1.65 ? poolLimit : dist < 2.85 ? 10 : 6);
      const minScreenDist = dist < 1.65 ? 74 : dist < 2.85 ? 102 : 128;

      _tmpProjScreenMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      _tmpFrustum.setFromProjectionMatrix(_tmpProjScreenMat);

      const candidates: { rec: StructureRecord; x: number; y: number; dist: number }[] = [];
      const records = recordsRef.current;
      const selectedRec = selectedRecordRef.current;

      for (let i = 0; i < records.length; i++) {
        const rec = records[i];
        if (!rec.visible || rec.isSkinMesh || rec.isFasciaMesh || rec === selectedRec) continue;
        if (!rec.cleanName || /^\?/.test(rec.cleanName)) continue;
        if (!_tmpFrustum.containsPoint(rec.worldCenter)) continue;

        _tmpVecB.copy(rec.worldCenter).project(camera);
        if (_tmpVecB.z >= 1.0 || _tmpVecB.z <= -1.0) continue;

        const sx = (_tmpVecB.x * 0.5 + 0.5) * width;
        const sy = (-_tmpVecB.y * 0.5 + 0.5) * height;
        if (sx < 36 || sx > width - 36 || sy < 56 || sy > height - 48) continue;

        candidates.push({
          rec,
          x: sx,
          y: sy,
          dist: rec.worldCenter.distanceToSquared(camera.position),
        });
      }

      candidates.sort((a, b) => a.dist - b.dist);

      let placed = 0;
      const placedCoords: [number, number][] = [];
      for (let i = 0; i < candidates.length && placed < maxLabels; i++) {
        const cand = candidates[i];
        let overlaps = false;
        for (let j = 0; j < placedCoords.length; j++) {
          const dx = cand.x - placedCoords[j][0];
          const dy = cand.y - placedCoords[j][1];
          if (dx * dx + dy * dy < minScreenDist * minScreenDist) {
            overlaps = true;
            break;
          }
        }
        if (overlaps) continue;

        placedCoords.push([cand.x, cand.y]);
        const node = labelPoolRefs.current[placed];
        if (node) {
          labelPoolRecordRef.current[placed] = cand.rec;
          node.style.display = 'flex';
          node.style.transform = `translate3d(${cand.x.toFixed(0)}px, ${cand.y.toFixed(0)}px, 0) translate(-50%, -100%)`;
          const dot = node.firstElementChild as HTMLSpanElement | null;
          const text = node.lastElementChild as HTMLSpanElement | null;
          if (dot) dot.style.backgroundColor = LAYER_ACCENT_COLOR[cand.rec.layer];
          if (text && text.textContent !== cand.rec.cleanName) text.textContent = cand.rec.cleanName;
        }
        placed++;
      }

      for (let i = placed; i < poolLimit; i++) {
        const node = labelPoolRefs.current[i];
        if (node) node.style.display = 'none';
        labelPoolRecordRef.current[i] = null;
      }
    }, [clearLabelPoolDom]);

    // Update a single record's instance transform inside its BatchedMesh / InstancedMesh
    const writeRecordMatrix = useCallback((rec: StructureRecord, visibleOverride?: boolean) => {
      const show = visibleOverride !== undefined ? visibleOverride : rec.visible;
      if (rec.isInstancedJoint && rec.batchMesh === undefined) {
        const entry = layerBatchesRef.current.get(rec.layer);
        if (entry?.instanced) {
          entry.instanced.setMatrixAt(rec.instanceId, show ? rec.currentWorldMatrix : _tmpZeroScaleMat);
          entry.instanced.instanceMatrix.needsUpdate = true;
        }
        return;
      }
      if (rec.batchMesh) {
        rec.batchMesh.setMatrixAt(rec.instanceId, rec.currentWorldMatrix);
        rec.batchMesh.setVisibleAt(rec.instanceId, show);
      }
    }, []);

    // Refresh selection highlight mesh in O(1) (no full-scene traversal!)
    const applyHighlightRecord = useCallback(
      (rec: StructureRecord | null, hitLocalPoint?: THREE.Vector3) => {
        const prev = selectedRecordRef.current;
        const highlight = highlightMeshRef.current;

        if (prev && prev !== rec) {
          writeRecordMatrix(prev, prev.visible);
        }

        selectedRecordRef.current = rec;

        if (!rec) {
          selectedPartObjRef.current = null;
          if (highlight) highlight.visible = false;
          hideCalloutDom();
          return;
        }

        if (hitLocalPoint) {
          selectedAnchorLocalRef.current.copy(hitLocalPoint);
        } else {
          selectedAnchorLocalRef.current.copy(rec.localCenter);
        }

        if (highlight) {
          highlight.geometry = rec.geometry;
          highlight.matrix.copy(rec.currentWorldMatrix);
          highlight.matrixWorldNeedsUpdate = true;
          highlight.visible = rec.visible;
        }

        // Hide the underlying batched instance so there's zero z-fighting with highlight mesh
        writeRecordMatrix(rec, false);
        updateCalloutDom(true);
      },
      [writeRecordMatrix, hideCalloutDom, updateCalloutDom]
    );

    // Apply exploded offset directly to BatchedMesh/InstancedMesh matrices (zero React re-render!)
    const applyExplodedOffset = useCallback(
      (progress: number) => {
        explodedProgressRef.current = progress;
        const records = recordsRef.current;
        const selectedRec = selectedRecordRef.current;
        const touchedBatches = new Set<THREE.BatchedMesh>();
        let touchedJoints = false;

        for (let i = 0; i < records.length; i++) {
          const rec = records[i];
          if (progress <= 0.001) {
            rec.currentWorldMatrix.copy(rec.baseWorldMatrix);
            rec.worldBox.copy(rec.baseWorldBox);
            rec.worldCenter.copy(rec.localCenter).applyMatrix4(rec.baseWorldMatrix);
          } else {
            const dist = getStagedExplodeDistance(rec.explodeTier, progress);
            if (dist <= 0.0001) {
              rec.currentWorldMatrix.copy(rec.baseWorldMatrix);
              rec.worldBox.copy(rec.baseWorldBox);
              rec.worldCenter.copy(rec.localCenter).applyMatrix4(rec.baseWorldMatrix);
            } else {
              const ox = rec.radialDir.x * dist;
              const oy = rec.radialDir.y * dist;
              const oz = rec.radialDir.z * dist;
              _tmpTransMat.makeTranslation(ox, oy, oz);
              rec.currentWorldMatrix.multiplyMatrices(_tmpTransMat, rec.baseWorldMatrix);
              rec.worldBox.copy(rec.baseWorldBox).translate(_tmpVecC.set(ox, oy, oz));
              rec.worldCenter.copy(rec.localCenter).applyMatrix4(rec.currentWorldMatrix);
            }
          }

          if (rec.isInstancedJoint) {
            const entry = layerBatchesRef.current.get(rec.layer);
            if (entry?.instanced) {
              const show = rec.visible && rec !== selectedRec;
              entry.instanced.setMatrixAt(rec.instanceId, show ? rec.currentWorldMatrix : _tmpZeroScaleMat);
              touchedJoints = true;
            }
          } else if (rec.batchMesh) {
            rec.batchMesh.setMatrixAt(rec.instanceId, rec.currentWorldMatrix);
            touchedBatches.add(rec.batchMesh);
          }
        }

        if (touchedJoints) {
          const jEntry = layerBatchesRef.current.get('joints');
          if (jEntry?.instanced) jEntry.instanced.instanceMatrix.needsUpdate = true;
        }
        touchedBatches.forEach((b) => {
          b.computeBoundingSphere();
        });

        if (selectedRec && highlightMeshRef.current) {
          highlightMeshRef.current.matrix.copy(selectedRec.currentWorldMatrix);
          highlightMeshRef.current.matrixWorldNeedsUpdate = true;
        }

        requestFrames(10);
        updateCalloutDom(true);
      },
      [requestFrames, updateCalloutDom]
    );

    // Apply visual styles across the ~7 layer materials + instance colors (O(layers) + fast color tint)
    const syncLayerStyles = useCallback(() => {
      const mode = renderModeRef.current;
      const active = activeLayersRef.current;
      const peel = peelSuperficialRef.current;
      const muscleOp = superficialOpacityRef.current;
      const region = regionFilterRef.current;
      const hasRegion = region !== 'all';
      const isolatedRec = isolatedRecordRef.current;
      const selectedRec = selectedRecordRef.current;
      const fadeSurrounding = Boolean(
        selectedRec && !isolatedRec && fadeOthersRef.current && mode === 'realistic'
      );

      layerBatchesRef.current.forEach((entry, layerId) => {
        const isSkin = layerId === 'skin';
        const isMuscle = layerId === 'muscles';
        const isBoneOrJoint = layerId === 'skeleton' || layerId === 'joints';
        const layerActive = active[layerId] ?? false;
        const layerPeeled = peel && isMuscle;
        const mat = entry.material;

        if (entry.batch) {
          entry.batch.visible = Boolean(isolatedRec ? isolatedRec.layer === layerId : layerActive && !layerPeeled);
        }
        if (entry.instanced) {
          entry.instanced.visible = Boolean(isolatedRec ? isolatedRec.layer === layerId : layerActive && !layerPeeled);
        }

        if (mode === 'xray') {
          mat.wireframe = false;
          mat.side = THREE.FrontSide;
          mat.transparent = true;
          mat.depthWrite = false;
          mat.color.setHex(0xffffff);
          if (isSkin) {
            mat.opacity = 0.10;
            mat.emissive.setHex(0x021729);
            mat.emissiveIntensity = 0.12;
            if (entry.batch) entry.batch.renderOrder = 4;
          } else if (isBoneOrJoint) {
            mat.opacity = 0.90;
            mat.emissive.setHex(0x1e3a8a);
            mat.emissiveIntensity = 0.30;
            if (entry.batch) entry.batch.renderOrder = 3;
            if (entry.instanced) entry.instanced.renderOrder = 3;
          } else if (isMuscle) {
            mat.opacity = Math.min(0.14, 0.14 * muscleOp);
            mat.emissive.setHex(0x021729);
            mat.emissiveIntensity = 0.08;
            if (entry.batch) entry.batch.renderOrder = 1;
          } else {
            mat.opacity = 0.28;
            mat.emissive.setHex(0x0c4a6e);
            mat.emissiveIntensity = 0.18;
            if (entry.batch) entry.batch.renderOrder = 2;
          }
        } else if (mode === 'wireframe') {
          mat.wireframe = true;
          mat.side = THREE.DoubleSide;
          mat.color.setHex(0xffffff);
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
          const fadedMuscle = isMuscle && muscleOp < 0.99;
          mat.transparent = isSkin || fadedMuscle || fadeSurrounding;
          mat.opacity = isSkin ? 0.22 : fadeSurrounding ? FADE_OTHERS_OPACITY : fadedMuscle ? muscleOp : 1.0;
          mat.depthWrite = !mat.transparent;
          if (entry.batch) entry.batch.renderOrder = isSkin ? 5 : 1;
        } else {
          // Realistic PBR mode (zero extra draw calls for Fade Others!)
          mat.wireframe = false;
          mat.color.setHex(0xffffff);
          const fadedMuscle = isMuscle && muscleOp < 0.99;
          if (isSkin) {
            mat.side = THREE.FrontSide;
            mat.transparent = true;
            mat.opacity = fadeSurrounding ? FADE_OTHERS_OPACITY : 0.24;
            mat.depthWrite = false;
            mat.emissive.setHex(0xd98c6a);
            mat.emissiveIntensity = 0.14;
            if (entry.batch) entry.batch.renderOrder = 5;
          } else if (fadeSurrounding) {
            mat.side = THREE.FrontSide;
            mat.transparent = true;
            mat.opacity = fadedMuscle ? Math.min(FADE_OTHERS_OPACITY, muscleOp) : FADE_OTHERS_OPACITY;
            mat.depthWrite = false;
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
            if (entry.batch) entry.batch.renderOrder = 1;
            if (entry.instanced) entry.instanced.renderOrder = 1;
          } else if (fadedMuscle) {
            mat.side = THREE.FrontSide;
            mat.transparent = true;
            mat.opacity = muscleOp;
            mat.depthWrite = muscleOp >= 0.92;
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
            if (entry.batch) entry.batch.renderOrder = 1;
          } else {
            mat.side = THREE.DoubleSide;
            mat.transparent = false;
            mat.opacity = 1.0;
            mat.depthWrite = true;
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = hasRegion ? 0.08 : 0;
            if (entry.batch) entry.batch.renderOrder = 0;
            if (entry.instanced) entry.instanced.renderOrder = 0;
          }
        }
        mat.needsUpdate = true;

        // Per-instance visibility & color tint
        const recs = entry.records;
        for (let i = 0; i < recs.length; i++) {
          const rec = recs[i];
          const hiddenManually = hiddenIdsRef.current.has(rec.id);
          rec.matchesRegion =
            !hasRegion ||
            doesMeshMatchPhysioRegion(
              rec.id,
              rec.cleanName,
              region,
              rec.bboxCenterY,
              rec.bboxCenterAbsX
            );

          rec.visible = isolatedRec
            ? rec === isolatedRec
            : layerActive && !layerPeeled && !hiddenManually;

          const renderInBatch = rec.visible && rec !== selectedRec;

          if (mode === 'xray') {
            if (!rec.matchesRegion && hasRegion) {
              _tmpColor.copy(XRAY_DIM_COLOR);
            } else if (isBoneOrJoint) {
              _tmpColor.copy(XRAY_BONE_COLOR);
            } else if (isSkin || isMuscle) {
              _tmpColor.copy(XRAY_SOFT_COLOR);
            } else {
              _tmpColor.copy(XRAY_ORGAN_COLOR);
            }
          } else if (hasRegion && !rec.matchesRegion) {
            _tmpColor.copy(rec.baseColor).multiplyScalar(0.18);
          } else {
            _tmpColor.copy(rec.baseColor);
          }

          if (entry.batch && rec.batchMesh) {
            entry.batch.setColorAt(rec.instanceId, _tmpColor);
            entry.batch.setVisibleAt(rec.instanceId, renderInBatch);
          } else if (entry.instanced && rec.isInstancedJoint) {
            entry.instanced.setColorAt(rec.instanceId, _tmpColor);
            entry.instanced.setMatrixAt(
              rec.instanceId,
              renderInBatch ? rec.currentWorldMatrix : _tmpZeroScaleMat
            );
          }
        }

        if (entry.instanced) {
          entry.instanced.instanceMatrix.needsUpdate = true;
          if (entry.instanced.instanceColor) entry.instanced.instanceColor.needsUpdate = true;
        }
      });

      if (selectedRec && highlightMeshRef.current) {
        highlightMeshRef.current.visible = selectedRec.visible;
        highlightMeshRef.current.matrix.copy(selectedRec.currentWorldMatrix);
        highlightMeshRef.current.matrixWorldNeedsUpdate = true;
      }

      // Sync separated fascia overlay bucket (hidden by default, non-pickable)
      const fasciaEntry = fasciaBatchRef.current;
      if (fasciaEntry?.batch) {
        const fasciaVisible = Boolean(
          !isolatedRec && active.muscles && !peel && showFasciaRef.current
        );
        fasciaEntry.batch.visible = fasciaVisible;
        const fMat = fasciaEntry.material;
        if (mode === 'xray') {
          fMat.wireframe = false;
          fMat.opacity = 0.08;
          fMat.depthWrite = false;
          fMat.emissive.setHex(0x021729);
          fMat.emissiveIntensity = 0.1;
          fasciaEntry.batch.renderOrder = 4;
        } else if (mode === 'wireframe') {
          fMat.wireframe = true;
          fMat.opacity = 0.25;
          fMat.depthWrite = false;
          fMat.emissive.setHex(0x000000);
          fMat.emissiveIntensity = 0;
          fasciaEntry.batch.renderOrder = 4;
        } else {
          fMat.wireframe = false;
          fMat.opacity = fadeSurrounding ? FADE_OTHERS_OPACITY : 0.22;
          fMat.depthWrite = false;
          fMat.emissive.setHex(0x38bdf8);
          fMat.emissiveIntensity = 0.08;
          fasciaEntry.batch.renderOrder = 4;
        }
        fMat.needsUpdate = true;
        for (let i = 0; i < fasciaEntry.records.length; i++) {
          const rec = fasciaEntry.records[i];
          rec.visible = fasciaVisible;
          fasciaEntry.batch.setVisibleAt(rec.instanceId, fasciaVisible);
        }
      }

      // Update active state on direct-DOM callout Fade/Isolate pills (zero React re-renders)
      if (calloutFadeBtnRef.current) {
        const isFadeActive = Boolean(fadeOthersRef.current && selectedRec && !isolatedRec);
        calloutFadeBtnRef.current.dataset.active = isFadeActive ? 'true' : 'false';
        calloutFadeBtnRef.current.style.backgroundColor = isFadeActive ? '#dc2626' : 'rgba(15, 23, 42, 0.92)';
        calloutFadeBtnRef.current.style.borderColor = isFadeActive ? '#ef4444' : 'rgba(148, 163, 184, 0.4)';
        calloutFadeBtnRef.current.textContent = isFadeActive ? 'Unfade' : 'Fade';
      }
      if (calloutIsolateBtnRef.current) {
        const isIsoActive = Boolean(isolatedRec);
        calloutIsolateBtnRef.current.dataset.active = isIsoActive ? 'true' : 'false';
        calloutIsolateBtnRef.current.style.backgroundColor = isIsoActive ? '#dc2626' : 'rgba(15, 23, 42, 0.92)';
        calloutIsolateBtnRef.current.style.borderColor = isIsoActive ? '#ef4444' : 'rgba(148, 163, 184, 0.4)';
        calloutIsolateBtnRef.current.textContent = isIsoActive ? 'Show All' : 'Isolate';
      }

      requestFrames(30);
    }, [requestFrames]);

    const setSuperficialOpacityImperative = useCallback(
      (opacity: number) => {
        superficialOpacityRef.current = opacity;
        const entry = layerBatchesRef.current.get('muscles');
        if (entry && renderModeRef.current !== 'xray') {
          const mat = entry.material;
          const fadeSurrounding = Boolean(
            selectedRecordRef.current && !isolatedRecordRef.current && fadeOthersRef.current && renderModeRef.current === 'realistic'
          );
          const eff = fadeSurrounding ? Math.min(FADE_OTHERS_OPACITY, opacity) : opacity;
          mat.transparent = eff < 0.99 || fadeSurrounding;
          mat.opacity = eff;
          mat.depthWrite = !mat.transparent || opacity >= 0.95;
          mat.side = mat.transparent ? THREE.FrontSide : THREE.DoubleSide;
          mat.needsUpdate = true;
        } else if (entry && renderModeRef.current === 'xray') {
          entry.material.opacity = Math.min(0.14, 0.14 * opacity);
        }
        requestFrames(8);
      },
      [requestFrames]
    );

    // Smooth camera focus on a single StructureRecord
    const animateCameraToRecord = useCallback(
      (rec: StructureRecord) => {
        const camera = cameraRef.current;
        const controls = controlsRef.current;
        if (!camera || !controls) return;
        if (rec.worldBox.isEmpty()) return;

        const center = rec.worldBox.getCenter(new THREE.Vector3());
        const size = rec.worldBox.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z);
        const dist = THREE.MathUtils.clamp(maxDim * 2.5, 0.42, 1.9);

        const viewDir = camera.position.clone().sub(controls.target);
        if (viewDir.lengthSq() < 0.0001) viewDir.set(0, 0.12, 1);
        viewDir.normalize();

        cameraAnimRef.current = {
          targetLook: center,
          targetPos: center.clone().addScaledVector(viewDir, dist),
        };
        requestFrames(70);
      },
      [requestFrames]
    );

    const selectRecord = useCallback(
      (rec: StructureRecord | null, hitLocalPoint?: THREE.Vector3, focusCamera = false) => {
        if (!rec) {
          applyHighlightRecord(null);
          selectedPartObjRef.current = null;
          onSelectPartRef.current(null);
          syncLayerStyles();
          return;
        }
        const part = getPartDossierInfoRef.current(rec.id, rec.layer);
        selectedPartObjRef.current = part;
        applyHighlightRecord(rec, hitLocalPoint);
        syncLayerStyles();
        if (focusCamera) {
          animateCameraToRecord(rec);
        }
        // Only updates lightweight selected badge/label state; does NOT open info box!
        onSelectPartRef.current(part);
      },
      [applyHighlightRecord, syncLayerStyles, animateCameraToRecord]
    );
    const selectRecordRef = useRef(selectRecord);
    selectRecordRef.current = selectRecord;

    // Fast BVH-accelerated raycast against all visible BatchedMesh records + InstancedMesh joints
    const raycastScene = useCallback((ndcX: number, ndcY: number): { rec: StructureRecord; localPoint: THREE.Vector3 } | null => {
      const camera = cameraRef.current;
      if (!camera) return null;

      const raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);
      const worldRay = raycaster.ray;
      const xrayMode = renderModeRef.current === 'xray';

      const records = recordsRef.current;
      const candidates: { rec: StructureRecord; boxDistSq: number }[] = [];

      for (let i = 0; i < records.length; i++) {
        const rec = records[i];
        if (!rec.visible) continue;
        // Pick through translucent outer skin and fascia overlay to select muscles directly
        if (rec.isSkinMesh || rec.isFasciaMesh) continue;
        // Fast AABB intersection eliminates ~99% of meshes in nanoseconds
        if (!worldRay.intersectBox(rec.worldBox, _tmpVecA)) continue;
        const boxDistSq = worldRay.origin.distanceToSquared(_tmpVecA);
        candidates.push({ rec, boxDistSq });
      }

      if (candidates.length === 0) return null;

      // Prioritize skeletal/internal structures in X-Ray mode, otherwise closest AABB first
      candidates.sort((a, b) => {
        if (xrayMode) {
          const rank = (l: AnatomicalLayerKey) =>
            l === 'skeleton' || l === 'joints' ? 0 : l === 'muscles' ? 2 : 1;
          const dr = rank(a.rec.layer) - rank(b.rec.layer);
          if (dr !== 0) return dr;
        }
        return a.boxDistSq - b.boxDistSq;
      });

      let bestRec: StructureRecord | null = null;
      let bestDistSq = Infinity;
      let bestLocal = new THREE.Vector3();
      const bestPriority = xrayMode
        ? (l: AnatomicalLayerKey) => (l === 'skeleton' || l === 'joints' ? 0 : l === 'muscles' ? 2 : 1)
        : () => 0;
      let bestRank = Infinity;

      for (let i = 0; i < candidates.length; i++) {
        const { rec, boxDistSq } = candidates[i];
        const rank = bestPriority(rec.layer);
        // Early exit once remaining boxes are further away in the same priority tier
        if (rank > bestRank && bestRec) break;
        if (rank === bestRank && boxDistSq > bestDistSq) continue;

        // Transform ray into instance local space
        _tmpInvMat.copy(rec.currentWorldMatrix).invert();
        _tmpRay.copy(worldRay).applyMatrix4(_tmpInvMat);

        // Lazily compute BVH on-demand for just this AABB-hit geometry if queue hasn't reached it yet
        const geo = rec.geometry;
        if (!geo.boundsTree && geo.attributes.position && geo.index) {
          try {
            geo.boundsTree = new MeshBVH(geo, { targetLeafSize: 12 });
          } catch {
            continue;
          }
        }
        if (!geo.boundsTree) continue;

        const hit = geo.boundsTree.raycastFirst(_tmpRay, THREE.DoubleSide);
        if (!hit) continue;

        _tmpHitPoint.copy(hit.point).applyMatrix4(rec.currentWorldMatrix);
        const worldDistSq = worldRay.origin.distanceToSquared(_tmpHitPoint);

        if (rank < bestRank || (rank === bestRank && worldDistSq < bestDistSq)) {
          bestRank = rank;
          bestDistSq = worldDistSq;
          bestRec = rec;
          bestLocal.copy(hit.point);
        }
      }

      return bestRec ? { rec: bestRec, localPoint: bestLocal } : null;
    }, []);
    const raycastSceneRef = useRef(raycastScene);
    raycastSceneRef.current = raycastScene;

    // Camera presets & controls
    const setCameraView = useCallback(
      (view: CameraViewPreset) => {
        const camera = cameraRef.current;
        const controls = controlsRef.current;
        if (!camera || !controls) return;
        cameraAnimRef.current = null;

        let target = BODY_CENTER.clone();
        let dist = DEFAULT_CAMERA_DIST;
        const iso = isolatedRecordRef.current;
        if (iso && iso.visible && !iso.worldBox.isEmpty()) {
          target = iso.worldBox.getCenter(new THREE.Vector3());
          const size = iso.worldBox.getSize(new THREE.Vector3());
          dist = Math.max(0.42, Math.max(size.x, size.y, size.z) * 2.2);
        }

        controls.target.copy(target);
        if (view === 'front') camera.position.set(target.x, target.y, target.z + dist);
        else if (view === 'side') camera.position.set(target.x + dist, target.y, target.z);
        else if (view === 'back') camera.position.set(target.x, target.y, target.z - dist);
        else if (view === 'top') camera.position.set(target.x, target.y + dist, target.z + 0.01);
        else if (view === 'perspective') {
          camera.position.set(target.x + dist * 0.62, target.y + dist * 0.32, target.z + dist * 0.72);
        }
        camera.lookAt(target);
        controls.update();
        requestFrames(35);
      },
      [requestFrames]
    );

    const resetCameraView = useCallback(() => {
      isolatedRecordRef.current = null;
      setCameraView('front');
    }, [setCameraView]);

    const zoomIn = useCallback(() => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!camera || !controls) return;
      cameraAnimRef.current = null;
      const dir = camera.position.clone().sub(controls.target);
      if (dir.length() > 0.35) {
        dir.multiplyScalar(0.75);
        camera.position.copy(controls.target).add(dir);
        controls.update();
        requestFrames(24);
      }
    }, [requestFrames]);

    const zoomOut = useCallback(() => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!camera || !controls) return;
      cameraAnimRef.current = null;
      const dir = camera.position.clone().sub(controls.target);
      if (dir.length() < 9.0) {
        dir.multiplyScalar(1.3);
        camera.position.copy(controls.target).add(dir);
        controls.update();
        requestFrames(24);
      }
    }, [requestFrames]);

    const toggleRotate = useCallback(() => {
      setIsRotating((prev) => {
        const next = !prev;
        isRotatingRef.current = next;
        if (controlsRef.current) controlsRef.current.autoRotate = next;
        requestFrames(40);
        return next;
      });
    }, [requestFrames]);

    const togglePartLabels = useCallback(() => {
      setShowPartLabels((prev) => {
        const next = !prev;
        showPartLabelsRef.current = next;
        if (!next) clearLabelPoolDom();
        else {
          labelsDirtyRef.current = true;
          updateLabelsDom(true);
        }
        onTogglePartLabels?.(next);
        return next;
      });
    }, [onTogglePartLabels, clearLabelPoolDom, updateLabelsDom]);

    const isolateCurrentPart = useCallback(() => {
      const rec = selectedRecordRef.current;
      if (rec && onIsolatePartRef.current) {
        onIsolatePartRef.current(rec.id);
        requestFrames(35);
      }
    }, [requestFrames]);

    const unhideAll = useCallback(() => {
      hiddenIdsRef.current.clear();
      setHiddenCount(0);
      isolatedRecordRef.current = null;
      onIsolatePartRef.current?.(null);
      syncLayerStyles();
    }, [syncLayerStyles]);

    const showAllStructures = useCallback(() => {
      hiddenIdsRef.current.clear();
      setHiddenCount(0);
      isolatedRecordRef.current = null;
      onIsolatePartRef.current?.(null);
      syncLayerStyles();
      resetCameraView();
    }, [syncLayerStyles, resetCameraView]);

    const hideSelectedPart = useCallback(() => {
      const rec = selectedRecordRef.current;
      if (!rec) return;
      hiddenIdsRef.current.add(rec.id);
      setHiddenCount(hiddenIdsRef.current.size);
      selectRecordRef.current(null);
    }, []);

    const zoomToSelectedPart = useCallback(() => {
      const rec = selectedRecordRef.current;
      if (rec) animateCameraToRecord(rec);
    }, [animateCameraToRecord]);

    const focusRegion = useCallback(
      (targetRegion: PhysioRegionId) => {
        const camera = cameraRef.current;
        const controls = controlsRef.current;
        if (!camera || !controls) return;
        const def = getPhysioRegionDef(targetRegion);
        const look = new THREE.Vector3(...def.cameraTarget);
        const viewDir = camera.position.clone().sub(controls.target);
        if (viewDir.lengthSq() < 0.0001) viewDir.set(0, 0.1, 1);
        viewDir.normalize();
        cameraAnimRef.current = {
          targetLook: look,
          targetPos: look.clone().addScaledVector(viewDir, def.cameraDist),
        };
        requestFrames(70);
      },
      [requestFrames]
    );

    useImperativeHandle(ref, () => ({
      zoomIn,
      zoomOut,
      toggleRotate,
      resetView: resetCameraView,
      setView: setCameraView,
      isolateCurrentPart,
      showAllStructures,
      unhideAll,
      hideSelectedPart,
      zoomToSelectedPart,
      focusRegion,
      focusStructure: (meshId: string, layerId?: AnatomicalLayerKey) => {
        const cleanTarget = cleanMeshName(meshId).toLowerCase();
        const match = recordsRef.current.find(
          (r) => r.id === meshId || r.cleanName.toLowerCase() === cleanTarget
        );
        if (match) {
          pendingFocusRef.current = null;
          hiddenIdsRef.current.delete(match.id);
          setHiddenCount(hiddenIdsRef.current.size);
          match.visible = true;
          selectRecordRef.current(match, match.localCenter, true);
        } else {
          pendingFocusRef.current = { id: meshId, layer: layerId };
        }
      },
      setExplodedProgress: applyExplodedOffset,
      setSuperficialOpacity: setSuperficialOpacityImperative,
    }));

    // Handle tapping the floating muscle name pill -> opens detailed info box separately!
    const handleCalloutNameClick = useCallback(
      (e: React.MouseEvent) => {
        e.stopPropagation();
        if (selectedPartObjRef.current) {
          onOpenPartDetailsRef.current?.(selectedPartObjRef.current);
        }
      },
      []
    );

    // Initialize Three.js scene ONCE
    useEffect(() => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;

      contextLostRef.current = false;
      setContextLost(false);
      setWebglError(null);

      const width = container.clientWidth || 800;
      const height = container.clientHeight || 540;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x080d16);
      sceneRef.current = scene;

      const camera = new THREE.PerspectiveCamera(40, width / height, 0.05, 100);
      camera.position.set(0, 0.95, DEFAULT_CAMERA_DIST);
      cameraRef.current = camera;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: !isMobileRef.current,
          alpha: false,
          powerPreference: 'high-performance',
        });
      } catch (err: unknown) {
        const msg =
          err instanceof Error && err.message
            ? err.message
            : '3D WebGL context could not be initialized.';
        setWebglError(msg);
        sceneRef.current = null;
        cameraRef.current = null;
        return;
      }

      renderer.setSize(width, height, false);
      renderer.setPixelRatio(getCappedPixelRatio());
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.22;
      renderer.sortObjects = false;
      rendererRef.current = renderer;

      const controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.zoomSpeed = 0.9;
      controls.maxDistance = 8;
      controls.minDistance = 0.25;
      controls.target.copy(BODY_CENTER);
      controls.autoRotate = isRotatingRef.current;
      controls.autoRotateSpeed = 2.0;
      controlsRef.current = controls;

      const handleControlsChange = () => {
        requestFrames(3);
      };
      const handleControlsStart = () => {
        cameraAnimRef.current = null;
        requestFrames(8);
      };
      controls.addEventListener('change', handleControlsChange);
      controls.addEventListener('start', handleControlsStart);

      // Balanced studio lighting rig (neutral fill keeps mirrored left/right muscles consistent)
      scene.add(new THREE.HemisphereLight(0xffffff, 0x1e293b, 1.55));
      const keyLight = new THREE.DirectionalLight(0xffffff, 2.05);
      keyLight.position.set(4, 6, 5);
      scene.add(keyLight);
      const fillLight = new THREE.DirectionalLight(0xe2e8f0, 0.9);
      fillLight.position.set(-3.5, 2.0, 3.0);
      scene.add(fillLight);
      const rimLight = new THREE.DirectionalLight(0xffffff, 0.95);
      rimLight.position.set(0, 4, -5);
      scene.add(rimLight);

      // Reference floor grid
      const grid = new THREE.GridHelper(4, 20, 0x334155, 0x1e293b);
      grid.position.y = 0;
      const gMat = grid.material as THREE.Material;
      gMat.opacity = 0.35;
      gMat.transparent = true;
      scene.add(grid);

      const masterGroup = new THREE.Group();
      masterGroup.name = 'masterHumanBody';
      masterGroupRef.current = masterGroup;
      scene.add(masterGroup);

      // Single reusable highlight mesh for the tapped structure (1 draw call!)
      // Rich anatomical red with low-glare emissive so it stays crisp over BatchedMesh layers
      const highlightMat = new THREE.MeshStandardMaterial({
        color: 0xdc2626,
        emissive: 0x991b1b,
        emissiveIntensity: 0.35,
        roughness: 0.45,
        metalness: 0.04,
        side: THREE.DoubleSide,
      });
      const highlightMesh = new THREE.Mesh(new THREE.BufferGeometry(), highlightMat);
      highlightMesh.matrixAutoUpdate = false;
      highlightMesh.visible = false;
      highlightMesh.renderOrder = 10;
      highlightMeshRef.current = highlightMesh;
      scene.add(highlightMesh);

      // Fast tap detection (distinguishes tap vs orbit/pinch drag)
      let startX = 0;
      let startY = 0;
      let activePointers = 0;
      let hadMultiTouch = false;

      const handlePointerDown = (e: PointerEvent) => {
        activePointers++;
        if (activePointers > 1) hadMultiTouch = true;
        startX = e.clientX;
        startY = e.clientY;
      };

      const handlePointerUp = (e: PointerEvent) => {
        activePointers = Math.max(0, activePointers - 1);
        const wasMulti = hadMultiTouch;
        if (activePointers === 0) hadMultiTouch = false;
        if (wasMulti || contextLostRef.current) return;

        const maxTapMove = e.pointerType === 'touch' ? 10 : 6;
        if (Math.hypot(e.clientX - startX, e.clientY - startY) >= maxTapMove) return;

        const rect = container.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        const hit = raycastSceneRef.current(ndcX, ndcY);
        if (hit) {
          selectRecordRef.current(hit.rec, hit.localPoint, false);
        } else {
          selectRecordRef.current(null);
        }
      };

      const handlePointerCancel = () => {
        activePointers = 0;
        hadMultiTouch = false;
      };

      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointercancel', handlePointerCancel);

      const handleResize = () => {
        if (contextLostRef.current || !container || !renderer || !camera) return;
        isMobileRef.current = getIsMobileDevice();
        const w = Math.floor(container.clientWidth);
        const h = Math.floor(container.clientHeight);
        if (w <= 0 || h <= 0) return;

        renderer.getSize(_tmpSize);
        if (Math.abs(_tmpSize.x - w) < 2 && Math.abs(_tmpSize.y - h) < 2) return;

        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        renderer.setPixelRatio(getCappedPixelRatio());
        requestFrames(4);
      };

      const resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);

      // Decoupled demand-driven animation loop (ZERO React setState inside!)
      let animFrameId: number | null = null;
      let disposed = false;

      const animate = () => {
        if (disposed || contextLostRef.current) {
          animFrameId = null;
          return;
        }
        animFrameId = requestAnimationFrame(animate);

        let needsRender = isRotatingRef.current;

        if (cameraAnimRef.current) {
          const anim = cameraAnimRef.current;
          controls.target.lerp(anim.targetLook, 0.14);
          camera.position.lerp(anim.targetPos, 0.14);
          needsRender = true;
          calloutDirtyRef.current = true;
          labelsDirtyRef.current = true;
          if (
            controls.target.distanceTo(anim.targetLook) < 0.004 &&
            camera.position.distanceTo(anim.targetPos) < 0.004
          ) {
            controls.target.copy(anim.targetLook);
            camera.position.copy(anim.targetPos);
            cameraAnimRef.current = null;
          }
        }

        controls.autoRotate = isRotatingRef.current;
        if (controls.update()) {
          needsRender = true;
          calloutDirtyRef.current = true;
          labelsDirtyRef.current = true;
        }

        if (framesToRenderRef.current > 0) {
          needsRender = true;
          framesToRenderRef.current--;
        }

        if (needsRender) {
          renderer.render(scene, camera);
        }

        if (calloutDirtyRef.current && selectedRecordRef.current) {
          updateCalloutDom(false);
        }
        if (labelsDirtyRef.current && showPartLabelsRef.current) {
          updateLabelsDom(false);
        }
      };

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        contextLostRef.current = true;
        setContextLost(true);
        if (animFrameId !== null) {
          cancelAnimationFrame(animFrameId);
          animFrameId = null;
        }
        onStatusUpdateRef.current?.('WebGL 3D context paused due to GPU pressure. Ready to restore.');
      };

      const handleContextRestored = () => {
        contextLostRef.current = false;
        setContextLost(false);
        setWebglError(null);
        renderer.setPixelRatio(getCappedPixelRatio());
        requestFrames(30);
        if (animFrameId === null && !disposed) animate();
        onStatusUpdateRef.current?.('3D WebGL viewport restored.');
      };

      canvas.addEventListener('webglcontextlost', handleContextLost, false);
      canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

      animate();

      return () => {
        disposed = true;
        if (animFrameId !== null) cancelAnimationFrame(animFrameId);
        if (bvhTimerRef.current !== null) {
          window.clearTimeout(bvhTimerRef.current);
          bvhTimerRef.current = null;
        }
        resizeObserver.disconnect();
        canvas.removeEventListener('pointerdown', handlePointerDown);
        canvas.removeEventListener('pointerup', handlePointerUp);
        canvas.removeEventListener('pointercancel', handlePointerCancel);
        canvas.removeEventListener('webglcontextlost', handleContextLost);
        canvas.removeEventListener('webglcontextrestored', handleContextRestored);
        controls.removeEventListener('change', handleControlsChange);
        controls.removeEventListener('start', handleControlsStart);
        controls.dispose();

        dracoLoaderRef.current?.dispose();
        dracoLoaderRef.current = null;
        gltfLoaderRef.current = null;

        ownedGeometriesRef.current.forEach((g) => g.dispose());
        ownedGeometriesRef.current = [];
        recordsRef.current = [];
        layerBatchesRef.current.clear();
        fasciaBatchRef.current = null;
        bvhQueueRef.current = [];

        disposeSceneResources(scene);
        scene.clear();
        renderer.dispose();

        rendererRef.current = null;
        sceneRef.current = null;
        cameraRef.current = null;
        controlsRef.current = null;
        masterGroupRef.current = null;
        highlightMeshRef.current = null;
        selectedRecordRef.current = null;
        isolatedRecordRef.current = null;
      };
    }, [requestFrames, updateCalloutDom, updateLabelsDom, viewportNonce]);

    // Build a single THREE.BatchedMesh for an anatomical layer (reduces 100s of draw calls to 1!)
    const buildLayerBatch = useCallback(
      (
        layerId: AnatomicalLayerKey,
        items: { mesh: THREE.Mesh; id: string; color: THREE.Color; isSkin: boolean; isFascia?: boolean }[],
        sessionId: number,
        customMaterial?: THREE.MeshStandardMaterial
      ): LayerBatchEntry | null => {
        if (items.length === 0) return null;

        const geoMap = new Map<string, { geoId: number; geo: THREE.BufferGeometry & { boundsTree?: MeshBVH } }>();
        const normalizedBaseMap = new Map<THREE.BufferGeometry, THREE.BufferGeometry & { boundsTree?: MeshBVH }>();
        const prepared: {
          mesh: THREE.Mesh;
          id: string;
          color: THREE.Color;
          isSkin: boolean;
          isFascia: boolean;
          geoEntry: { geoId: number; geo: THREE.BufferGeometry & { boundsTree?: MeshBVH } };
          worldMatrix: THREE.Matrix4;
          localCenter: THREE.Vector3;
          baseWorldBox: THREE.Box3;
        }[] = [];

        let totalVerts = 0;
        let totalIndices = 0;

        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          const srcGeo = item.mesh.geometry;
          if (!srcGeo || !srcGeo.attributes.position) continue;

          item.mesh.updateWorldMatrix(true, false);
          const worldMatrix = item.mesh.matrixWorld.clone();
          const isMirrored = worldMatrix.determinant() < 0;
          const geoKey = `${srcGeo.uuid}:${isMirrored ? 'neg' : 'pos'}`;

          let entry = geoMap.get(geoKey);
          if (!entry) {
            let baseNorm = normalizedBaseMap.get(srcGeo);
            if (!baseNorm) {
              baseNorm = normalizeGeometryForBatch(srcGeo);
              if (!baseNorm.index || !baseNorm.attributes.position) continue;
              normalizedBaseMap.set(srcGeo, baseNorm);
              // Own only geometries actually added to geoMap (avoid leaking unused positive variant)
            }
            const variantGeo = isMirrored ? flipGeometryWinding(baseNorm) : baseNorm;
            if (!variantGeo.index || !variantGeo.attributes.position) continue;
            entry = { geoId: -1, geo: variantGeo };
            geoMap.set(geoKey, entry);
            ownedGeometriesRef.current.push(variantGeo);
            totalVerts += variantGeo.attributes.position.count;
            totalIndices += variantGeo.index.count;
          }

          const localCenter = entry.geo.boundingBox
            ? entry.geo.boundingBox.getCenter(new THREE.Vector3())
            : new THREE.Vector3();
          const baseWorldBox = entry.geo.boundingBox
            ? entry.geo.boundingBox.clone().applyMatrix4(worldMatrix)
            : new THREE.Box3();

          prepared.push({
            mesh: item.mesh,
            id: item.id,
            color: item.color,
            isSkin: item.isSkin,
            isFascia: Boolean(item.isFascia),
            geoEntry: entry,
            worldMatrix,
            localCenter,
            baseWorldBox,
          });
        }

        if (prepared.length === 0 || totalVerts === 0 || totalIndices === 0) {
          const ownedSet = new Set(ownedGeometriesRef.current);
          normalizedBaseMap.forEach((g) => {
            if (!ownedSet.has(g)) g.dispose();
          });
          return null;
        }

        const ownedSet = new Set(ownedGeometriesRef.current);
        normalizedBaseMap.forEach((g) => {
          if (!ownedSet.has(g)) g.dispose();
        });

        const material = customMaterial || createLayerMaterial(layerId);
        const batch = new THREE.BatchedMesh(prepared.length, totalVerts, totalIndices, material);
        batch.name = customMaterial ? `batch_fascia_overlay` : `batch_${layerId}`;
        batch.perObjectFrustumCulled = true;
        batch.sortObjects = false;
        batch.frustumCulled = true;

        geoMap.forEach((entry) => {
          entry.geoId = batch.addGeometry(entry.geo);
        });

        const layerRecords: StructureRecord[] = [];
        const exploded = explodedProgressRef.current;

        for (let i = 0; i < prepared.length; i++) {
          const p = prepared[i];
          const geoEntry = p.geoEntry;
          if (!geoEntry || geoEntry.geoId < 0) continue;

          const instId = batch.addInstance(geoEntry.geoId);
          batch.setColorAt(instId, p.color);

          const worldCenter = p.baseWorldBox.isEmpty()
            ? _tmpVecA.copy(p.localCenter).applyMatrix4(p.worldMatrix).clone()
            : p.baseWorldBox.getCenter(new THREE.Vector3());

          const radialDir = new THREE.Vector3(
            worldCenter.x - BODY_CENTER.x,
            (worldCenter.y - BODY_CENTER.y) * 0.22,
            worldCenter.z - BODY_CENTER.z
          );
          if (radialDir.lengthSq() < 0.0025) {
            const lower = p.id.toLowerCase();
            const isLeft = lower.includes('.l') || lower.includes('_l') || lower.includes('left');
            radialDir.set(isLeft ? 1 : -1, 0, 0.25);
          }
          radialDir.normalize();

          const explodeTier = classifyExplodeTier(layerId, p.id, p.isSkin, p.isFascia);
          const currentWorldMatrix = p.worldMatrix.clone();
          const worldBox = p.baseWorldBox.clone();
          if (exploded > 0.001) {
            const d = getStagedExplodeDistance(explodeTier, exploded);
            if (d > 0.0001) {
              _tmpMatA.makeTranslation(radialDir.x * d, radialDir.y * d, radialDir.z * d);
              currentWorldMatrix.multiplyMatrices(_tmpMatA, p.worldMatrix);
              worldBox.translate(_tmpVecB.set(radialDir.x * d, radialDir.y * d, radialDir.z * d));
            }
          }

          batch.setMatrixAt(instId, currentWorldMatrix);
          const visible = p.isFascia
            ? Boolean(activeLayersRef.current[layerId] && showFasciaRef.current)
            : Boolean(activeLayersRef.current[layerId]);
          batch.setVisibleAt(instId, visible);

          const rec: StructureRecord = {
            id: p.id,
            cleanName: cleanMeshName(p.id),
            layer: layerId,
            explodeTier,
            isSkinMesh: p.isSkin,
            isFasciaMesh: p.isFascia,
            geometry: geoEntry.geo,
            batchMesh: batch,
            instanceId: instId,
            baseWorldMatrix: p.worldMatrix,
            currentWorldMatrix,
            baseColor: p.color.clone(),
            localCenter: p.localCenter,
            worldCenter,
            baseWorldBox: p.baseWorldBox,
            worldBox,
            radialDir,
            visible,
            matchesRegion: true,
            bboxCenterY: worldCenter.y,
            bboxCenterAbsX: Math.abs(worldCenter.x),
          };
          layerRecords.push(rec);
          recordsRef.current.push(rec);

          // Queue non-blocking BVH build (skip skin & fascia overlay meshes!)
          if (!p.isSkin && !p.isFascia) {
            bvhQueueRef.current.push({ geometry: geoEntry.geo, sessionId });
          }
        }

        batch.computeBoundingBox();
        batch.computeBoundingSphere();

        // Schedule progressive BVH construction in idle slices
        scheduleBvhQueue();

        return {
          layerId,
          batch,
          material,
          records: layerRecords,
        };
      },
      [cleanMeshName, scheduleBvhQueue]
    );

    // Clear & reset model when switching Male <-> Female
    useEffect(() => {
      const masterGroup = masterGroupRef.current;
      if (!masterGroup) return;

      modelSessionIdRef.current += 1;
      const sessionId = modelSessionIdRef.current;
      cameraAnimRef.current = null;
      pendingFocusRef.current = null;
      bvhQueueRef.current = [];
      applyHighlightRecord(null);
      isolatedRecordRef.current = null;
      clearLabelPoolDom();

      // Dispose previous batches & owned geometries
      disposeSceneResources(masterGroup);
      while (masterGroup.children.length > 0) masterGroup.remove(masterGroup.children[0]);
      ownedGeometriesRef.current.forEach((g) => g.dispose());
      ownedGeometriesRef.current = [];
      layerBatchesRef.current.clear();
      fasciaBatchRef.current = null;
      loadedMaleLayersRef.current.clear();
      loadingMaleLayersRef.current.clear();
      recordsRef.current = [];
      setLoadedLayersCount(0);

      dracoLoaderRef.current?.dispose();
      const dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath('/draco/');
      dracoLoaderRef.current = dracoLoader;

      const gltfLoader = new GLTFLoader();
      gltfLoader.setDRACOLoader(dracoLoader);
      gltfLoader.setMeshoptDecoder(MeshoptDecoder);
      gltfLoaderRef.current = gltfLoader;

      let active = true;
      const catalogController = new AbortController();

      if (bodySex === 'female') {
        const FEMALE_ORDER: AnatomicalLayerKey[] = [
          'skin',
          'skeleton',
          'muscles',
          'organs',
          'circulatory',
          'nervous',
          'lymphatic',
          'joints',
        ];
        setTotalLayersCount(FEMALE_ORDER.length);
        onStatusUpdateRef.current?.('Loading Female 3D Atlas (batched geometry)...');

        const loadFemale = async () => {
          try {
            if (femaleCatalogListRef.current.length === 0) {
              const catRes = await safeFetchJson<FemaleCatalogEntry[]>('/models/female/catalog.json', {
                timeoutMs: 12000,
                signal: catalogController.signal,
              });
              if (catRes.ok && Array.isArray(catRes.data) && active && sessionId === modelSessionIdRef.current) {
                femaleCatalogListRef.current = catRes.data;
                const map = new Map<string, FemaleCatalogEntry>();
                catRes.data.forEach((e) => map.set(e.key, e));
                femaleCatalogRef.current = map;
              }
            }
          } catch {
            // Continue gracefully
          }

          if (!active || sessionId !== modelSessionIdRef.current) return;

          gltfLoader.load(
            '/models/female/anatomy-female.glb',
            (gltf) => {
              if (!active || sessionId !== modelSessionIdRef.current) {
                disposeSceneResources(gltf.scene);
                return;
              }

              gltf.scene.updateMatrixWorld(true);
              const buckets = new Map<AnatomicalLayerKey, { mesh: THREE.Mesh; id: string; color: THREE.Color; isSkin: boolean }[]>();

              gltf.scene.traverse((child) => {
                if (!(child as THREE.Mesh).isMesh) return;
                const mesh = child as THREE.Mesh;
                let topGroup = mesh.parent;
                while (topGroup && topGroup.parent && topGroup.parent !== gltf.scene) {
                  topGroup = topGroup.parent;
                }
                const groupName = topGroup?.name || 'organs';
                const layerId = mapFemaleGroupToLayer(groupName, mesh.name);
                const catEntry = femaleCatalogRef.current.get(mesh.name);
                const isSkin = layerId === 'skin';
                const color = new THREE.Color(catEntry?.color || (isSkin ? '#e9b596' : '#c96f5d'));
                if (!buckets.has(layerId)) buckets.set(layerId, []);
                buckets.get(layerId)!.push({ mesh, id: mesh.name, color, isSkin });
              });

              buckets.forEach((items, layerId) => {
                const entry = buildLayerBatch(layerId, items, sessionId);
                if (entry?.batch) {
                  layerBatchesRef.current.set(layerId, entry);
                  masterGroup.add(entry.batch);
                }
              });

              // Female joints packed into ONE InstancedMesh (12 spheres -> 1 draw call!)
              const jointEntries = femaleCatalogListRef.current.filter(
                (e) => e.system === 'joints' && e.anchorFemale
              );
              if (jointEntries.length > 0) {
                const jointGeom = normalizeGeometryForBatch(new THREE.SphereGeometry(0.026, 14, 14));
                ownedGeometriesRef.current.push(jointGeom);
                const jointMat = new THREE.MeshStandardMaterial({
                  color: 0xffffff,
                  roughness: 0.35,
                  metalness: 0.1,
                  transparent: true,
                  opacity: 0.88,
                });
                const inst = new THREE.InstancedMesh(jointGeom, jointMat, jointEntries.length);
                inst.name = 'instanced_female_joints';
                const jRecords: StructureRecord[] = [];
                const jActive = activeLayersRef.current.joints ?? false;

                jointEntries.forEach((entry, idx) => {
                  const [jx, jy, jz] = entry.anchorFemale!;
                  const baseWorldMatrix = new THREE.Matrix4().makeTranslation(jx, jy, jz);
                  const baseColor = new THREE.Color(entry.color || '#ff9a3c');
                  const worldCenter = new THREE.Vector3(jx, jy, jz);
                  const baseWorldBox = jointGeom.boundingBox!.clone().applyMatrix4(baseWorldMatrix);
                  const radialDir = new THREE.Vector3(jx, (jy - BODY_CENTER.y) * 0.22, jz);
                  if (radialDir.lengthSq() < 0.0025) radialDir.set(1, 0, 0.2);
                  radialDir.normalize();

                  inst.setColorAt(idx, baseColor);
                  inst.setMatrixAt(idx, jActive ? baseWorldMatrix : _tmpZeroScaleMat);

                  const rec: StructureRecord = {
                    id: entry.key,
                    cleanName: cleanMeshName(entry.key),
                    layer: 'joints',
                    explodeTier: 'joints',
                    isSkinMesh: false,
                    geometry: jointGeom,
                    instanceId: idx,
                    isInstancedJoint: true,
                    baseWorldMatrix,
                    currentWorldMatrix: baseWorldMatrix.clone(),
                    baseColor,
                    localCenter: new THREE.Vector3(0, 0, 0),
                    worldCenter,
                    baseWorldBox,
                    worldBox: baseWorldBox.clone(),
                    radialDir,
                    visible: jActive,
                    matchesRegion: true,
                    bboxCenterY: jy,
                    bboxCenterAbsX: Math.abs(jx),
                  };
                  jRecords.push(rec);
                  recordsRef.current.push(rec);
                });
                inst.instanceMatrix.needsUpdate = true;
                if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
                inst.visible = jActive;
                masterGroup.add(inst);
                bvhQueueRef.current.push({ geometry: jointGeom, sessionId });
                scheduleBvhQueue();
                layerBatchesRef.current.set('joints', {
                  layerId: 'joints',
                  instanced: inst,
                  material: jointMat,
                  records: jRecords,
                });
              }

              // Dispose raw parsed glTF meshes/materials (we already cloned normalized geometries into batches)
              disposeSceneResources(gltf.scene);

              setLoadedLayersCount(FEMALE_ORDER.length);
              syncLayerStyles();
              onStatusUpdateRef.current?.(
                `Female Body ready · ${layerBatchesRef.current.size} draw calls (${recordsRef.current.length} structures).`
              );

              if (pendingFocusRef.current) {
                const pending = pendingFocusRef.current;
                const match = recordsRef.current.find((r) => r.id === pending.id);
                if (match) {
                  pendingFocusRef.current = null;
                  selectRecordRef.current(match, match.localCenter, true);
                }
              }
            },
            undefined,
            (err) => {
              console.warn('Female anatomy model load warning:', err);
              onStatusUpdateRef.current?.('Failed to load Female 3D anatomy model.');
            }
          );
        };

        loadFemale();
      } else {
        onStatusUpdateRef.current?.('Initializing Male 3D engine (batched layers + BVH)...');
      }

      return () => {
        active = false;
        catalogController.abort();
        dracoLoader.dispose();
        if (dracoLoaderRef.current === dracoLoader) dracoLoaderRef.current = null;
      };
    }, [bodySex, viewportNonce, buildLayerBatch, cleanMeshName, applyHighlightRecord, clearLabelPoolDom, scheduleBvhQueue, syncLayerStyles]);

    // Lazy-load Male layers on demand, packing each into 1 BatchedMesh draw call
    useEffect(() => {
      if (bodySex !== 'male') return;
      const masterGroup = masterGroupRef.current;
      const gltfLoader = gltfLoaderRef.current;
      if (!masterGroup || !gltfLoader) return;

      const sessionId = modelSessionIdRef.current;
      const activeConfigs = LAYER_CONFIGS.filter((c) => Boolean(activeLayers[c.id]));
      setTotalLayersCount(activeConfigs.length);
      setLoadedLayersCount(activeConfigs.filter((c) => loadedMaleLayersRef.current.has(c.id)).length);

      const toLoad = activeConfigs.filter(
        (c) => !loadedMaleLayersRef.current.has(c.id) && !loadingMaleLayersRef.current.has(c.id)
      );
      if (toLoad.length === 0) return;

      const loadLayer = (cfg: (typeof LAYER_CONFIGS)[number], url: string) => {
        loadingMaleLayersRef.current.add(cfg.id);
        onStatusUpdateRef.current?.(`Loading ${cfg.name}...`);

        gltfLoader.load(
          url,
          (gltf) => {
            if (sessionId !== modelSessionIdRef.current || bodySexRef.current !== 'male') {
              loadingMaleLayersRef.current.delete(cfg.id);
              disposeSceneResources(gltf.scene);
              return;
            }

            gltf.scene.updateMatrixWorld(true);
            const parserAny = gltf.parser as {
              associations?: Map<unknown, { nodes?: number; meshes?: number }>;
              json?: { nodes?: { name?: string }[]; meshes?: { name?: string }[] };
            };
            const resolveOriginalName = (obj: THREE.Object3D): string => {
              let curr: THREE.Object3D | null = obj;
              while (curr && curr !== gltf.scene) {
                const assoc = parserAny?.associations?.get(curr);
                if (assoc && typeof assoc.nodes === 'number') {
                  const n = parserAny.json?.nodes?.[assoc.nodes]?.name;
                  if (n) return n;
                }
                if (assoc && typeof assoc.meshes === 'number') {
                  const m = parserAny.json?.meshes?.[assoc.meshes]?.name;
                  if (m) return m;
                }
                curr = curr.parent;
              }
              return obj.name || 'Structure';
            };

            const items: { mesh: THREE.Mesh; id: string; color: THREE.Color; isSkin: boolean; isFascia?: boolean }[] = [];
            const fasciaItems: { mesh: THREE.Mesh; id: string; color: THREE.Color; isSkin: boolean; isFascia?: boolean }[] = [];
            gltf.scene.traverse((child) => {
              if (!(child as THREE.Mesh).isMesh) return;
              const mesh = child as THREE.Mesh;
              const id = resolveOriginalName(mesh);
              const color =
                cfg.id === 'skeleton'
                  ? new THREE.Color(0xe8ecef)
                  : extractBaseColor(mesh.material, cfg.defaultColor);
              if (cfg.id === 'muscles' && isFasciaMaterial(mesh.material)) {
                fasciaItems.push({ mesh, id, color, isSkin: false, isFascia: true });
              } else {
                items.push({ mesh, id, color, isSkin: false, isFascia: false });
              }
            });

            const entry = buildLayerBatch(cfg.id, items, sessionId);
            if (entry?.batch) {
              layerBatchesRef.current.set(cfg.id, entry);
              masterGroup.add(entry.batch);
            }

            if (cfg.id === 'muscles' && fasciaItems.length > 0) {
              const fasciaEntry = buildLayerBatch(
                'muscles',
                fasciaItems,
                sessionId,
                createFasciaMaterial()
              );
              if (fasciaEntry?.batch) {
                fasciaEntry.batch.visible = Boolean(
                  activeLayersRef.current.muscles && showFasciaRef.current && !peelSuperficialRef.current
                );
                fasciaEntry.batch.renderOrder = 4;
                fasciaBatchRef.current = fasciaEntry;
                masterGroup.add(fasciaEntry.batch);
              }
            }

            // Dispose raw GLTF wrapper meshes & materials (batched copies now live in BatchedMesh)
            disposeSceneResources(gltf.scene);

            loadingMaleLayersRef.current.delete(cfg.id);
            loadedMaleLayersRef.current.add(cfg.id);

            const nowTotal = LAYER_CONFIGS.filter((c) => activeLayersRef.current[c.id]).length;
            const nowLoaded = LAYER_CONFIGS.filter(
              (c) => activeLayersRef.current[c.id] && loadedMaleLayersRef.current.has(c.id)
            ).length;
            setTotalLayersCount(nowTotal);
            setLoadedLayersCount(nowLoaded);
            syncLayerStyles();

            onStatusUpdateRef.current?.(
              `Male Body · ${nowLoaded}/${nowTotal} batched layers (${layerBatchesRef.current.size} draw calls, ${recordsRef.current.length} structures).`
            );

            if (pendingFocusRef.current) {
              const pending = pendingFocusRef.current;
              const match = recordsRef.current.find(
                (r) => r.id === pending.id || r.cleanName.toLowerCase() === cleanMeshName(pending.id).toLowerCase()
              );
              if (match) {
                pendingFocusRef.current = null;
                selectRecordRef.current(match, match.localCenter, true);
              }
            }
          },
          undefined,
          (err) => {
            if (cfg.id === 'skeleton' && url === '/models/skeletal.glb') {
              loadLayer(cfg, '/models/skeleton.glb');
            } else {
              loadingMaleLayersRef.current.delete(cfg.id);
              console.warn(`Layer ${cfg.id} warning:`, err);
            }
          }
        );
      };

      toLoad.forEach((cfg) => loadLayer(cfg, cfg.file));
    }, [bodySex, activeLayers, viewportNonce, buildLayerBatch, cleanMeshName, syncLayerStyles]);

    // Sync layer visibility, isolation, renderMode, peelSuperficial, and regionFilter
    useEffect(() => {
      if (isolatedPartId) {
        const cleanId = cleanMeshName(isolatedPartId).toLowerCase();
        isolatedRecordRef.current =
          recordsRef.current.find(
            (r) => r.id === isolatedPartId || r.cleanName.toLowerCase() === cleanId
          ) || null;
      } else {
        isolatedRecordRef.current = null;
      }

      syncLayerStyles();

      if (isolatedRecordRef.current) {
        animateCameraToRecord(isolatedRecordRef.current);
      }
      if (showPartLabelsRef.current) {
        labelsDirtyRef.current = true;
        updateLabelsDom(true);
      }
    }, [
      activeLayers,
      isolatedPartId,
      fadeOthers,
      renderMode,
      peelSuperficial,
      showFascia,
      regionFilter,
      loadedLayersCount,
      cleanMeshName,
      syncLayerStyles,
      animateCameraToRecord,
      updateLabelsDom,
    ]);

    // Sync external deselection (e.g., user hits Clear in info panel)
    useEffect(() => {
      if (!selectedPart && selectedRecordRef.current) {
        applyHighlightRecord(null);
        syncLayerStyles();
      }
    }, [selectedPart, applyHighlightRecord, syncLayerStyles]);

    // Keyboard shortcuts
    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
          return;
        }
        const k = e.key.toLowerCase();
        if (k === 'h') {
          e.preventDefault();
          if (e.shiftKey) isolateCurrentPart();
          else if (e.altKey) showAllStructures();
          else hideSelectedPart();
        } else if (k === '1') {
          e.preventDefault();
          setCameraView('front');
        } else if (k === '3') {
          e.preventDefault();
          setCameraView('side');
        } else if (k === '7') {
          e.preventDefault();
          setCameraView('top');
        } else if (k === '9') {
          e.preventDefault();
          setCameraView('back');
        } else if (k === '.') {
          e.preventDefault();
          if (selectedRecordRef.current) animateCameraToRecord(selectedRecordRef.current);
          else resetCameraView();
        } else if (k === 'r') {
          e.preventDefault();
          toggleRotate();
        } else if (k === '+' || k === '=') {
          e.preventDefault();
          zoomIn();
        } else if (k === '-' || k === '_') {
          e.preventDefault();
          zoomOut();
        } else if (k === 'l') {
          e.preventDefault();
          togglePartLabels();
        } else if (k === 'escape') {
          selectRecordRef.current(null);
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }, [
      hideSelectedPart,
      isolateCurrentPart,
      showAllStructures,
      togglePartLabels,
      setCameraView,
      resetCameraView,
      animateCameraToRecord,
      toggleRotate,
      zoomIn,
      zoomOut,
    ]);

    return (
      <div
        ref={containerRef}
        id="viewer"
        className="relative w-full h-[460px] sm:h-[560px] md:h-[660px] rounded-xl overflow-hidden bg-[#080d16] border border-zinc-300 shadow-md select-none touch-none"
      >
        {/* Top Floating Toolbar + Status Pill */}
        <div className="absolute top-2.5 left-2.5 right-2.5 z-30 flex items-center justify-between gap-2 pointer-events-none">
          <div
            id="toolbar"
            className="flex items-center gap-1 bg-[#111a28]/95 backdrop-blur-md px-1.5 py-1 rounded-lg border border-[#29374a] shadow-lg pointer-events-auto min-w-0 overflow-x-auto"
          >
            <button
              id="zoomIn"
              onClick={zoomIn}
              className="px-1.5 xl:px-2 py-1 bg-[#1c2b40] hover:bg-[#0879bd] text-white rounded text-[11px] font-semibold flex items-center gap-1 transition-colors shrink-0 whitespace-nowrap"
              title="Zoom In [+]"
            >
              <ZoomIn className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Zoom</span>
            </button>
            <button
              id="zoomOut"
              onClick={zoomOut}
              className="px-1.5 xl:px-2 py-1 bg-[#1c2b40] hover:bg-[#0879bd] text-white rounded text-[11px] font-semibold flex items-center gap-1 transition-colors shrink-0 whitespace-nowrap"
              title="Zoom Out [-]"
            >
              <ZoomOut className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Out</span>
            </button>
            <button
              id="rotate"
              onClick={toggleRotate}
              className={`px-1.5 xl:px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors shrink-0 whitespace-nowrap ${
                isRotating ? 'bg-[#0879bd] text-white ring-1 ring-sky-400' : 'bg-[#1c2b40] hover:bg-[#285078] text-white'
              }`}
              title="Toggle 360 Turntable Orbit [R]"
            >
              <RotateCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Rotate</span>
            </button>
            <button
              id="reset"
              onClick={resetCameraView}
              className="px-1.5 xl:px-2 py-1 bg-[#1c2b40] hover:bg-[#285078] text-white rounded text-[11px] font-semibold flex items-center gap-1 transition-colors shrink-0 whitespace-nowrap"
              title="Reset Camera Center"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>

            <div className="h-4 w-px bg-[#29374a] mx-0.5 shrink-0" />

            <button
              onClick={() => setCameraView('front')}
              className="px-1.5 py-1 bg-[#1c2b40] hover:bg-[#0879bd] text-white rounded text-[11px] font-semibold transition-colors shrink-0 whitespace-nowrap"
              title="Front View [1]"
            >
              Front
            </button>
            <button
              onClick={() => setCameraView('side')}
              className="px-1.5 py-1 bg-[#1c2b40] hover:bg-[#0879bd] text-white rounded text-[11px] font-semibold transition-colors shrink-0 whitespace-nowrap"
              title="Side View [3]"
            >
              Side
            </button>
            <button
              onClick={() => setCameraView('top')}
              className="px-1.5 py-1 bg-[#1c2b40] hover:bg-[#0879bd] text-white rounded text-[11px] font-semibold transition-colors shrink-0 whitespace-nowrap"
              title="Top View [7]"
            >
              Top
            </button>
            <button
              onClick={() => setCameraView('back')}
              className="px-1.5 py-1 bg-[#1c2b40] hover:bg-[#0879bd] text-white rounded text-[11px] font-semibold transition-colors shrink-0 whitespace-nowrap"
              title="Back View [9]"
            >
              Back
            </button>
            <button
              onClick={() => setCameraView('perspective')}
              className="px-1.5 py-1 bg-[#1c2b40] hover:bg-[#0879bd] text-white rounded text-[11px] font-semibold transition-colors shrink-0 whitespace-nowrap"
              title="3/4 Perspective View"
            >
              3D
            </button>

            <div className="h-4 w-px bg-[#29374a] mx-0.5 shrink-0" />

            <button
              onClick={() => setShowShortcutsModal(true)}
              className="px-1.5 xl:px-2 py-1 bg-[#1c2b40] hover:bg-[#0879bd] text-amber-300 hover:text-white rounded text-[11px] font-semibold flex items-center gap-1 transition-colors shrink-0 whitespace-nowrap"
              title="Keyboard Shortcuts"
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Keys</span>
            </button>

            <button
              onClick={togglePartLabels}
              className={`px-1.5 xl:px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors shrink-0 whitespace-nowrap ${
                showPartLabels
                  ? 'bg-sky-600 hover:bg-sky-500 text-white'
                  : 'bg-[#1c2b40] hover:bg-[#253954] text-zinc-300 hover:text-white'
              }`}
              title="Toggle Ambient Labels [L]"
            >
              <Tag className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Labels: {showPartLabels ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          {/* System Status Pill */}
          <div className="shrink-0 pointer-events-none hidden sm:block">
            <div className="bg-[#111a28]/95 backdrop-blur-md px-2.5 py-1 rounded-lg border border-[#29374a] shadow-sm flex items-center gap-1.5 text-xs text-white whitespace-nowrap">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  loadedLayersCount < totalLayersCount
                    ? 'bg-amber-400 animate-pulse'
                    : bodySex === 'female'
                    ? 'bg-rose-400'
                    : 'bg-emerald-400'
                }`}
              />
              <span className="font-mono text-[10px]">
                {loadedLayersCount < totalLayersCount
                  ? `Loading ${loadedLayersCount}/${totalLayersCount}`
                  : `${bodySex === 'female' ? 'Female' : 'Male'} · ${loadedLayersCount} Layers`}
              </span>
            </div>
          </div>
        </div>

        {/* Unhide All Pill */}
        {hiddenCount > 0 && (
          <div className="absolute top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
            <button
              type="button"
              onClick={unhideAll}
              className="px-3 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-zinc-950 text-[11px] font-bold shadow-lg flex items-center gap-1.5 border border-amber-500/40 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Unhide All ({hiddenCount})</span>
            </button>
          </div>
        )}

        {/* Direct-DOM SVG Callout Leader Line (ZERO React re-renders during camera motion!) */}
        <svg
          ref={calloutSvgRef}
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
          style={{ opacity: 0, transition: 'opacity 120ms ease' }}
        >
          <circle
            ref={calloutRingRef}
            r="8"
            fill="none"
            stroke="#dc2626"
            strokeWidth="1.5"
            strokeOpacity="0.65"
          />
          <line
            ref={calloutLine1Ref}
            stroke="#dc2626"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <line
            ref={calloutLine2Ref}
            stroke="#dc2626"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <circle
            ref={calloutDotRef}
            r="3.8"
            fill="#dc2626"
            stroke="#080d16"
            strokeWidth="1.5"
          />
        </svg>

        {/* Tappable Muscle Name Pill + Fade/Isolate Controls at end of Callout Line */}
        <div
          ref={calloutGroupRef}
          style={{
            opacity: 0,
            pointerEvents: 'none',
            position: 'absolute',
            left: 0,
            top: 0,
            willChange: 'transform',
            transition: 'opacity 120ms ease',
          }}
          className="z-30 flex flex-col gap-1"
        >
          <button
            ref={calloutBtnRef}
            type="button"
            onClick={handleCalloutNameClick}
            className="flex items-center gap-1.5 pl-2.5 pr-2 py-1.5 rounded-full bg-[#0f172a]/95 hover:bg-red-700 text-white border border-red-600/80 shadow-2xl text-[11px] font-bold whitespace-nowrap max-w-[200px] sm:max-w-[240px] cursor-pointer active:scale-95"
            title="Tap name to open detailed clinical info"
          >
            <span
              ref={calloutBadgeDotRef}
              className="w-2 h-2 rounded-full shrink-0 bg-red-600"
            />
            <span ref={calloutNameRef} className="truncate" />
            <ChevronRight className="w-3.5 h-3.5 text-red-300 shrink-0" />
          </button>

          <div className="flex items-center gap-1">
            <button
              ref={calloutFadeBtnRef}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFadeOthersRef.current?.(!fadeOthersRef.current);
              }}
              style={{
                backgroundColor: 'rgba(15, 23, 42, 0.92)',
                borderColor: 'rgba(148, 163, 184, 0.4)',
              }}
              className="px-2 py-0.5 rounded-full border text-[10px] font-semibold text-white shadow-lg cursor-pointer hover:border-red-400 active:scale-95"
              title="Fade surrounding layers to 15% opacity"
            >
              Fade
            </button>
            <button
              ref={calloutIsolateBtnRef}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (isolatedRecordRef.current) {
                  showAllStructures();
                } else {
                  isolateCurrentPart();
                }
              }}
              style={{
                backgroundColor: 'rgba(15, 23, 42, 0.92)',
                borderColor: 'rgba(148, 163, 184, 0.4)',
              }}
              className="px-2 py-0.5 rounded-full border text-[10px] font-semibold text-white shadow-lg cursor-pointer hover:border-red-400 active:scale-95"
              title="Isolate selected structure [Shift+H]"
            >
              Isolate
            </button>
          </div>
        </div>

        {/* Pre-allocated Pooled Ambient Part Labels (updated via direct DOM refs, throttled) */}
        <div className="absolute inset-0 pointer-events-none z-10 overflow-hidden">
          {Array.from({ length: labelPoolSize }).map((_, idx) => (
            <button
              key={idx}
              ref={(el) => {
                labelPoolRefs.current[idx] = el;
              }}
              type="button"
              onClick={() => {
                const rec = labelPoolRecordRef.current[idx];
                if (rec) selectRecordRef.current(rec, rec.localCenter, false);
              }}
              style={{
                display: 'none',
                position: 'absolute',
                left: 0,
                top: 0,
                willChange: 'transform',
              }}
              className="pointer-events-auto items-center gap-1 px-2 py-0.5 rounded-full bg-[#0f172a]/85 text-zinc-200 border border-zinc-700/80 hover:border-sky-400 hover:text-white text-[10px] font-medium shadow-md whitespace-nowrap max-w-[140px] cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full shrink-0" />
              <span className="truncate" />
            </button>
          ))}
        </div>

        {/* Bottom Instructions Pill */}
        <div className="absolute bottom-2.5 left-2.5 z-20 text-[#b6c5d7] text-[10px] sm:text-[11px] bg-[#0a111c]/85 backdrop-blur-md px-2.5 py-1.5 rounded-lg border border-[#29374a] pointer-events-none">
          <span className="hidden sm:inline">Drag: Rotate · Scroll: Zoom · Click muscle: Callout · Click name: Info</span>
          <span className="sm:hidden">Drag: Rotate · Pinch: Zoom · Tap muscle → tap name</span>
        </div>

        {/* Keyboard Shortcuts Modal */}
        {showShortcutsModal && (
          <div className="absolute inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
            <div className="bg-[#0f172a] border border-zinc-700 rounded-xl p-4 sm:p-5 max-w-lg w-full max-h-[92vh] overflow-y-auto text-white shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div className="flex items-center gap-2">
                  <Keyboard className="w-5 h-5 text-sky-400" />
                  <h3 className="font-bold text-sm sm:text-base text-zinc-100">
                    3D Navigation &amp; Hotkeys
                  </h3>
                </div>
                <button
                  onClick={() => setShowShortcutsModal(false)}
                  className="text-zinc-400 hover:text-white p-1 rounded hover:bg-zinc-800"
                  aria-label="Close shortcuts modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="rounded-lg overflow-hidden border border-zinc-700 bg-black/60 flex items-center justify-center">
                <img
                  src="/images/z_anatomy_cheatsheet.png"
                  alt="Anatomical Shortcuts Cheat Sheet"
                  className="w-full h-auto object-contain max-h-52"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                <div className="bg-zinc-900/80 p-2 rounded border border-zinc-800 flex justify-between">
                  <span className="text-amber-400 font-bold">H</span>
                  <span className="text-zinc-300">Hide Selected</span>
                </div>
                <div className="bg-zinc-900/80 p-2 rounded border border-zinc-800 flex justify-between">
                  <span className="text-amber-400 font-bold">Shift + H</span>
                  <span className="text-zinc-300">Isolate</span>
                </div>
                <div className="bg-zinc-900/80 p-2 rounded border border-zinc-800 flex justify-between">
                  <span className="text-amber-400 font-bold">Alt + H</span>
                  <span className="text-zinc-300">Unhide All</span>
                </div>
                <div className="bg-zinc-900/80 p-2 rounded border border-zinc-800 flex justify-between">
                  <span className="text-amber-400 font-bold">1 / 3 / 7 / 9</span>
                  <span className="text-zinc-300">Views</span>
                </div>
                <div className="bg-zinc-900/80 p-2 rounded border border-zinc-800 flex justify-between">
                  <span className="text-amber-400 font-bold">R</span>
                  <span className="text-zinc-300">Auto-Rotate</span>
                </div>
                <div className="bg-zinc-900/80 p-2 rounded border border-zinc-800 flex justify-between">
                  <span className="text-amber-400 font-bold">L</span>
                  <span className="text-zinc-300">Labels</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* WebGL Context Lost / Recovery Overlay */}
        {(contextLost || webglError) && (
          <div
            role="alert"
            className="absolute inset-0 z-40 bg-[#080d16]/95 backdrop-blur-md flex items-center justify-center p-4"
          >
            <div className="max-w-md w-full rounded-2xl border border-slate-700 bg-slate-900 p-6 text-white shadow-2xl space-y-4 text-center">
              <div className="w-11 h-11 mx-auto rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold">
                  {webglError ? '3D Viewport Unavailable' : '3D WebGL Context Paused'}
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {webglError || 'GPU memory pressure paused the 3D context. Tap below to restore.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewportNonce((n) => n + 1)}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Restore 3D Viewport</span>
              </button>
            </div>
          </div>
        )}

        {/* Three.js Canvas */}
        <canvas ref={canvasRef} className="w-full h-full block cursor-grab active:cursor-grabbing" />
      </div>
    );
  }
);

AnatomyCanvas3DImpl.displayName = 'AnatomyCanvas3D';
export const AnatomyCanvas3D = memo(AnatomyCanvas3DImpl);
