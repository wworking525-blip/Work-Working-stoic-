import React, { useEffect, useRef, useState, useCallback, forwardRef, useImperativeHandle } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  loadSystemsMap,
  loadLexiconMap,
  loadDefinitionsMap,
  loadTa2Dictionary,
  loadFemaleCatalog,
} from '../utils/anatomyAssetCache';
import { AnatomyPartDef, AnatomySystem } from '../utils/anatomyData';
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
  RotateCw,
  Crosshair,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Box,
  Check,
  Eye,
  EyeOff,
  Layers,
  Sparkles,
  Keyboard,
  X,
  Info,
  Tag,
  AlertTriangle,
  Focus,
  Layers2,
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
  focusRegion: (regionId: PhysioRegionId) => void;
  focusStructure: (meshId: string, layerId?: AnatomicalLayerKey) => void;
}

export interface ProjectedPartLabel {
  id: string;
  name: string;
  layer: AnatomicalLayerKey;
  x: number;
  y: number;
  color: string;
  isSelected: boolean;
}

export interface AnatomyCanvas3DProps {
  system?: AnatomySystem;
  bodySex?: BodySex;
  onSelectPart: (part: AnatomyPartDef | null) => void;
  selectedPart: AnatomyPartDef | null;
  explodedProgress: number; // 0 to 1
  onExplodedProgressChange?: (progress: number) => void;
  activeLayers: Record<AnatomicalLayerKey, boolean>;
  renderMode: 'realistic' | 'xray' | 'wireframe';
  onStatusUpdate?: (status: string) => void;
  isolatedPartId?: string | null;
  onIsolatePart?: (partId: string | null) => void;
  showPartLabels?: boolean;
  onTogglePartLabels?: (show: boolean) => void;
  /** Opacity for superficial muscle layer peeling / depth inspection (0.05..1) */
  superficialOpacity?: number;
  /** When true, peels away superficial muscle layer to reveal deep joints, ligaments & nerves */
  peelSuperficial?: boolean;
  /** Clinical physiotherapy region filter for highlight & framing */
  regionFilter?: PhysioRegionId;
  /** Callback invoked when user clicks "Structure Details" in the Floating Focus Action Bar */
  onOpenDetails?: () => void;
}

const LAYER_CONFIGS: {
  id: AnatomicalLayerKey;
  name: string;
  file: string;
  defaultColor: number;
}[] = [
  { id: 'skeleton', name: 'Skeletal System', file: '/models/skeletal.glb', defaultColor: 0xe2e8f0 },
  { id: 'organs', name: 'Internal Organs', file: '/models/visceral.glb', defaultColor: 0xef4444 },
  { id: 'muscles', name: 'Muscular System', file: '/models/muscular.glb', defaultColor: 0xc2410c },
  { id: 'nervous', name: 'Nervous System', file: '/models/nervous.glb', defaultColor: 0xeab308 },
  { id: 'circulatory', name: 'Circulatory System', file: '/models/cardiovascular.glb', defaultColor: 0xdc2626 },
  { id: 'lymphatic', name: 'Lymphatic System', file: '/models/lymphatic.glb', defaultColor: 0x10b981 },
  { id: 'joints', name: 'Joints & Ligaments', file: '/models/joints.glb', defaultColor: 0x38bdf8 },
];

// Ergonomic camera & body coordinates (Meters)
const BODY_CENTER = new THREE.Vector3(0, 0.95, 0);
const DEFAULT_CAMERA_DIST = 2.45;

const MATERIAL_TEXTURE_KEYS = [
  'map',
  'lightMap',
  'bumpMap',
  'normalMap',
  'displacementMap',
  'roughnessMap',
  'metalnessMap',
  'alphaMap',
  'envMap',
  'emissiveMap',
  'aoMap',
  'clearcoatMap',
  'clearcoatRoughnessMap',
  'clearcoatNormalMap',
  'sheenColorMap',
  'sheenRoughnessMap',
  'specularIntensityMap',
  'specularColorMap',
  'thicknessMap',
  'transmissionMap',
] as const;

function disposeMaterialAndTextures(mat: THREE.Material | null | undefined): void {
  if (!mat) return;
  const anyMat = mat as unknown as Record<string, unknown>;
  for (const key of MATERIAL_TEXTURE_KEYS) {
    const tex = anyMat[key];
    if (tex && typeof (tex as THREE.Texture).dispose === 'function') {
      (tex as THREE.Texture).dispose();
    }
  }
  mat.dispose();
}

function disposeObject3D(root: THREE.Object3D | null | undefined): void {
  if (!root) return;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && typeof mesh.geometry.dispose === 'function') {
      mesh.geometry.dispose();
    }
    const mat = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(mat)) {
      mat.forEach(disposeMaterialAndTextures);
    } else if (mat) {
      disposeMaterialAndTextures(mat);
    }
  });
}

export const AnatomyCanvas3D = forwardRef<AnatomyCanvas3DHandle, AnatomyCanvas3DProps>(
  (
    {
      system,
      bodySex = 'male',
      onSelectPart,
      selectedPart,
      explodedProgress,
      onExplodedProgressChange,
      activeLayers,
      renderMode,
      onStatusUpdate,
      isolatedPartId,
      onIsolatePart,
      showPartLabels: propShowPartLabels,
      onTogglePartLabels,
      superficialOpacity = 1,
      peelSuperficial = false,
      regionFilter = 'all',
      onOpenDetails,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);

    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);

    const masterGroupRef = useRef<THREE.Group | null>(null);
    const layerGroupsRef = useRef<Map<AnatomicalLayerKey, THREE.Group>>(new Map());

    // Dictionaries
    const definitionsRef = useRef<Record<string, string>>({});
    const lexiconRef = useRef<Record<string, { la?: string; official?: boolean }>>({});
    const systemsMapRef = useRef<Record<string, string[]>>({});
    const ta2DictionaryRef = useRef<
      Record<string, { id?: string; en?: string; la?: string; fr?: string; es?: string; pt?: string; it?: string }>
    >({});

    // Tracking meshes & original states
    const meshesRef = useRef<THREE.Mesh[]>([]);
    const meshInitialPositionsRef = useRef<Map<THREE.Mesh, THREE.Vector3>>(new Map());
    const meshWorldRadialDirRef = useRef<Map<THREE.Mesh, THREE.Vector3>>(new Map());
    const meshInitialMaterialsRef = useRef<Map<THREE.Mesh, THREE.Material | THREE.Material[]>>(new Map());
    const meshInitialColorsRef = useRef<Map<THREE.Material, THREE.Color>>(new Map());
    const meshInitialEmissiveRef = useRef<Map<THREE.Material, THREE.Color>>(new Map());
    const isolatedMeshRef = useRef<THREE.Mesh | null>(null);
    const hiddenMeshIdsRef = useRef<Set<string>>(new Set());
    const [hiddenCount, setHiddenCount] = useState<number>(0);

    // Part Labels State (Adaptive Zoom Density & Visibility Option)
    const [showPartLabels, setShowPartLabels] = useState<boolean>(
      propShowPartLabels !== undefined ? propShowPartLabels : true
    );
    const showPartLabelsRef = useRef(showPartLabels);
    showPartLabelsRef.current = showPartLabels;

    useEffect(() => {
      if (propShowPartLabels !== undefined) {
        setShowPartLabels(propShowPartLabels);
      }
    }, [propShowPartLabels]);

    const togglePartLabels = useCallback(() => {
      setShowPartLabels((prev) => {
        const next = !prev;
        onTogglePartLabels?.(next);
        return next;
      });
    }, [onTogglePartLabels]);

    const [partLabels, setPartLabels] = useState<ProjectedPartLabel[]>([]);
    const selectedPartRef = useRef(selectedPart);
    selectedPartRef.current = selectedPart;

    // State
    const [isRotating, setIsRotating] = useState(false);
    const isRotatingRef = useRef(false);
    const [loadedLayersCount, setLoadedLayersCount] = useState(0);
    const [totalLayersCount, setTotalLayersCount] = useState(LAYER_CONFIGS.length);
    const [showShortcutsModal, setShowShortcutsModal] = useState(false);
    const [contextLost, setContextLost] = useState(false);
    const [webglError, setWebglError] = useState<string | null>(null);
    const [viewportNonce, setViewportNonce] = useState(0);
    const contextLostRef = useRef(false);

    // Dynamic refs to avoid re-triggering Three.js mount effects
    const bodySexRef = useRef<BodySex>(bodySex);
    bodySexRef.current = bodySex;
    const femaleCatalogRef = useRef<Map<string, FemaleCatalogEntry>>(new Map());
    const femaleCatalogListRef = useRef<FemaleCatalogEntry[]>([]);
    const loadedMaleLayersRef = useRef<Set<AnatomicalLayerKey>>(new Set());
    const loadingMaleLayersRef = useRef<Set<AnatomicalLayerKey>>(new Set());
    const maleSessionIdRef = useRef<number>(0);
    const dracoLoaderRef = useRef<DRACOLoader | null>(null);
    const gltfLoaderRef = useRef<GLTFLoader | null>(null);
    const cameraAnimRef = useRef<{ targetLook: THREE.Vector3; targetPos: THREE.Vector3 } | null>(null);
    const pendingFocusRef = useRef<{ id: string; layer?: AnatomicalLayerKey } | null>(null);
    const onSelectPartRef = useRef(onSelectPart);
    onSelectPartRef.current = onSelectPart;
    const activeLayersRef = useRef(activeLayers);
    activeLayersRef.current = activeLayers;
    const renderModeRef = useRef(renderMode);
    renderModeRef.current = renderMode;
    const explodedProgressRef = useRef(explodedProgress);
    explodedProgressRef.current = explodedProgress;

    // Fluid demand-driven render loop (sleeps completely at 0% GPU/CPU when idle)
    const framesToRenderRef = useRef<number>(0);
    const wakeRenderLoopRef = useRef<(() => void) | null>(null);
    const requestFrames = useCallback((count = 30) => {
      framesToRenderRef.current = Math.max(framesToRenderRef.current, count);
      wakeRenderLoopRef.current?.();
    }, []);

    const triggerRender = useCallback(() => {
      requestFrames(2);
    }, [requestFrames]);

    // Scratch math objects reused inside updateLabels() to avoid per-frame GC stalls
    const scratchFrustumRef = useRef<THREE.Frustum | null>(null);
    const scratchProjMatrixRef = useRef<THREE.Matrix4 | null>(null);
    const scratchWorldPosRef = useRef<THREE.Vector3 | null>(null);
    const scratchScreenPosRef = useRef<THREE.Vector3 | null>(null);
    const lastLabelUpdateRef = useRef<number>(0);
    const labelTrailingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Lazy dictionary loaders so 4.2 MB of definitions/TA2 JSON never blocks opening the 3D viewer
    const heavyDictsLoadedRef = useRef<boolean>(false);
    const heavyDictsLoadingRef = useRef<boolean>(false);

    // Load only tiny metadata dictionaries initially via shared cache; defer heavy JSON until user taps a part
    useEffect(() => {
      let isMounted = true;
      Promise.all([loadLexiconMap(), loadSystemsMap()])
        .then(([lexData, sysData]) => {
          if (!isMounted) return;
          if (lexData) lexiconRef.current = lexData;
          if (sysData) systemsMapRef.current = sysData;
        })
        .catch(() => {});
      return () => {
        isMounted = false;
      };
    }, []);

    const ensureHeavyDictionariesLoaded = useCallback(() => {
      if (heavyDictsLoadedRef.current || heavyDictsLoadingRef.current) return;
      heavyDictsLoadingRef.current = true;
      Promise.all([loadDefinitionsMap(), loadTa2Dictionary()])
        .then(([defsData, ta2Data]) => {
          if (defsData) definitionsRef.current = defsData;
          if (ta2Data) ta2DictionaryRef.current = ta2Data;
          heavyDictsLoadedRef.current = true;
          // Refresh currently selected part with rich TA2 & definition metadata if still selected
          const current = selectedPartRef.current;
          if (current) {
            const match = meshesRef.current.find(
              (m) => m.name === current.id || m.userData.originalName === current.id
            );
            const resolvedLayer = (match?.userData.layer as AnatomicalLayerKey) || 'muscles';
            const refreshed = getPartDossierInfoRef.current(current.id, resolvedLayer);
            onSelectPartRef.current(refreshed);
          }
        })
        .catch(() => {})
        .finally(() => {
          heavyDictsLoadingRef.current = false;
        });
    }, []);

    // Clean name helper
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

    // Adaptive Zoom 3D Part Labels Projection Engine (zero-allocation + diffed state updates)
    const updateLabels = useCallback(() => {
      if (!showPartLabelsRef.current) {
        setPartLabels((prev) => (prev.length > 0 ? [] : prev));
        return;
      }
      const container = containerRef.current;
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!container || !camera) return;

      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width <= 0 || height <= 0) return;

      const cameraTarget = controls ? controls.target : BODY_CENTER;
      const cameraDist = camera.position.distanceTo(cameraTarget);
      const isNarrow = width < 640;

      // Reuse scratch math objects to prevent GC pauses during orbit/pinch
      const frustum = scratchFrustumRef.current || (scratchFrustumRef.current = new THREE.Frustum());
      const projScreenMatrix = scratchProjMatrixRef.current || (scratchProjMatrixRef.current = new THREE.Matrix4());
      const worldPos = scratchWorldPosRef.current || (scratchWorldPosRef.current = new THREE.Vector3());
      const screenPos = scratchScreenPosRef.current || (scratchScreenPosRef.current = new THREE.Vector3());

      projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projScreenMatrix);

      const isCloseZoom = cameraDist < 1.65;
      const isMidZoom = cameraDist < 2.85;
      const maxLabels = isNarrow
        ? isCloseZoom ? 10 : isMidZoom ? 6 : 5
        : isCloseZoom ? 24 : isMidZoom ? 14 : 8;
      const minScreenDist = isNarrow
        ? isCloseZoom ? 84 : 112
        : isCloseZoom ? 68 : isMidZoom ? 96 : 120;

      const curExplode = explodedProgressRef.current;
      const selPart = selectedPartRef.current;
      const curActiveLayers = activeLayersRef.current;

      const candidates: {
        id: string;
        name: string;
        layer: AnatomicalLayerKey;
        x: number;
        y: number;
        color: string;
        distToCamera: number;
        isSelected: boolean;
      }[] = [];

      const meshes = meshesRef.current;
      for (let i = 0; i < meshes.length; i++) {
        const mesh = meshes[i];
        if (!mesh.visible) continue;
        const layerId = (mesh.userData.layer as AnatomicalLayerKey) || 'muscles';
        if (curActiveLayers[layerId] === false) continue;

        const rawName = (mesh.userData.originalName as string) || mesh.name || 'Structure';
        if (/^\?/.test(rawName.trim())) continue;
        const cleaned = cleanMeshName(rawName);
        if (!cleaned || /^\?/.test(cleaned)) continue;
        const isSelected = Boolean(
          selPart &&
            (mesh.name === selPart.id ||
              rawName === selPart.id ||
              cleaned === selPart.name)
        );
        if (layerId === 'skin' && !isSelected) continue;

        if (!mesh.userData.localCenter) {
          if (mesh.geometry) {
            if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
            const bbox = mesh.geometry.boundingBox;
            mesh.userData.localCenter = bbox ? bbox.getCenter(new THREE.Vector3()) : new THREE.Vector3();
          } else {
            mesh.userData.localCenter = new THREE.Vector3();
          }
        }

        worldPos.copy(mesh.userData.localCenter as THREE.Vector3);
        mesh.localToWorld(worldPos);

        if (curExplode > 0 && meshWorldRadialDirRef.current.has(mesh)) {
          const rad = meshWorldRadialDirRef.current.get(mesh)!;
          worldPos.addScaledVector(rad, curExplode * 0.85);
        }

        if (!frustum.containsPoint(worldPos)) continue;

        screenPos.copy(worldPos).project(camera);
        if (screenPos.z >= 1.0) continue;

        const screenX = (screenPos.x * 0.5 + 0.5) * width;
        const screenY = (-(screenPos.y * 0.5) + 0.5) * height;

        if (screenX < 28 || screenX > width - 28 || screenY < 56 || screenY > height - 38) continue;

        let color = '#38bdf8';
        if (layerId === 'skeleton') color = '#fbbf24';
        else if (layerId === 'muscles') color = '#f43f5e';
        else if (layerId === 'organs') color = '#10b981';
        else if (layerId === 'circulatory') color = '#ef4444';
        else if (layerId === 'nervous') color = '#a855f7';
        else if (layerId === 'lymphatic') color = '#22c55e';
        else if (layerId === 'joints') color = '#fb923c';

        const distToCam = worldPos.distanceTo(camera.position);

        candidates.push({
          id: rawName,
          name: cleaned,
          layer: layerId,
          x: Math.round(screenX),
          y: Math.round(screenY),
          color,
          distToCamera: distToCam,
          isSelected,
        });
      }

      candidates.sort((a, b) => {
        if (a.isSelected) return -1;
        if (b.isSelected) return 1;
        return a.distToCamera - b.distToCamera;
      });

      const chosen: ProjectedPartLabel[] = [];
      for (const cand of candidates) {
        if (chosen.length >= maxLabels) break;
        if (cand.isSelected) {
          chosen.push(cand);
          continue;
        }
        let overlaps = false;
        const minDX = isNarrow ? 120 : minScreenDist;
        const minDY = isNarrow ? 34 : 28;
        for (const ch of chosen) {
          if (Math.abs(cand.x - ch.x) < minDX && Math.abs(cand.y - ch.y) < minDY) {
            overlaps = true;
            break;
          }
        }
        if (!overlaps) {
          chosen.push(cand);
        }
      }

      // Skip React state updates if labels & positions didn't meaningfully change
      setPartLabels((prev) => {
        if (prev.length === chosen.length) {
          let same = true;
          for (let i = 0; i < prev.length; i++) {
            const p = prev[i];
            const c = chosen[i];
            if (
              p.id !== c.id ||
              p.layer !== c.layer ||
              p.isSelected !== c.isSelected ||
              Math.abs(p.x - c.x) >= 2 ||
              Math.abs(p.y - c.y) >= 2
            ) {
              same = false;
              break;
            }
          }
          if (same) return prev;
        }
        return chosen;
      });
    }, [cleanMeshName]);

    const updateLabelsRef = useRef(updateLabels);
    updateLabelsRef.current = updateLabels;

    const labelRafRef = useRef<number | null>(null);
    const scheduleUpdateLabels = useCallback(() => {
      if (!showPartLabelsRef.current) return;
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const elapsed = now - lastLabelUpdateRef.current;
      // Throttle label projection to ~8 fps during rapid orbit/pinch so phones never lag
      if (elapsed < 120) {
        if (!labelTrailingTimerRef.current) {
          labelTrailingTimerRef.current = setTimeout(() => {
            labelTrailingTimerRef.current = null;
            lastLabelUpdateRef.current = typeof performance !== 'undefined' ? performance.now() : Date.now();
            if (labelRafRef.current === null) {
              labelRafRef.current = requestAnimationFrame(() => {
                labelRafRef.current = null;
                updateLabelsRef.current();
              });
            }
          }, 125 - elapsed);
        }
        return;
      }
      if (labelRafRef.current !== null) return;
      lastLabelUpdateRef.current = now;
      labelRafRef.current = requestAnimationFrame(() => {
        labelRafRef.current = null;
        updateLabelsRef.current();
      });
    }, []);

    // Camera view setter (Z-Anatomy 1, 3, 7, 9 view presets)
    const setCameraView = useCallback((view: CameraViewPreset) => {
      const camera = cameraRef.current;
      const controls = controlsRef.current;
      if (!camera || !controls) return;
      cameraAnimRef.current = null;

      let target = BODY_CENTER.clone();
      let dist = DEFAULT_CAMERA_DIST;

      if (isolatedMeshRef.current && isolatedMeshRef.current.visible) {
        const box = new THREE.Box3().setFromObject(isolatedMeshRef.current);
        if (!box.isEmpty()) {
          target = box.getCenter(new THREE.Vector3());
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z);
          dist = Math.max(0.4, maxDim * 2.2);
        }
      }

      controls.target.copy(target);

      if (view === 'front') {
        camera.position.set(target.x, target.y, target.z + dist);
      } else if (view === 'side') {
        camera.position.set(target.x + dist, target.y, target.z);
      } else if (view === 'back') {
        camera.position.set(target.x, target.y, target.z - dist);
      } else if (view === 'top') {
        camera.position.set(target.x, target.y + dist, target.z + 0.01);
      } else if (view === 'perspective') {
        camera.position.set(
          target.x + dist * 0.62,
          target.y + dist * 0.32,
          target.z + dist * 0.72
        );
      }
      camera.lookAt(target);
      controls.update();
      requestFrames(45);
      triggerRender();
    }, [triggerRender, requestFrames]);

    const resetCameraView = useCallback(() => {
      isolatedMeshRef.current = null;
      setCameraView('front');
      requestFrames(45);
    }, [setCameraView, requestFrames]);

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
        requestFrames(30);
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
        requestFrames(30);
      }
    }, [requestFrames]);

    const toggleRotate = useCallback(() => {
      setIsRotating((prev) => {
        const next = !prev;
        isRotatingRef.current = next;
        if (controlsRef.current) {
          controlsRef.current.autoRotate = next;
        }
        requestFrames(60);
        return next;
      });
    }, [requestFrames]);

    const isolateCurrentPart = useCallback(() => {
      if (selectedPart && onIsolatePart) {
        onIsolatePart(selectedPart.id);
        requestFrames(45);
      }
    }, [selectedPart, onIsolatePart, requestFrames]);

    const unhideAll = useCallback(() => {
      hiddenMeshIdsRef.current.clear();
      setHiddenCount(0);
      isolatedMeshRef.current = null;
      if (onIsolatePart) {
        onIsolatePart(null);
      }
      meshesRef.current.forEach((mesh) => {
        const layerId = mesh.userData.layer as AnatomicalLayerKey;
        const layerActive = activeLayersRef.current[layerId] ?? true;
        mesh.visible = layerActive;
      });
      requestFrames(45);
      triggerRender();
    }, [onIsolatePart, triggerRender, requestFrames]);

    const showAllStructures = useCallback(() => {
      hiddenMeshIdsRef.current.clear();
      setHiddenCount(0);
      isolatedMeshRef.current = null;
      if (onIsolatePart) {
        onIsolatePart(null);
      }
      meshesRef.current.forEach((mesh) => {
        const layerId = mesh.userData.layer as AnatomicalLayerKey;
        const layerActive = activeLayersRef.current[layerId] ?? true;
        mesh.visible = layerActive;
      });
      resetCameraView();
      requestFrames(45);
      triggerRender();
    }, [onIsolatePart, resetCameraView, triggerRender, requestFrames]);

    const hideSelectedPart = useCallback(() => {
      if (!selectedPart) return;
      const targetMesh = meshesRef.current.find(
        (m) =>
          m.name === selectedPart.id ||
          m.userData.originalName === selectedPart.id ||
          cleanMeshName((m.userData.originalName as string) || m.name) === selectedPart.name
      );
      if (targetMesh) {
        const key = (targetMesh.userData.originalName as string) || targetMesh.name;
        hiddenMeshIdsRef.current.add(key);
        hiddenMeshIdsRef.current.add(targetMesh.name);
        setHiddenCount((prev) => prev + 1);
        targetMesh.visible = false;
        onSelectPartRef.current(null);
        requestFrames(30);
        triggerRender();
      }
    }, [selectedPart, cleanMeshName, triggerRender, requestFrames]);

    const zoomToSelectedPart = useCallback(() => {
      if (!selectedPart) return;
      const targetMesh = meshesRef.current.find(
        (m) =>
          m.name === selectedPart.id ||
          m.userData.originalName === selectedPart.id ||
          cleanMeshName((m.userData.originalName as string) || m.name) === selectedPart.name
      );
      if (targetMesh) {
        animateCameraToMeshRef.current(targetMesh);
        requestFrames(60);
      }
    }, [selectedPart, cleanMeshName, requestFrames]);

    const focusRegion = useCallback(
      (targetRegion: PhysioRegionId) => {
        const camera = cameraRef.current;
        const controls = controlsRef.current;
        if (!camera || !controls) return;
        const def = getPhysioRegionDef(targetRegion);
        const look = new THREE.Vector3(...def.cameraTarget);
        const viewDir = camera.position.clone().sub(controls.target);
        if (viewDir.lengthSq() < 0.0001) {
          viewDir.set(0, 0.1, 1);
        }
        viewDir.normalize();
        cameraAnimRef.current = {
          targetLook: look,
          targetPos: look.clone().addScaledVector(viewDir, def.cameraDist),
        };
        requestFrames(80);
      },
      [requestFrames]
    );

    // Smoothly animate camera to frame a selected mesh
    const animateCameraToMesh = useCallback(
      (mesh: THREE.Mesh) => {
        const camera = cameraRef.current;
        const controls = controlsRef.current;
        if (!camera || !controls) return;

        mesh.updateWorldMatrix(true, false);
        const box = new THREE.Box3().setFromObject(mesh);
        if (box.isEmpty()) return;

        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z);
        const dist = THREE.MathUtils.clamp(maxDim * 2.5, 0.38, 1.85);

        const viewDir = camera.position.clone().sub(controls.target);
        if (viewDir.lengthSq() < 0.0001) {
          viewDir.set(0, 0.15, 1);
        }
        viewDir.normalize();

        cameraAnimRef.current = {
          targetLook: center,
          targetPos: center.clone().addScaledVector(viewDir, dist),
        };
        requestFrames(90);
      },
      [requestFrames]
    );

    const animateCameraToMeshRef = useRef(animateCameraToMesh);
    animateCameraToMeshRef.current = animateCameraToMesh;

    // Expose methods to parent
    useImperativeHandle(ref, () => ({
      zoomIn,
      zoomOut,
      toggleRotate,
      resetView: resetCameraView,
      setView: setCameraView,
      isolateCurrentPart,
      showAllStructures,
      unhideAll,
      focusRegion,
      focusStructure: (meshId: string, layerId?: AnatomicalLayerKey) => {
        const cleanTarget = cleanMeshName(meshId).toLowerCase();
        const match = meshesRef.current.find((m) => {
          if (!m.name) return false;
          const origName = (m.userData.originalName as string) || '';
          if (m.name === meshId || (origName && origName === meshId)) return true;
          return (
            cleanMeshName(origName || m.name).toLowerCase() === cleanTarget ||
            cleanMeshName(m.name).toLowerCase() === cleanTarget
          );
        });
        if (match) {
          pendingFocusRef.current = null;
          match.visible = true;
          ensureHeavyDictionariesLoaded();
          const resolvedLayer = (match.userData.layer as AnatomicalLayerKey) || layerId || 'muscles';
          const dossierName = (match.userData.originalName as string) || match.name;
          const dossier = getPartDossierInfoRef.current(dossierName, resolvedLayer);
          onSelectPartRef.current(dossier);
          animateCameraToMeshRef.current(match);
          requestFrames(60);
        } else {
          pendingFocusRef.current = { id: meshId, layer: layerId };
        }
      },
    }));

    // Find Latin name, TA2 nomenclature, and clinical definition for a mesh
    const getPartDossierInfo = useCallback(
      (meshName: string, layerId: AnatomicalLayerKey): AnatomyPartDef => {
        const isFemale = bodySexRef.current === 'female';
        const cleaned = cleanMeshName(meshName);
        const bareName = meshName.replace(/\.[lr]$/i, '').replace(/^\(|\)$/g, '').trim();

        const femaleClinical = isFemale ? FEMALE_PART_CLINICAL_NOTES[meshName] : undefined;
        const femaleCatalogItem = isFemale ? femaleCatalogRef.current.get(meshName) : undefined;

        // Check lexicon
        const lexEntry =
          lexiconRef.current[meshName] ||
          lexiconRef.current[bareName] ||
          lexiconRef.current[`(${bareName})`];

        // Check Z-Anatomy TA2 Dictionary for international terminology & translations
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
          ? {
              es: ta2Entry.es,
              fr: ta2Entry.fr,
              pt: ta2Entry.pt,
              it: ta2Entry.it,
            }
          : undefined;

        // Check definitions
        let defText =
          femaleClinical?.description ||
          definitionsRef.current[meshName] ||
          definitionsRef.current[bareName] ||
          definitionsRef.current[`(${bareName})`] ||
          definitionsRef.current[cleaned.replace(/\s*\((Left|Right)\)$/i, '')];

        if (!defText) {
          defText = `The ${cleaned} is a fundamental structural component of the ${
            femaleCatalogItem?.category?.toLowerCase() || layerId
          } system, providing crucial anatomical coordination, biomechanical integrity, and physiological support.`;
        } else {
          // Clean up formatting
          defText = defText.replace(/==.*?==/g, '').replace(/\s+/g, ' ').trim();
        }

        // Check systems map
        let systemName = femaleCatalogItem?.category || layerId;
        if (!isFemale) {
          for (const [sys, list] of Object.entries(systemsMapRef.current)) {
            if (list.includes(meshName) || list.includes(bareName)) {
              systemName = sys as any;
              break;
            }
          }
        }

        const highYield =
          femaleClinical?.highYieldFact ||
          `High-yield landmark for USMLE board questions; essential for surgical margins, innervations, and regional pathologies of the ${systemName} system.`;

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
          color: femaleCatalogItem?.color || '#38bdf8',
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

    // Initialize Three.js scene ONCE on mount (or when viewportNonce resets after recovery)
    useEffect(() => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;

      contextLostRef.current = false;
      setContextLost(false);
      setWebglError(null);

      const width = container.clientWidth || 800;
      const height = container.clientHeight || 560;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x080d16); // High-contrast clinical dark viewport
      sceneRef.current = scene;

      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
      const initialDist = width < 500 ? DEFAULT_CAMERA_DIST * 1.18 : DEFAULT_CAMERA_DIST;
      camera.position.set(0, 0.95, initialDist);
      cameraRef.current = camera;

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          canvas,
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
        });
      } catch (err: any) {
        console.warn('WebGLRenderer initialization failed:', err);
        setWebglError(err?.message || '3D WebGL context could not be initialized.');
        sceneRef.current = null;
        cameraRef.current = null;
        return;
      }

      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.3;
      rendererRef.current = renderer;

      const controls = new OrbitControls(camera, canvas);
      controls.enableDamping = true;
      controls.dampingFactor = 0.05;
      controls.maxDistance = 10;
      controls.minDistance = 0.3;
      controls.target.copy(BODY_CENTER);
      controls.autoRotate = isRotatingRef.current;
      controls.autoRotateSpeed = 2.0;
      controlsRef.current = controls;

      const handleControlsChange = () => {
        requestFrames(4);
        scheduleUpdateLabels();
      };
      const handleControlsStart = () => {
        cameraAnimRef.current = null;
        requestFrames(10);
      };
      controls.addEventListener('change', handleControlsChange);
      controls.addEventListener('start', handleControlsStart);

      // Realistic medical lighting
      const ambientLight = new THREE.HemisphereLight(0xffffff, 0x1e293b, 1.8);
      scene.add(ambientLight);

      const dirLight1 = new THREE.DirectionalLight(0xffffff, 2.2);
      dirLight1.position.set(4, 6, 5);
      scene.add(dirLight1);

      const dirLight2 = new THREE.DirectionalLight(0x93c5fd, 1.2);
      dirLight2.position.set(-4, -1, -3);
      scene.add(dirLight2);

      const rimLight = new THREE.DirectionalLight(0xffffff, 1.0);
      rimLight.position.set(0, 4, -5);
      scene.add(rimLight);

      // Floor grid at base of feet (y = 0)
      const grid = new THREE.GridHelper(4, 20, 0x334155, 0x1e293b);
      grid.position.y = 0;
      (grid.material as THREE.Material).opacity = 0.35;
      (grid.material as THREE.Material).transparent = true;
      scene.add(grid);

      // Master group for all body models
      const masterGroup = new THREE.Group();
      masterGroup.name = 'masterHumanBody';
      masterGroupRef.current = masterGroup;
      scene.add(masterGroup);

      // Multi-touch-safe pointer click detection & Raycasting (prevents pinch-to-zoom from selecting/freezing)
      const activePointers = new Map<number, { x: number; y: number }>();
      let wasMultiTouch = false;
      let startPos = { x: 0, y: 0 };

      const handlePointerDown = (e: PointerEvent) => {
        activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (activePointers.size >= 2) {
          wasMultiTouch = true;
        } else {
          wasMultiTouch = false;
          startPos = { x: e.clientX, y: e.clientY };
        }
      };

      const handlePointerCancel = (e: PointerEvent) => {
        activePointers.delete(e.pointerId);
        if (activePointers.size === 0) wasMultiTouch = false;
      };

      const handlePointerUp = (e: PointerEvent) => {
        const hadPointer = activePointers.has(e.pointerId);
        activePointers.delete(e.pointerId);
        const ignoreTap = wasMultiTouch || activePointers.size > 0;
        if (activePointers.size === 0) wasMultiTouch = false;
        if (!hadPointer || ignoreTap || contextLostRef.current) return;

        const dist = Math.hypot(e.clientX - startPos.x, e.clientY - startPos.y);
        if (dist >= 6) return; // Ignore drag/orbit operations

        const rect = container.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const mouse = new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          -((e.clientY - rect.top) / rect.height) * 2 + 1
        );

        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(mouse, camera);

        const visibleMeshes = meshesRef.current.filter((m) => {
          const layerId = (m.userData.layer as AnatomicalLayerKey) || 'muscles';
          return (activeLayersRef.current[layerId] ?? true) && m.visible;
        });
        const intersects = raycaster.intersectObjects(visibleMeshes, false);

        if (intersects.length > 0 && intersects[0].point) {
          ensureHeavyDictionariesLoaded();
          // Always pick through translucent outer skin to hit internal structures first
          const nonSkinHit = intersects.find((i) => i.object.userData.layer !== 'skin');
          let hit = nonSkinHit || intersects[0];
          // In X-Ray mode, user looks through translucent soft tissues to see skeleton/organs
          if (renderModeRef.current === 'xray') {
            const skeletonHit = intersects.find(
              (i) =>
                i.object.userData.layer === 'skeleton' ||
                i.object.userData.layer === 'joints'
            );
            const organHit = intersects.find(
              (i) =>
                i.object.userData.layer === 'organs' ||
                i.object.userData.layer === 'lymphatic' ||
                i.object.userData.layer === 'circulatory' ||
                i.object.userData.layer === 'nervous'
            );
            hit = skeletonHit || organHit || nonSkinHit || intersects[0];
          }

          const hitMesh = hit.object as THREE.Mesh;
          const rawName = (hitMesh.userData.originalName as string) || hitMesh.name || 'Anatomical Structure';
          const layerId = (hitMesh.userData.layer as AnatomicalLayerKey) || 'muscles';

          const partDef = getPartDossierInfoRef.current(rawName, layerId);
          onSelectPartRef.current(partDef);
          animateCameraToMeshRef.current(hitMesh);
          requestFrames(60);
          return;
        }

        onSelectPartRef.current(null);
        requestFrames(20);
      };

      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointercancel', handlePointerCancel);

      const handleResize = () => {
        if (contextLostRef.current || !container || !renderer || !camera) return;
        const w = Math.floor(container.clientWidth);
        const h = Math.floor(container.clientHeight);
        if (w <= 0 || h <= 0) return;

        const curSize = new THREE.Vector2();
        renderer.getSize(curSize);
        if (Math.abs(curSize.x - w) < 2 && Math.abs(curSize.y - h) < 2) return;

        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        if (sceneRef.current) renderer.render(sceneRef.current, camera);
        scheduleUpdateLabels();
      };

      const resizeObserver = new ResizeObserver(handleResize);
      resizeObserver.observe(container);

      // True demand-driven animation loop: sleeps cleanly at 0% CPU/GPU whenever nothing is moving
      let animFrameId: number | null = null;
      let disposed = false;

      const animate = () => {
        animFrameId = null;
        if (disposed || contextLostRef.current) return;

        const controlsObj = controlsRef.current;
        const cameraObj = cameraRef.current;
        let needsRender = isRotatingRef.current;
        let keepLoopAlive = isRotatingRef.current;

        if (cameraAnimRef.current && controlsObj && cameraObj) {
          const anim = cameraAnimRef.current;
          controlsObj.target.lerp(anim.targetLook, 0.14);
          cameraObj.position.lerp(anim.targetPos, 0.14);
          needsRender = true;
          keepLoopAlive = true;
          if (
            controlsObj.target.distanceTo(anim.targetLook) < 0.004 &&
            cameraObj.position.distanceTo(anim.targetPos) < 0.004
          ) {
            controlsObj.target.copy(anim.targetLook);
            cameraObj.position.copy(anim.targetPos);
            cameraAnimRef.current = null;
          }
        }
        if (controlsObj) {
          controlsObj.autoRotate = isRotatingRef.current;
          if (controlsObj.update()) {
            needsRender = true;
            keepLoopAlive = true;
          }
        }
        if (framesToRenderRef.current > 0) {
          needsRender = true;
          framesToRenderRef.current--;
          if (framesToRenderRef.current > 0) keepLoopAlive = true;
        }
        if (needsRender && rendererRef.current && sceneRef.current && cameraRef.current) {
          rendererRef.current.render(sceneRef.current, cameraRef.current);
          scheduleUpdateLabels();
        }
        if (keepLoopAlive && !disposed && !contextLostRef.current) {
          animFrameId = requestAnimationFrame(animate);
        }
      };

      const wakeRenderLoop = () => {
        if (disposed || contextLostRef.current) return;
        if (animFrameId === null) {
          animFrameId = requestAnimationFrame(animate);
        }
      };
      wakeRenderLoopRef.current = wakeRenderLoop;

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        contextLostRef.current = true;
        setContextLost(true);
        if (animFrameId !== null) {
          cancelAnimationFrame(animFrameId);
          animFrameId = null;
        }
        onStatusUpdate?.('WebGL 3D context paused due to GPU pressure. Ready to restore.');
      };

      const handleContextRestored = () => {
        contextLostRef.current = false;
        setContextLost(false);
        setWebglError(null);
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        requestFrames(30);
        wakeRenderLoop();
        if (sceneRef.current && cameraRef.current) {
          renderer.render(sceneRef.current, cameraRef.current);
        }
        onStatusUpdate?.('3D WebGL viewport restored.');
      };

      canvas.addEventListener('webglcontextlost', handleContextLost, false);
      canvas.addEventListener('webglcontextrestored', handleContextRestored, false);

      // Draw initial frame then sleep until user interacts
      framesToRenderRef.current = 2;
      wakeRenderLoop();

      return () => {
        disposed = true;
        wakeRenderLoopRef.current = null;
        if (animFrameId !== null) {
          cancelAnimationFrame(animFrameId);
          animFrameId = null;
        }
        if (labelRafRef.current !== null) {
          cancelAnimationFrame(labelRafRef.current);
          labelRafRef.current = null;
        }
        if (labelTrailingTimerRef.current !== null) {
          clearTimeout(labelTrailingTimerRef.current);
          labelTrailingTimerRef.current = null;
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

        disposeObject3D(scene);
        scene.clear();

        layerGroupsRef.current.clear();
        loadedMaleLayersRef.current.clear();
        loadingMaleLayersRef.current.clear();
        meshesRef.current = [];
        meshInitialPositionsRef.current.clear();
        meshWorldRadialDirRef.current.clear();
        meshInitialMaterialsRef.current.clear();
        meshInitialColorsRef.current.clear();
        meshInitialEmissiveRef.current.clear();
        isolatedMeshRef.current = null;

        renderer.dispose();
        rendererRef.current = null;
        sceneRef.current = null;
        cameraRef.current = null;
        controlsRef.current = null;
        masterGroupRef.current = null;
      };
    }, [requestFrames, scheduleUpdateLabels, viewportNonce]);

    // Z-Anatomy Keyboard Shortcuts (matching Anatomy-shortcuts.py)
    useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
        // Do not intercept if user is typing in form inputs
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
          return;
        }

        const key = e.key;

        // H, Shift+H, Alt+H
        if (key === 'h' || key === 'H') {
          e.preventDefault();
          if (e.shiftKey) {
            isolateCurrentPart();
          } else if (e.altKey) {
            showAllStructures();
          } else {
            hideSelectedPart();
          }
          return;
        }

        // 1: Front View (Coronal anterior)
        if (key === '1') {
          e.preventDefault();
          setCameraView('front');
          return;
        }

        // 3: Side View (Sagittal right lateral)
        if (key === '3') {
          e.preventDefault();
          setCameraView('side');
          return;
        }

        // 7: Top View (Axial superior)
        if (key === '7') {
          e.preventDefault();
          setCameraView('top');
          return;
        }

        // 9: Back View (Posterior)
        if (key === '9') {
          e.preventDefault();
          setCameraView('back');
          return;
        }

        // . (Period): Frame / Center selected structure
        if (key === '.' || key === 'Decimal') {
          e.preventDefault();
          if (selectedPart) {
            const targetMesh = meshesRef.current.find(
              (m) =>
                m.name === selectedPart.id ||
                m.userData.originalName === selectedPart.id ||
                cleanMeshName((m.userData.originalName as string) || m.name) === selectedPart.name
            );
            if (targetMesh && controlsRef.current && cameraRef.current) {
              const box = new THREE.Box3().setFromObject(targetMesh);
              if (!box.isEmpty()) {
                const center = box.getCenter(new THREE.Vector3());
                const size = box.getSize(new THREE.Vector3());
                const maxDim = Math.max(size.x, size.y, size.z);
                const dist = Math.max(0.4, maxDim * 2.2);
                controlsRef.current.target.copy(center);
                cameraRef.current.position.set(center.x, center.y, center.z + dist);
                controlsRef.current.update();
                triggerRender();
              }
            }
          } else {
            resetCameraView();
          }
          return;
        }

        // R: Toggle 360 Turntable
        if (key === 'r' || key === 'R') {
          e.preventDefault();
          toggleRotate();
          return;
        }

        // + / =: Zoom In
        if (key === '+' || key === '=') {
          e.preventDefault();
          zoomIn();
          return;
        }

        // - / _: Zoom Out
        if (key === '-' || key === '_') {
          e.preventDefault();
          zoomOut();
          return;
        }

        // L: Toggle 3D Part Names & Labels
        if (key === 'l' || key === 'L') {
          e.preventDefault();
          togglePartLabels();
          return;
        }
      };

      window.addEventListener('keydown', handleKeyDown);
      return () => {
        window.removeEventListener('keydown', handleKeyDown);
      };
    }, [
      hideSelectedPart,
      isolateCurrentPart,
      showAllStructures,
      togglePartLabels,
      setCameraView,
      resetCameraView,
      selectedPart,
      cleanMeshName,
      toggleRotate,
      zoomIn,
      zoomOut,
      triggerRender,
    ]);

    // Reset scene & load base model when bodySex switches (Female loads single GLB; Male initializes lazy loader)
    useEffect(() => {
      const masterGroup = masterGroupRef.current;
      if (!masterGroup) return;

      maleSessionIdRef.current += 1;
      const sessionId = maleSessionIdRef.current;
      cameraAnimRef.current = null;
      pendingFocusRef.current = null;

      // Clear any previously loaded body before loading the active sex model
      disposeObject3D(masterGroup);
      while (masterGroup.children.length > 0) {
        masterGroup.remove(masterGroup.children[0]);
      }
      layerGroupsRef.current.clear();
      loadedMaleLayersRef.current.clear();
      loadingMaleLayersRef.current.clear();
      meshesRef.current = [];
      meshInitialPositionsRef.current.clear();
      meshWorldRadialDirRef.current.clear();
      meshInitialMaterialsRef.current.clear();
      meshInitialColorsRef.current.clear();
      meshInitialEmissiveRef.current.clear();
      isolatedMeshRef.current = null;
      setPartLabels([]);
      setLoadedLayersCount(0);

      dracoLoaderRef.current?.dispose();
      const dracoLoader = new DRACOLoader();
      dracoLoader.setDecoderPath('/draco/');
      dracoLoaderRef.current = dracoLoader;

      const gltfLoader = new GLTFLoader();
      gltfLoader.setDRACOLoader(dracoLoader);
      gltfLoader.setMeshoptDecoder(MeshoptDecoder);
      gltfLoaderRef.current = gltfLoader;

      let isMounted = true;
      const catalogController = new AbortController();

      const computeRadialDirection = (mesh: THREE.Mesh) => {
        mesh.updateWorldMatrix(true, false);
        const box = new THREE.Box3().setFromObject(mesh);
        const center = box.isEmpty()
          ? mesh.getWorldPosition(new THREE.Vector3())
          : box.getCenter(new THREE.Vector3());
        mesh.userData.bboxCenterY = center.y;
        mesh.userData.bboxCenterAbsX = Math.abs(center.x);
        const radDir = new THREE.Vector3(
          center.x - BODY_CENTER.x,
          (center.y - BODY_CENTER.y) * 0.22,
          center.z - BODY_CENTER.z
        );
        if (radDir.lengthSq() < 0.0025) {
          const lower = ((mesh.userData.originalName as string) || mesh.name).toLowerCase();
          const isLeft = lower.includes('.l') || lower.includes('_l') || lower.includes('left');
          radDir.set(isLeft ? 1 : -1, 0, 0.25);
        }
        return radDir.normalize();
      };

      const applyInitialExplode = (mesh: THREE.Mesh, layerId: AnatomicalLayerKey) => {
        const prog = explodedProgressRef.current;
        if (prog <= 0.001) return;
        const origPos = meshInitialPositionsRef.current.get(mesh);
        const radDir = meshWorldRadialDirRef.current.get(mesh);
        if (!origPos || !radDir) return;
        const layerMul = layerId === 'muscles' ? 1.5 : layerId === 'organs' ? 1.0 : 0.55;
        mesh.position.copy(origPos).addScaledVector(radDir, prog * 0.42 * layerMul);
      };

      if (bodySex === 'female') {
        const FEMALE_LAYER_ORDER: AnatomicalLayerKey[] = [
          'skin',
          'skeleton',
          'muscles',
          'organs',
          'circulatory',
          'nervous',
          'lymphatic',
          'joints',
        ];
        setTotalLayersCount(FEMALE_LAYER_ORDER.length);
        onStatusUpdate?.('Loading Female 3D Anatomical Atlas (HRA + BodyParts3D + MakeHuman)...');

        const loadFemaleAtlas = async () => {
          try {
            if (femaleCatalogListRef.current.length === 0) {
              const catData = await loadFemaleCatalog();
              if (Array.isArray(catData)) {
                if (!isMounted || sessionId !== maleSessionIdRef.current) return;
                femaleCatalogListRef.current = catData;
                const map = new Map<string, FemaleCatalogEntry>();
                catData.forEach((entry) => map.set(entry.key, entry));
                femaleCatalogRef.current = map;
              }
            }
          } catch (err) {
            console.warn('Could not load female anatomy catalog:', err);
          }

          if (!isMounted || sessionId !== maleSessionIdRef.current) return;

          gltfLoader.load(
            '/models/female/anatomy-female.glb',
            (gltf) => {
              if (!isMounted || sessionId !== maleSessionIdRef.current) {
                disposeObject3D(gltf.scene);
                return;
              }

              gltf.scene.updateMatrixWorld(true);

              FEMALE_LAYER_ORDER.forEach((layerKey) => {
                const group = new THREE.Group();
                group.name = `layer_female_${layerKey}`;
                group.userData = { layerId: layerKey };
                group.visible = activeLayersRef.current[layerKey] ?? false;
                layerGroupsRef.current.set(layerKey, group);
                masterGroup.add(group);
              });

              const collected: { mesh: THREE.Mesh; groupName: string; layerId: AnatomicalLayerKey }[] = [];
              gltf.scene.traverse((child) => {
                if ((child as THREE.Mesh).isMesh) {
                  const mesh = child as THREE.Mesh;
                  let topGroup = mesh.parent;
                  while (topGroup && topGroup.parent && topGroup.parent !== gltf.scene) {
                    topGroup = topGroup.parent;
                  }
                  const groupName = topGroup?.name || 'organs';
                  const layerId = mapFemaleGroupToLayer(groupName, mesh.name);
                  collected.push({ mesh, groupName, layerId });
                }
              });

              collected.forEach(({ mesh, layerId }) => {
                const targetGroup = layerGroupsRef.current.get(layerId);
                if (!targetGroup) return;

                targetGroup.attach(mesh);

                const isInitiallyActive = activeLayersRef.current[layerId] ?? false;
                const isSkin = layerId === 'skin';
                mesh.visible = isInitiallyActive;
                mesh.userData = {
                  ...mesh.userData,
                  layer: layerId,
                  isSkinMesh: isSkin,
                  origPos: mesh.position.clone(),
                };

                const catEntry = femaleCatalogRef.current.get(mesh.name);
                const matColor = catEntry?.color || (isSkin ? '#e9b596' : '#c96f5d');
                const mat = new THREE.MeshStandardMaterial({
                  color: new THREE.Color(matColor),
                  roughness:
                    layerId === 'skeleton' ? 0.58 : layerId === 'muscles' ? 0.6 : isSkin ? 0.45 : 0.44,
                  metalness: 0.05,
                  side: isSkin ? THREE.FrontSide : THREE.DoubleSide,
                  transparent: isSkin,
                  opacity: isSkin ? 0.24 : 1.0,
                  depthWrite: !isSkin,
                });
                if (isSkin) {
                  mat.emissive.setHex(0xd98c6a);
                  mat.emissiveIntensity = 0.14;
                  mesh.renderOrder = 5;
                }

                if (Array.isArray(mesh.material)) {
                  mesh.material.forEach((m) => m.dispose());
                } else {
                  mesh.material?.dispose();
                }
                mesh.material = mat;

                meshesRef.current.push(mesh);
                meshInitialPositionsRef.current.set(mesh, mesh.position.clone());
                meshInitialMaterialsRef.current.set(mesh, mat);
                meshInitialColorsRef.current.set(mat, mat.color.clone());
                meshInitialEmissiveRef.current.set(mat, mat.emissive.clone());
                meshWorldRadialDirRef.current.set(mesh, computeRadialDirection(mesh));
                applyInitialExplode(mesh, layerId);
              });

              const jointsGroup = layerGroupsRef.current.get('joints');
              if (jointsGroup) {
                const jointGeom = new THREE.SphereGeometry(0.026, 16, 16);
                const jointsActive = activeLayersRef.current.joints ?? false;
                femaleCatalogListRef.current
                  .filter((entry) => entry.system === 'joints' && entry.anchorFemale)
                  .forEach((entry) => {
                    const [jx, jy, jz] = entry.anchorFemale!;
                    const jMat = new THREE.MeshStandardMaterial({
                      color: new THREE.Color(entry.color || '#ff9a3c'),
                      roughness: 0.35,
                      metalness: 0.1,
                      transparent: true,
                      opacity: 0.85,
                    });
                    const jMesh = new THREE.Mesh(jointGeom, jMat);
                    jMesh.name = entry.key;
                    jMesh.position.set(jx, jy, jz);
                    jMesh.visible = jointsActive;
                    jMesh.userData = {
                      layer: 'joints' as AnatomicalLayerKey,
                      origPos: jMesh.position.clone(),
                      baseOpacity: 0.85,
                    };
                    jointsGroup.add(jMesh);
                    meshesRef.current.push(jMesh);
                    meshInitialPositionsRef.current.set(jMesh, jMesh.position.clone());
                    meshInitialMaterialsRef.current.set(jMesh, jMat);
                    meshInitialColorsRef.current.set(jMat, jMat.color.clone());
                    meshInitialEmissiveRef.current.set(jMat, jMat.emissive.clone());
                    meshWorldRadialDirRef.current.set(jMesh, computeRadialDirection(jMesh));
                    applyInitialExplode(jMesh, 'joints');
                  });
              }

              setLoadedLayersCount(FEMALE_LAYER_ORDER.length);
              requestFrames(60);
              triggerRender();
              onStatusUpdate?.(
                `Female Body active: ${FEMALE_LAYER_ORDER.length} systems loaded (${meshesRef.current.length} structures ready).`
              );

              if (pendingFocusRef.current) {
                const pending = pendingFocusRef.current;
                const match = meshesRef.current.find((m) => m.name === pending.id);
                if (match) {
                  pendingFocusRef.current = null;
                  ensureHeavyDictionariesLoaded();
                  const resolvedLayer = (match.userData.layer as AnatomicalLayerKey) || pending.layer || 'organs';
                  onSelectPartRef.current(getPartDossierInfoRef.current(match.name, resolvedLayer));
                  animateCameraToMeshRef.current(match);
                }
              }
            },
            undefined,
            (err) => {
              console.warn('Female anatomy model load warning:', err);
              onStatusUpdate?.('Failed to load Female 3D anatomy model.');
            }
          );
        };

        loadFemaleAtlas();
      } else {
        onStatusUpdate?.('Initializing Male 3D anatomical engine (lazy layer loading)...');
      }

      return () => {
        isMounted = false;
        catalogController.abort();
        dracoLoader.dispose();
        if (dracoLoaderRef.current === dracoLoader) {
          dracoLoaderRef.current = null;
        }
      };
    }, [bodySex, onStatusUpdate, triggerRender, requestFrames, viewportNonce]);

    // Lazy-load Male layers on demand whenever unchecked layers are toggled ON
    useEffect(() => {
      if (bodySex !== 'male') return;
      const masterGroup = masterGroupRef.current;
      const gltfLoader = gltfLoaderRef.current;
      if (!masterGroup || !gltfLoader) return;

      const sessionId = maleSessionIdRef.current;
      const activeMaleConfigs = LAYER_CONFIGS.filter((cfg) => Boolean(activeLayers[cfg.id]));
      const activeTargetCount = activeMaleConfigs.length;
      setTotalLayersCount(activeTargetCount);

      const loadedActiveCount = activeMaleConfigs.filter((cfg) =>
        loadedMaleLayersRef.current.has(cfg.id)
      ).length;
      setLoadedLayersCount(loadedActiveCount);

      const toLoad = activeMaleConfigs.filter(
        (cfg) => !loadedMaleLayersRef.current.has(cfg.id) && !loadingMaleLayersRef.current.has(cfg.id)
      );
      if (toLoad.length === 0) return;

      const computeRadialDirection = (mesh: THREE.Mesh) => {
        const worldPos = new THREE.Vector3();
        mesh.getWorldPosition(worldPos);
        const radDir = new THREE.Vector3(worldPos.x, 0, worldPos.z);
        if (radDir.length() < 0.05) {
          const lower = mesh.name.toLowerCase();
          const isLeft = lower.includes('.l') || lower.includes('left');
          radDir.set(isLeft ? 1 : -1, 0, 0.2);
        }
        return radDir.normalize();
      };

      const applyInitialExplode = (mesh: THREE.Mesh, layerId: AnatomicalLayerKey) => {
        const prog = explodedProgressRef.current;
        if (prog <= 0.001) return;
        const origPos = meshInitialPositionsRef.current.get(mesh);
        const radDir = meshWorldRadialDirRef.current.get(mesh);
        if (!origPos || !radDir) return;
        const layerMul = layerId === 'muscles' ? 1.5 : layerId === 'organs' ? 1.0 : 0.55;
        mesh.position.copy(origPos).addScaledVector(radDir, prog * 0.42 * layerMul);
      };

      // Load Male layers SEQUENTIALLY (one GLB at a time) so Draco decoding never freezes mobile phones
      let cancelled = false;
      const loadQueue = [...toLoad];
      const runNextInQueue = () => {
        if (cancelled || sessionId !== maleSessionIdRef.current || bodySexRef.current !== 'male') return;
        const nextConfig = loadQueue.shift();
        if (!nextConfig) return;
        // Skip if already loaded or currently loading from another render
        if (
          loadedMaleLayersRef.current.has(nextConfig.id) ||
          loadingMaleLayersRef.current.has(nextConfig.id) ||
          !activeLayersRef.current[nextConfig.id]
        ) {
          runNextInQueue();
          return;
        }
        loadLayerWithFallback(nextConfig, nextConfig.file, () => {
          // Yield to the browser between GLB decodes so touch & scroll stay silky smooth
          setTimeout(runNextInQueue, 40);
        });
      };

      const loadLayerWithFallback = (
        layerConfig: (typeof LAYER_CONFIGS)[0],
        targetUrl: string,
        onDone: () => void
      ) => {
        loadingMaleLayersRef.current.add(layerConfig.id);
        onStatusUpdate?.(`Loading ${layerConfig.name}...`);

        gltfLoader.load(
          targetUrl,
          (gltf) => {
            if (sessionId !== maleSessionIdRef.current || bodySexRef.current !== 'male') {
              loadingMaleLayersRef.current.delete(layerConfig.id);
              disposeObject3D(gltf.scene);
              onDone();
              return;
            }

            const layerGroup = gltf.scene;
            layerGroup.name = `layer_${layerConfig.id}`;
            layerGroup.userData = { layerId: layerConfig.id };

            const isInitiallyActive = activeLayersRef.current[layerConfig.id] ?? false;
            layerGroup.visible = isInitiallyActive;

            const parserAny = gltf.parser as {
              associations?: Map<unknown, { nodes?: number; meshes?: number }>;
              json?: { nodes?: { name?: string }[]; meshes?: { name?: string }[] };
            };
            const resolveOriginalNodeName = (obj: THREE.Object3D): string | undefined => {
              let curr: THREE.Object3D | null = obj;
              while (curr && curr !== layerGroup) {
                const assoc = parserAny?.associations?.get(curr);
                if (assoc && typeof assoc.nodes === 'number') {
                  const nName = parserAny.json?.nodes?.[assoc.nodes]?.name;
                  if (nName) return nName;
                }
                if (assoc && typeof assoc.meshes === 'number') {
                  const mName = parserAny.json?.meshes?.[assoc.meshes]?.name;
                  if (mName) return mName;
                }
                curr = curr.parent;
              }
              return undefined;
            };

            layerGroup.traverse((child) => {
              if ((child as THREE.Mesh).isMesh) {
                const mesh = child as THREE.Mesh;
                mesh.visible = isInitiallyActive;
                const originalName = resolveOriginalNodeName(mesh);
                mesh.userData = {
                  ...mesh.userData,
                  layer: layerConfig.id,
                  origPos: mesh.position.clone(),
                  ...(originalName ? { originalName } : {}),
                };
                meshesRef.current.push(mesh);
                meshInitialPositionsRef.current.set(mesh, mesh.position.clone());
                meshInitialMaterialsRef.current.set(mesh, mesh.material);
                meshWorldRadialDirRef.current.set(mesh, computeRadialDirection(mesh));
                applyInitialExplode(mesh, layerConfig.id);

                if (mesh.material) {
                  const setMatProps = (mat: THREE.Material) => {
                    if ((mat as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
                      const stdMat = mat as THREE.MeshStandardMaterial;
                      stdMat.side = THREE.DoubleSide;
                      if (layerConfig.id === 'skeleton') {
                        stdMat.color.setHex(0xe8ecef);
                        stdMat.roughness = 0.55;
                        stdMat.metalness = 0.06;
                        stdMat.depthWrite = true;
                        stdMat.depthTest = true;
                      }
                      meshInitialColorsRef.current.set(stdMat, stdMat.color.clone());
                      meshInitialEmissiveRef.current.set(stdMat, stdMat.emissive.clone());
                    }
                  };
                  if (Array.isArray(mesh.material)) {
                    mesh.material.forEach(setMatProps);
                  } else {
                    setMatProps(mesh.material);
                  }
                }
              }
            });

            layerGroupsRef.current.set(layerConfig.id, layerGroup);
            masterGroup.add(layerGroup);
            loadingMaleLayersRef.current.delete(layerConfig.id);
            loadedMaleLayersRef.current.add(layerConfig.id);

            const nowActiveTotal = LAYER_CONFIGS.filter((c) => activeLayersRef.current[c.id]).length;
            const nowLoadedActive = LAYER_CONFIGS.filter(
              (c) => activeLayersRef.current[c.id] && loadedMaleLayersRef.current.has(c.id)
            ).length;
            setTotalLayersCount(nowActiveTotal);
            setLoadedLayersCount(nowLoadedActive);
            requestFrames(10);

            onStatusUpdate?.(
              `Male Body: ${nowLoadedActive} of ${nowActiveTotal} selected systems loaded (${meshesRef.current.length} structures in memory).`
            );

            if (pendingFocusRef.current) {
              const pending = pendingFocusRef.current;
              const match = meshesRef.current.find(
                (m) => m.name === pending.id || m.userData.originalName === pending.id
              );
              if (match) {
                pendingFocusRef.current = null;
                match.visible = true;
                ensureHeavyDictionariesLoaded();
                const resolvedLayer = (match.userData.layer as AnatomicalLayerKey) || pending.layer || layerConfig.id;
                const dossierName = (match.userData.originalName as string) || match.name;
                onSelectPartRef.current(getPartDossierInfoRef.current(dossierName, resolvedLayer));
                animateCameraToMeshRef.current(match);
              }
            }
            onDone();
          },
          undefined,
          (err) => {
            if (layerConfig.id === 'skeleton' && targetUrl === '/models/skeletal.glb') {
              console.log('Falling back to /models/skeleton.glb');
              loadLayerWithFallback(layerConfig, '/models/skeleton.glb', onDone);
            } else {
              loadingMaleLayersRef.current.delete(layerConfig.id);
              console.warn(`Layer ${layerConfig.id} warning:`, err);
              onDone();
            }
          }
        );
      };

      runNextInQueue();
      return () => {
        cancelled = true;
      };
    }, [bodySex, activeLayers, onStatusUpdate, triggerRender, requestFrames, viewportNonce, ensureHeavyDictionariesLoaded]);

    // Handle Exploded View separation (batched smoothly via rAF)
    useEffect(() => {
      if (meshesRef.current.length === 0) return;
      const rafId = requestAnimationFrame(() => {
        meshesRef.current.forEach((mesh) => {
          const origPos = meshInitialPositionsRef.current.get(mesh);
          if (!origPos) return;

          if (explodedProgress <= 0.001) {
            mesh.position.copy(origPos);
          } else {
            const radDir = meshWorldRadialDirRef.current.get(mesh) || new THREE.Vector3(1, 0, 0);
            const layerId = (mesh.userData.layer as AnatomicalLayerKey) || 'skeleton';
            const layerMul = layerId === 'muscles' ? 1.5 : layerId === 'organs' ? 1.0 : 0.55;
            const separationDist = explodedProgress * 0.42 * layerMul;
            mesh.position.copy(origPos).addScaledVector(radDir, separationDist);
          }
        });
        requestFrames(3);
      });
      return () => cancelAnimationFrame(rafId);
    }, [explodedProgress, requestFrames]);

    // Handle System Selection Focus (e.g. skeletal system framing)
    useEffect(() => {
      if (!system) return;
      if (controlsRef.current && cameraRef.current) {
        if (system.id === 'skeletal') {
          // Perfectly frame full skeletal structure
          controlsRef.current.target.copy(BODY_CENTER);
          cameraRef.current.position.set(0, 0.95, DEFAULT_CAMERA_DIST);
          controlsRef.current.update();
        } else if (system.id === 'cardiovascular') {
          controlsRef.current.target.set(0, 1.15, 0); // Thorax / Heart
          cameraRef.current.position.set(0, 1.15, 1.6);
          controlsRef.current.update();
        } else if (system.id === 'nervous') {
          controlsRef.current.target.set(0, 1.45, 0); // Cranium / Brainstem
          cameraRef.current.position.set(0, 1.45, 1.5);
          controlsRef.current.update();
        } else if (system.id === 'female_reproductive') {
          controlsRef.current.target.set(0, 0.88, 0); // Female Pelvis & Reproductive Tract
          cameraRef.current.position.set(0, 0.94, 1.05);
          controlsRef.current.update();
        }
      }
      triggerRender();
    }, [system, loadedLayersCount, triggerRender]);

    // Handle Layer Visibility, Isolation Mode, and Render Modes
    useEffect(() => {
      // 1. If an isolation part is selected, determine the matching mesh
      let targetIsolatedMesh: THREE.Mesh | null = null;
      if (isolatedPartId) {
        const cleanId = cleanMeshName(isolatedPartId).toLowerCase();
        targetIsolatedMesh =
          meshesRef.current.find((m) => {
            if (!m.name) return false;
            const origName = (m.userData.originalName as string) || '';
            if (m.name === isolatedPartId || (origName && origName === isolatedPartId)) return true;
            const cName = cleanMeshName(origName || m.name).toLowerCase();
            return cName === cleanId || cName.includes(cleanId) || cleanId.includes(cName);
          }) || null;
      }
      isolatedMeshRef.current = targetIsolatedMesh;

      // 2. Set visibility on layer groups
      layerGroupsRef.current.forEach((group, layerId) => {
        if (isolatedPartId && targetIsolatedMesh) {
          // Keep all groups visible during isolation so isolated child is never hidden by parent
          group.visible = true;
        } else {
          group.visible = activeLayers[layerId] ?? true;
        }
      });

      // 3. Optimize WebGLRenderer sortObjects:
      // Disable CPU depth sorting in X-Ray or surround-dimming focus mode to maintain 60 FPS on mobile
      const hasFocusedSelection = Boolean(selectedPart && !isolatedPartId && renderMode === 'realistic');
      if (rendererRef.current) {
        rendererRef.current.sortObjects = renderMode !== 'xray' && !hasFocusedSelection;
      }

      // 4. Set visibility & materials on each individual mesh
      const hasActiveRegionFilter = regionFilter !== 'all';
      meshesRef.current.forEach((mesh) => {
        const layerId = (mesh.userData.layer as AnatomicalLayerKey) || 'muscles';
        const layerActive = activeLayers[layerId] ?? true;
        const origName = (mesh.userData.originalName as string) || mesh.name;
        const isManuallyHidden =
          hiddenMeshIdsRef.current.has(mesh.name) ||
          hiddenMeshIdsRef.current.has(origName);
        const isPeeled = peelSuperficial && layerId === 'muscles';

        if (isolatedPartId && targetIsolatedMesh) {
          mesh.visible = mesh === targetIsolatedMesh;
        } else {
          mesh.visible = layerActive && !isManuallyHidden && !isPeeled;
        }

        const isSelected = Boolean(
          selectedPart &&
            (mesh.name === selectedPart.id ||
              mesh.userData.originalName === selectedPart.id ||
              cleanMeshName(origName) === selectedPart.name)
        );

        const matchesRegion =
          !hasActiveRegionFilter ||
          doesMeshMatchPhysioRegion(
            origName,
            cleanMeshName(origName),
            regionFilter,
            mesh.userData.bboxCenterY as number | undefined,
            mesh.userData.bboxCenterAbsX as number | undefined
          );

        const isSkinMesh = Boolean(mesh.userData.isSkinMesh);
        const isFadedSuperficial =
          layerId === 'muscles' && superficialOpacity < 0.99 && !isSelected;
        const isRegionDimmed = hasActiveRegionFilter && !matchesRegion && !isSelected;

        // Configure deterministic renderOrder for crisp layering in X-Ray, focus-dim, & translucent skin
        if (renderMode === 'xray') {
          if (isSelected) {
            mesh.renderOrder = 10;
          } else if (isSkinMesh) {
            mesh.renderOrder = 4;
          } else if (layerId === 'skeleton' || layerId === 'joints') {
            mesh.renderOrder = 3;
          } else if (layerId === 'organs' || layerId === 'lymphatic' || layerId === 'circulatory' || layerId === 'nervous') {
            mesh.renderOrder = 2;
          } else {
            mesh.renderOrder = 1; // Muscular soft tissue envelope
          }
        } else {
          mesh.renderOrder = isSelected ? 10 : isSkinMesh ? 5 : isRegionDimmed ? 0 : hasFocusedSelection || isFadedSuperficial ? 1 : 0;
        }

        const origMat = meshInitialMaterialsRef.current.get(mesh);
        if (!origMat) return;

        const applyStyles = (mat: THREE.Material) => {
          const stdMat = mat as THREE.MeshStandardMaterial;
          if (!stdMat.isMeshStandardMaterial) return;

          const origColor = meshInitialColorsRef.current.get(stdMat);
          const origEmissive = meshInitialEmissiveRef.current.get(stdMat);

          if (renderMode === 'xray') {
            // High-performance fluoroscopy X-Ray mode
            // FrontSide eliminates 50% rasterization overhead & removes backface z-fighting
            stdMat.side = THREE.FrontSide;
            stdMat.transparent = true;
            stdMat.wireframe = false;

            if (isSelected) {
              stdMat.opacity = 1.0;
              stdMat.depthWrite = true;
              stdMat.color.setHex(0x38bdf8);
              stdMat.emissive.setHex(0x38bdf8);
              stdMat.emissiveIntensity = 1.0;
            } else if (isRegionDimmed) {
              stdMat.opacity = 0.05;
              stdMat.depthWrite = false;
              stdMat.color.setHex(0x334155);
              stdMat.emissive.setHex(0x000000);
              stdMat.emissiveIntensity = 0;
            } else if (isSkinMesh) {
              stdMat.opacity = 0.10;
              stdMat.depthWrite = false;
              stdMat.color.setHex(0x38bdf8);
              stdMat.emissive.setHex(0x021729);
              stdMat.emissiveIntensity = 0.12;
            } else if (layerId === 'skeleton' || layerId === 'joints') {
              // Radiopaque dense bone tissue: high density, crisp fluoroscopy cyan-white
              stdMat.opacity = 0.90;
              stdMat.depthWrite = false;
              stdMat.color.setHex(0xebf8ff);
              stdMat.emissive.setHex(0x1e3a8a);
              stdMat.emissiveIntensity = 0.30;
              stdMat.roughness = 0.35;
            } else if (layerId === 'organs' || layerId === 'lymphatic' || layerId === 'circulatory' || layerId === 'nervous') {
              // Visceral organs: moderate radiodensity
              stdMat.opacity = 0.28;
              stdMat.depthWrite = false;
              stdMat.color.setHex(0x60a5fa);
              stdMat.emissive.setHex(0x0c4a6e);
              stdMat.emissiveIntensity = 0.18;
            } else {
              // Muscular soft tissue: subtle translucent silhouette modulated by depth slider
              stdMat.opacity = Math.min(0.14, 0.14 * superficialOpacity);
              stdMat.depthWrite = false;
              stdMat.color.setHex(0x38bdf8);
              stdMat.emissive.setHex(0x021729);
              stdMat.emissiveIntensity = 0.08;
            }
          } else if (renderMode === 'wireframe') {
            stdMat.side = THREE.DoubleSide;
            stdMat.transparent = isSkinMesh || isFadedSuperficial || isRegionDimmed;
            stdMat.opacity = isRegionDimmed ? 0.08 : isSkinMesh ? 0.25 : isFadedSuperficial ? superficialOpacity : 1.0;
            stdMat.depthWrite = !isSkinMesh && !isFadedSuperficial && !isRegionDimmed;
            stdMat.wireframe = true;

            if (isSelected) {
              stdMat.color.setHex(0x38bdf8);
              stdMat.emissive.setHex(0x38bdf8);
              stdMat.emissiveIntensity = 0.95;
            } else {
              if (origColor) stdMat.color.copy(origColor);
              stdMat.emissive.setHex(0x000000);
              stdMat.emissiveIntensity = 0;
            }
          } else {
            // Realistic PBR mode with surround-dimming focus, region filter & layer-peel opacity
            if (origColor) stdMat.color.copy(origColor);
            stdMat.wireframe = false;

            if (isSelected) {
              stdMat.side = THREE.DoubleSide;
              stdMat.transparent = false;
              stdMat.opacity = 1.0;
              stdMat.depthWrite = true;
              stdMat.emissive.setHex(0x38bdf8);
              stdMat.emissiveIntensity = 0.95;
            } else if (isRegionDimmed) {
              stdMat.side = THREE.FrontSide;
              stdMat.transparent = true;
              stdMat.opacity = 0.09;
              stdMat.depthWrite = false;
              stdMat.emissive.setHex(0x000000);
              stdMat.emissiveIntensity = 0;
            } else if (hasFocusedSelection) {
              const baseOp = isSkinMesh ? 0.12 : 0.22;
              stdMat.side = isSkinMesh ? THREE.FrontSide : THREE.DoubleSide;
              stdMat.transparent = true;
              stdMat.opacity = isFadedSuperficial ? Math.min(baseOp, superficialOpacity) : baseOp;
              stdMat.depthWrite = false;
              if (origEmissive) stdMat.emissive.copy(origEmissive);
              else stdMat.emissive.setHex(0x000000);
              stdMat.emissiveIntensity = 0;
            } else if (isFadedSuperficial) {
              stdMat.side = THREE.FrontSide;
              stdMat.transparent = true;
              stdMat.opacity = superficialOpacity;
              stdMat.depthWrite = superficialOpacity >= 0.92;
              if (origEmissive) stdMat.emissive.copy(origEmissive);
              else stdMat.emissive.setHex(0x000000);
              stdMat.emissiveIntensity = 0;
            } else {
              stdMat.side = isSkinMesh ? THREE.FrontSide : THREE.DoubleSide;
              stdMat.transparent = isSkinMesh;
              stdMat.opacity = isSkinMesh ? 0.24 : 1.0;
              stdMat.depthWrite = !isSkinMesh;
              if (origEmissive) stdMat.emissive.copy(origEmissive);
              else stdMat.emissive.setHex(0x000000);
              stdMat.emissiveIntensity = hasActiveRegionFilter && matchesRegion ? 0.18 : isSkinMesh ? 0.14 : 0;
            }
          }
        };

        if (Array.isArray(origMat)) {
          origMat.forEach(applyStyles);
        } else {
          applyStyles(origMat);
        }
      });

      // 5. If an isolated structure is active, center and frame camera directly onto it
      if (targetIsolatedMesh && targetIsolatedMesh.visible) {
        const box = new THREE.Box3().setFromObject(targetIsolatedMesh);
        if (!box.isEmpty() && controlsRef.current && cameraRef.current) {
          const center = box.getCenter(new THREE.Vector3());
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z);
          const dist = Math.max(0.4, maxDim * 2.2);

          controlsRef.current.target.copy(center);
          cameraRef.current.position.set(center.x, center.y, center.z + dist);
          controlsRef.current.update();
        }
      }

      requestFrames(60);
      triggerRender();
      scheduleUpdateLabels();
    }, [activeLayers, selectedPart, isolatedPartId, renderMode, loadedLayersCount, cleanMeshName, triggerRender, requestFrames, scheduleUpdateLabels, superficialOpacity, peelSuperficial, regionFilter]);

    // Re-project labels when visibility, layers, or progress changes
    useEffect(() => {
      scheduleUpdateLabels();
    }, [showPartLabels, activeLayers, loadedLayersCount, explodedProgress, selectedPart, scheduleUpdateLabels]);

    return (
      <div
        ref={containerRef}
        id="viewer"
        className="relative w-full h-[340px] sm:h-[480px] md:h-[600px] rounded-xl overflow-hidden bg-[#080d16] border border-zinc-300 shadow-md select-none touch-pan-y"
      >
        {/* Top Bar: Stacked on narrow phones so toolbar & status pill NEVER collide */}
        <div className="absolute top-2 left-2 right-2 sm:top-2.5 sm:left-2.5 sm:right-2.5 z-30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 sm:gap-2 pointer-events-none">
          <div
            id="toolbar"
            className="flex items-center gap-1 bg-[#111a28]/95 px-1.5 py-1 rounded-lg border border-[#29374a] shadow-lg pointer-events-auto max-w-full min-w-0 overflow-x-auto no-scrollbar"
          >
          <button
            id="zoomIn"
            onClick={zoomIn}
            className="px-2 py-1.5 min-h-[34px] min-w-[34px] xl:px-2 bg-[#1c2b40] hover:bg-[#0879bd] text-white rounded text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors shrink-0 whitespace-nowrap"
            title="Zoom In"
            aria-label="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Zoom</span>
          </button>

          <button
            id="zoomOut"
            onClick={zoomOut}
            className="px-2 py-1.5 min-h-[34px] min-w-[34px] xl:px-2 bg-[#1c2b40] hover:bg-[#0879bd] text-white rounded text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors shrink-0 whitespace-nowrap"
            title="Zoom Out"
            aria-label="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Out</span>
          </button>

          <button
            id="rotate"
            onClick={toggleRotate}
            className={`px-2 py-1.5 min-h-[34px] min-w-[34px] rounded text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors shrink-0 whitespace-nowrap ${
              isRotating ? 'bg-[#0879bd] text-white ring-1 ring-sky-400' : 'bg-[#1c2b40] hover:bg-[#285078] text-white'
            }`}
            title="Toggle 360 Turntable Orbit"
            aria-label="Toggle Rotate"
          >
            <RotateCw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Rotate</span>
          </button>

          <button
            id="reset"
            onClick={resetCameraView}
            className="px-2 py-1.5 min-h-[34px] min-w-[34px] bg-[#1c2b40] hover:bg-[#285078] text-white rounded text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors shrink-0 whitespace-nowrap"
            title="Reset Camera Center"
            aria-label="Reset View"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Reset</span>
          </button>

          <div className="h-4 w-px bg-[#29374a] mx-0.5 shrink-0" />

          {/* Camera View Angle Presets */}
          <button
            onClick={() => setCameraView('front')}
            className="px-2 py-1.5 min-h-[34px] bg-[#1c2b40] hover:bg-[#0879bd] text-white rounded text-[11px] font-semibold transition-colors shrink-0 whitespace-nowrap"
            title="Coronal Anterior View [1]"
          >
            Front
          </button>
          <button
            onClick={() => setCameraView('side')}
            className="px-2 py-1.5 min-h-[34px] bg-[#1c2b40] hover:bg-[#0879bd] text-white rounded text-[11px] font-semibold transition-colors shrink-0 whitespace-nowrap"
            title="Sagittal Lateral View [3]"
          >
            Side
          </button>
          <button
            onClick={() => setCameraView('top')}
            className="hidden sm:inline-flex items-center px-2 py-1.5 min-h-[34px] bg-[#1c2b40] hover:bg-[#0879bd] text-white rounded text-[11px] font-semibold transition-colors shrink-0 whitespace-nowrap"
            title="Axial Superior View [7]"
          >
            Top
          </button>
          <button
            onClick={() => setCameraView('back')}
            className="px-2 py-1.5 min-h-[34px] bg-[#1c2b40] hover:bg-[#0879bd] text-white rounded text-[11px] font-semibold transition-colors shrink-0 whitespace-nowrap"
            title="Posterior View [9]"
          >
            Back
          </button>
          <button
            onClick={() => setCameraView('perspective')}
            className="hidden sm:inline-flex items-center px-2 py-1.5 min-h-[34px] bg-[#1c2b40] hover:bg-[#0879bd] text-white rounded text-[11px] font-semibold transition-colors shrink-0 whitespace-nowrap"
            title="3/4 Perspective Isometric View"
          >
            3D
          </button>

          <div className="hidden sm:block h-4 w-px bg-[#29374a] mx-0.5 shrink-0" />

          {/* Keyboard Hotkeys Cheat Sheet (desktop/tablet only) */}
          <button
            onClick={() => setShowShortcutsModal(true)}
            className="hidden sm:flex px-2 py-1.5 min-h-[34px] bg-[#1c2b40] hover:bg-[#0879bd] text-amber-300 hover:text-white rounded text-[11px] font-semibold items-center gap-1 transition-colors shrink-0 whitespace-nowrap"
            title="3D Navigation & Keyboard Shortcuts"
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Keys</span>
          </button>

          <div className="hidden sm:block h-4 w-px bg-[#29374a] mx-0.5 shrink-0" />

          {/* Toggle Anatomical Part Names / Labels */}
          <button
            onClick={togglePartLabels}
            className={`px-2 py-1.5 min-h-[34px] min-w-[34px] rounded text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors shrink-0 whitespace-nowrap ${
              showPartLabels
                ? 'bg-sky-600 hover:bg-sky-500 text-white shadow-xs'
                : 'bg-[#1c2b40] hover:bg-[#253954] text-zinc-300 hover:text-white'
            }`}
            title="Toggle Anatomical Part Names & Labels [L]"
            aria-label="Toggle Part Labels"
          >
            <Tag className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Labels: {showPartLabels ? 'ON' : 'OFF'}</span>
          </button>
          </div>

          {/* System Status Pill */}
          <div className="shrink-0 pointer-events-none self-start sm:self-auto">
            <div className="bg-[#111a28]/95 px-2.5 py-1 rounded-lg border border-[#29374a] shadow-sm flex items-center gap-1.5 sm:gap-2 text-xs text-white whitespace-nowrap">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  bodySex === 'female' ? 'bg-rose-400' : 'bg-emerald-400'
                }`}
              />
              <span className="font-mono text-[10px] sm:text-[11px]">
                {loadedLayersCount < totalLayersCount
                  ? `Loading (${loadedLayersCount}/${totalLayersCount})`
                  : `${bodySex === 'female' ? 'Female' : 'Male'} · ${loadedLayersCount} Systems`}
              </span>
            </div>
          </div>
        </div>

        {/* Unhide All Pill (shown whenever >= 1 structure is hidden/peeled) */}
        {hiddenCount > 0 && (
          <div className="absolute top-20 sm:top-14 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
            <button
              type="button"
              onClick={unhideAll}
              className="px-3 py-1 rounded-full bg-amber-400 hover:bg-amber-300 text-zinc-950 text-[11px] font-bold shadow-lg flex items-center gap-1.5 border border-amber-500/40 transition-colors cursor-pointer"
              title="Restore all hidden/peeled structures [Alt+H]"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Unhide All ({hiddenCount})</span>
            </button>
          </div>
        )}

        {/* Floating Focus Action Bar (compact Studley/FreeNotes style on mesh selection) */}
        {selectedPart && (
          <div
            role="toolbar"
            aria-label="Selected structure actions"
            className="absolute bottom-11 left-1/2 -translate-x-1/2 z-30 pointer-events-auto max-w-[94%]"
          >
            <div className="flex items-center gap-1 bg-[#0f172a]/95 px-2 py-1.5 rounded-full border border-sky-400/40 shadow-xl text-white">
              <span className="hidden sm:inline text-[11px] font-bold text-sky-300 max-w-[130px] truncate pl-1.5 pr-1 border-r border-slate-700">
                {selectedPart.name}
              </span>
              <button
                type="button"
                onClick={zoomToSelectedPart}
                className="px-2.5 py-1 rounded-full hover:bg-sky-600/90 text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                title="Smoothly zoom camera onto selected structure"
              >
                <Focus className="w-3.5 h-3.5" />
                <span>Zoom</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isolatedPartId) {
                    showAllStructures();
                  } else {
                    isolateCurrentPart();
                  }
                }}
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
                  isolatedPartId
                    ? 'bg-sky-500 text-white hover:bg-sky-400'
                    : 'hover:bg-slate-700'
                }`}
                title="Isolate selected structure [Shift+H]"
              >
                <Layers2 className="w-3.5 h-3.5" />
                <span>{isolatedPartId ? 'Show All' : 'Isolate'}</span>
              </button>
              <button
                type="button"
                onClick={hideSelectedPart}
                className="px-2.5 py-1 rounded-full hover:bg-amber-500/80 text-[11px] font-semibold flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                title="Temporarily hide / peel selected structure [H]"
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>Hide</span>
              </button>
              {onOpenDetails && (
                <button
                  type="button"
                  onClick={onOpenDetails}
                  className="px-2.5 py-1 rounded-full bg-white text-zinc-950 hover:bg-sky-100 text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
                  title="Open Structured Physiotherapy Details Panel"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>Details</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Bottom Bar: Flex layout prevents hint text and percentage from ever overlapping */}
        <div className="absolute bottom-2.5 left-2.5 right-2.5 z-20 flex items-end justify-between gap-2 pointer-events-none">
          <div
            id="instructions"
            className="text-[#b6c5d7] text-[10px] sm:text-[11px] bg-[#0a111c]/90 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg border border-[#29374a] min-w-0 truncate"
          >
            <span className="hidden sm:inline">Drag: Rotate | Scroll: Zoom | H: Hide | Shift+H: Isolate | Alt+H: Unhide | Click: Select</span>
            <span className="sm:hidden">Drag · Pinch · Tap part</span>
          </div>

          <div className="shrink-0 bg-[#111a28]/95 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-lg border border-[#29374a] text-[10px] sm:text-[11px] font-mono text-zinc-300 whitespace-nowrap">
            <span className="hidden sm:inline">
              {explodedProgress > 0.05
                ? `Exploded: ${Math.round(explodedProgress * 100)}%`
                : 'Assembled Body (0%)'}
            </span>
            <span className="sm:hidden">
              {explodedProgress > 0.05
                ? `Exploded ${Math.round(explodedProgress * 100)}%`
                : 'Assembled 0%'}
            </span>
          </div>
        </div>

        {/* 3D Spatial Keyboard Shortcuts & Cheat Sheet Modal */}
        {showShortcutsModal && (
          <div className="absolute inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-5">
            <div className="bg-[#0f172a] border border-zinc-700 rounded-xl p-4 sm:p-5 max-w-lg w-full max-h-[92vh] overflow-y-auto text-white shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
                <div className="flex items-center gap-2">
                  <Keyboard className="w-5 h-5 text-sky-400" />
                  <h3 className="font-bold text-sm sm:text-base text-zinc-100">
                    3D Spatial Navigation &amp; Hotkeys
                  </h3>
                </div>
                <button
                  onClick={() => setShowShortcutsModal(false)}
                  className="text-zinc-400 hover:text-white p-1 rounded hover:bg-zinc-800 transition-colors"
                  aria-label="Close shortcuts modal"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="rounded-lg overflow-hidden border border-zinc-700 bg-black/60 flex items-center justify-center">
                <img
                  src="/images/z_anatomy_cheatsheet.png"
                  alt="Anatomical Shortcuts Cheat Sheet"
                  className="w-full h-auto object-contain max-h-56"
                />
              </div>

              <div className="space-y-2 text-xs">
                <h4 className="font-semibold text-zinc-300 uppercase tracking-wider text-[11px]">
                  Anatomical Navigation Shortcuts
                </h4>
                <div className="grid grid-cols-2 gap-2 font-mono text-[11px]">
                  <div className="bg-zinc-900/80 p-2 rounded border border-zinc-800 flex justify-between items-center">
                    <span className="text-amber-400 font-bold">H</span>
                    <span className="text-zinc-300">Hide Selected</span>
                  </div>
                  <div className="bg-zinc-900/80 p-2 rounded border border-zinc-800 flex justify-between items-center">
                    <span className="text-amber-400 font-bold">Shift + H</span>
                    <span className="text-zinc-300">Isolate Selected</span>
                  </div>
                  <div className="bg-zinc-900/80 p-2 rounded border border-zinc-800 flex justify-between items-center">
                    <span className="text-amber-400 font-bold">Alt + H</span>
                    <span className="text-zinc-300">Unhide All</span>
                  </div>
                  <div className="bg-zinc-900/80 p-2 rounded border border-zinc-800 flex justify-between items-center">
                    <span className="text-amber-400 font-bold">. (Period)</span>
                    <span className="text-zinc-300">Center View</span>
                  </div>
                  <div className="bg-zinc-900/80 p-2 rounded border border-zinc-800 flex justify-between items-center">
                    <span className="text-amber-400 font-bold">1 / 3 / 7 / 9</span>
                    <span className="text-zinc-300">Front/Side/Top/Back</span>
                  </div>
                  <div className="bg-zinc-900/80 p-2 rounded border border-zinc-800 flex justify-between items-center">
                    <span className="text-amber-400 font-bold">R</span>
                    <span className="text-zinc-300">Toggle 360° Orbit</span>
                  </div>
                  <div className="bg-zinc-900/80 p-2 rounded border border-zinc-800 flex justify-between items-center">
                    <span className="text-amber-400 font-bold">+ / -</span>
                    <span className="text-zinc-300">Zoom In / Out</span>
                  </div>
                  <div className="bg-zinc-900/80 p-2 rounded border border-zinc-800 flex justify-between items-center">
                    <span className="text-amber-400 font-bold">L</span>
                    <span className="text-zinc-300">Toggle Part Names</span>
                  </div>
                  <div className="bg-zinc-900/80 p-2 rounded border border-zinc-800 flex justify-between items-center">
                    <span className="text-amber-400 font-bold">Click</span>
                    <span className="text-zinc-300">Select Structure</span>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-zinc-800 text-[10px] text-zinc-400 flex items-center justify-between">
                <span>Terminologia Anatomica 2 (TA2)</span>
                <span>Open Spatial Standard (CC-BY-SA 4.0)</span>
              </div>
            </div>
          </div>
        )}

        {/* Dynamic 3D Anatomical Part Labels (Adaptive Zoom Density) */}
        {showPartLabels && partLabels.length > 0 && (
          <div className="absolute inset-0 pointer-events-none z-10 overflow-hidden">
            {partLabels.map((lbl, idx) => (
              <div
                key={`${lbl.id}-${lbl.layer}-${idx}`}
                style={{
                  position: 'absolute',
                  left: `${lbl.x}px`,
                  top: `${lbl.y}px`,
                  transform: 'translate(-50%, -100%) translateY(-6px)',
                }}
                className="pointer-events-auto"
              >
                <button
                  onClick={() => {
                    ensureHeavyDictionariesLoaded();
                    const dossier = getPartDossierInfo(lbl.id, lbl.layer);
                    onSelectPartRef.current(dossier);
                    const match = meshesRef.current.find(
                      (m) => m.name === lbl.id || m.userData.originalName === lbl.id
                    );
                    if (match) {
                      animateCameraToMeshRef.current(match);
                    }
                    requestFrames(60);
                  }}
                  className={`group flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-sans font-medium shadow-md border transition-colors cursor-pointer ${
                    lbl.isSelected
                      ? 'bg-amber-400 text-black border-amber-300 font-bold scale-105 ring-2 ring-amber-400/50'
                      : 'bg-[#0f172a]/95 text-zinc-200 border-zinc-700/80 hover:border-sky-400 hover:text-white hover:bg-[#1e293b]'
                  }`}
                  title={`Inspect ${lbl.name} (${lbl.layer})`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: lbl.color }}
                  />
                  <span className="truncate max-w-[96px] sm:max-w-[160px]">{lbl.name}</span>
                </button>
                {/* Pointer pin anchor */}
                <div
                  className="w-1 h-1 rounded-full mx-auto mt-0.5"
                  style={{ backgroundColor: lbl.color }}
                />
              </div>
            ))}
          </div>
        )}

        {/* WebGL Context Lost / Error Recovery Overlay */}
        {(contextLost || webglError) && (
          <div
            role="alert"
            className="absolute inset-0 z-40 bg-[#080d16]/95 flex items-center justify-center p-4"
          >
            <div className="max-w-md w-full rounded-2xl border border-slate-700 bg-slate-900 p-6 text-white shadow-2xl space-y-4 text-center">
              <div className="w-11 h-11 mx-auto rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-amber-400" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-white">
                  {webglError ? '3D Viewport Unavailable' : '3D WebGL Context Paused'}
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {webglError ||
                    'Your browser paused the 3D WebGL context due to GPU memory pressure. Your selected study system and progress are safe.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewportNonce((n) => n + 1)}
                className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Restore 3D Viewport</span>
              </button>
            </div>
          </div>
        )}

        {/* Three.js Canvas Element */}
        <canvas ref={canvasRef} className="w-full h-full block cursor-grab active:cursor-grabbing" />
      </div>
    );
  }
);
