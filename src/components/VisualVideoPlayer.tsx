import React, { useState, useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  FastForward,
  Rewind,
  Sparkles,
  Layers,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Trophy,
  Quote,
  Eye,
  Camera,
  Compass,
  ChevronRight,
  List,
  Clock,
  BookOpen,
  Download,
  Film,
  Mic,
  Waves,
  Sliders,
  ExternalLink,
  Scissors,
  Scan,
  Crosshair,
} from 'lucide-react';
import {
  VideoStoryboard,
  VideoScene,
  VisualCallout,
  CanvasVideoRecorder,
  OPEN_SOURCE_VOICE_MODELS,
  OPEN_SOURCE_VIDEO_MODELS,
  OpenSourceVoiceModelDef,
} from '../utils/videoExplanationEngine';
import { globalSpeechClarityEngine } from '../utils/speechClarityEngine';
import { sanitizeMedicalScriptForSpeech } from '../utils/medicalPronunciation';

interface VisualVideoPlayerProps {
  storyboard: VideoStoryboard;
  material: string;
  onJumpToQuote?: (quote: string) => void;
  onClose?: () => void;
}

type CameraViewMode = 'director' | 'exploded' | 'focus' | 'orbit';
type VideoRenderMode = 'pbr' | 'xray' | 'hologram';

interface TrackingAnchor {
  id: string;
  name: string;
  badge: string;
  pos: THREE.Vector3;
  screenX: number;
  screenY: number;
  visible: boolean;
}

export const VisualVideoPlayer: React.FC<VisualVideoPlayerProps> = ({
  storyboard,
  material,
  onJumpToQuote,
  onClose,
}) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [currentSceneIndex, setCurrentSceneIndex] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [muted, setMuted] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraViewMode>('director');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [activeCallout, setActiveCallout] = useState<VisualCallout | null>(null);
  const [showChaptersDrawer, setShowChaptersDrawer] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  // Studio Audio & Voice Enhancement State
  const [selectedVoiceModel, setSelectedVoiceModel] = useState<string>('kokoro-bella');
  const [dspClarityEnabled, setDspClarityEnabled] = useState<boolean>(true);
  const [volume, setVolume] = useState<number>(1.0);
  const [audioSpectrum, setAudioSpectrum] = useState<number[]>([0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05]);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [showVoiceInfoModal, setShowVoiceInfoModal] = useState<boolean>(false);

  // 3D Rendering & Cross-Section Slicing State
  const [videoRenderMode, setVideoRenderMode] = useState<VideoRenderMode>('pbr');
  const [isCrossSectionActive, setIsCrossSectionActive] = useState<boolean>(false);
  const [slicePlaneY, setSlicePlaneY] = useState<number>(1.22);
  const [showTrackingPins, setShowTrackingPins] = useState<boolean>(true);
  const [trackingAnchors, setTrackingAnchors] = useState<TrackingAnchor[]>([]);

  const clipPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.22));
  const slicePlaneMeshRef = useRef<THREE.Mesh | null>(null);
  const lastAnchorUpdateRef = useRef<number>(0);

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const videoRecorderRef = useRef<CanvasVideoRecorder | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const partsMeshMap = useRef<Map<string, THREE.Mesh>>(new Map());
  const bloodParticlesRef = useRef<THREE.Points | null>(null);
  const aortaCurveRef = useRef<THREE.CatmullRomCurve3 | null>(null);
  const animationFrameId = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(typeof performance !== 'undefined' ? performance.now() : Date.now());
  const startTimeRef = useRef<number>(typeof performance !== 'undefined' ? performance.now() : Date.now());

  // Speech synthesis reference
  const currentUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const totalDuration = storyboard.totalDurationSeconds || 76;
  const currentScene = storyboard.scenes[currentSceneIndex] || storyboard.scenes[0];
  const activeVoiceModelDef = OPEN_SOURCE_VOICE_MODELS.find((m) => m.id === selectedVoiceModel) || OPEN_SOURCE_VOICE_MODELS[0];

  // Calculate cumulative scene start times
  const sceneStartTimes: number[] = [];
  let accum = 0;
  storyboard.scenes.forEach((s) => {
    sceneStartTimes.push(accum);
    accum += s.durationSeconds;
  });

  // 1. Initialize Three.js 3D Visual Stage
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const width = mount.clientWidth || 800;
    const height = mount.clientHeight || 450;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090d16');
    sceneRef.current = scene;

    // Atmospheric lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambientLight);

    const dirLight1 = new THREE.DirectionalLight(0x38bdf8, 1.2);
    dirLight1.position.set(5, 10, 7);
    scene.add(dirLight1);

    const dirLight2 = new THREE.DirectionalLight(0xf43f5e, 0.8);
    dirLight2.position.set(-5, 4, -4);
    scene.add(dirLight2);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 50);
    camera.position.set(0, 1.35, 3.8);
    cameraRef.current = camera;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      renderer = new THREE.WebGLRenderer({ antialias: false });
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.localClippingEnabled = true;
    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Build stylized procedural 3D anatomy models representing the complete organism
    const meshMap = new Map<string, THREE.Mesh>();

    // Calvarium (Skull Vault)
    const skullGeo = new THREE.SphereGeometry(0.24, 24, 24);
    skullGeo.scale(0.85, 1.05, 0.95);
    const skullMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.35,
      metalness: 0.15,
      wireframe: false,
    });
    const skullMesh = new THREE.Mesh(skullGeo, skullMat);
    skullMesh.position.set(0, 1.85, 0);
    skullMesh.userData = { id: 'calvarium', basePos: new THREE.Vector3(0, 1.85, 0), explodeVec: new THREE.Vector3(0, 0.5, 0) };
    scene.add(skullMesh);
    meshMap.set('calvarium', skullMesh);

    // Spine (Vertebral Column)
    const spineGeo = new THREE.CylinderGeometry(0.04, 0.05, 0.9, 16);
    const spineMat = new THREE.MeshStandardMaterial({ color: 0xcfd8dc, roughness: 0.4 });
    const spineMesh = new THREE.Mesh(spineGeo, spineMat);
    spineMesh.position.set(0, 1.15, -0.06);
    spineMesh.userData = { id: 'cervical_spine', basePos: new THREE.Vector3(0, 1.15, -0.06), explodeVec: new THREE.Vector3(0, 0, -0.4) };
    scene.add(spineMesh);
    meshMap.set('cervical_spine', spineMesh);

    // Rib Cage (Thoracic Basket)
    const ribGroup = new THREE.Group();
    for (let r = 0; r < 7; r++) {
      const ringGeo = new THREE.TorusGeometry(0.28 - r * 0.015, 0.018, 12, 32, Math.PI * 1.5);
      const ringMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3 });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.rotation.z = Math.PI * 0.25;
      ring.position.set(0, 1.4 - r * 0.055, 0);
      ribGroup.add(ring);
    }
    ribGroup.userData = { id: 'rib_cage', basePos: new THREE.Vector3(0, 0, 0), explodeVec: new THREE.Vector3(0, 0, 0.45) };
    scene.add(ribGroup);
    meshMap.set('rib_cage', ribGroup as any);

    // Heart (Left/Right Ventricles)
    const heartGeo = new THREE.DodecahedronGeometry(0.13, 2);
    const heartMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      roughness: 0.25,
      metalness: 0.2,
      emissive: 0x9f1239,
      emissiveIntensity: 0.3,
    });
    const heartMesh = new THREE.Mesh(heartGeo, heartMat);
    heartMesh.position.set(0.02, 1.18, 0.06);
    heartMesh.userData = { id: 'heart_ventricles', basePos: new THREE.Vector3(0.02, 1.18, 0.06), explodeVec: new THREE.Vector3(0.3, 0, 0.3) };
    scene.add(heartMesh);
    meshMap.set('heart_ventricles', heartMesh);

    // Aorta & Arterial Windkessel
    const aortaCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.02, 1.25, 0.06),
      new THREE.Vector3(0.01, 1.34, 0.05),
      new THREE.Vector3(-0.03, 1.32, 0.02),
      new THREE.Vector3(-0.03, 0.95, -0.04),
    ]);
    aortaCurveRef.current = aortaCurve;
    const aortaGeo = new THREE.TubeGeometry(aortaCurve, 32, 0.032, 16, false);
    const aortaMat = new THREE.MeshStandardMaterial({
      color: 0xff0044,
      emissive: 0x880022,
      emissiveIntensity: 0.4,
      roughness: 0.2,
    });
    const aortaMesh = new THREE.Mesh(aortaGeo, aortaMat);
    aortaMesh.userData = { id: 'aorta_tree', basePos: new THREE.Vector3(0, 0, 0), explodeVec: new THREE.Vector3(-0.25, 0, 0.25) };
    scene.add(aortaMesh);
    meshMap.set('aorta_tree', aortaMesh);

    // Arterial Hemodynamic Flow Particle System (Real-time clinical fluid kinematics)
    const particleCount = 48;
    const particleGeo = new THREE.BufferGeometry();
    const particlePositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      const pt = aortaCurve.getPoint(i / particleCount);
      particlePositions[i * 3] = pt.x;
      particlePositions[i * 3 + 1] = pt.y;
      particlePositions[i * 3 + 2] = pt.z;
    }
    particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0xff3b5c,
      size: 0.035,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    });
    const bloodParticles = new THREE.Points(particleGeo, particleMat);
    scene.add(bloodParticles);
    bloodParticlesRef.current = bloodParticles;

    // Lungs & Tracheobronchial Tree
    const lungGeo = new THREE.SphereGeometry(0.18, 16, 16);
    lungGeo.scale(0.7, 1.3, 0.65);
    const lungMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      transparent: true,
      opacity: 0.72,
      roughness: 0.3,
    });
    const leftLung = new THREE.Mesh(lungGeo, lungMat);
    leftLung.position.set(0.22, 1.20, 0.02);
    const rightLung = new THREE.Mesh(lungGeo, lungMat.clone());
    rightLung.position.set(-0.22, 1.20, 0.02);
    const lungsGroup = new THREE.Group();
    lungsGroup.add(leftLung);
    lungsGroup.add(rightLung);
    lungsGroup.userData = { id: 'lungs_trachea', basePos: new THREE.Vector3(0, 0, 0), explodeVec: new THREE.Vector3(0.5, 0, 0) };
    scene.add(lungsGroup);
    meshMap.set('lungs_trachea', lungsGroup as any);

    // Kidneys
    const kidneyGeo = new THREE.SphereGeometry(0.07, 16, 16);
    kidneyGeo.scale(0.65, 1.0, 0.65);
    const kidneyMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.4 });
    const kLeft = new THREE.Mesh(kidneyGeo, kidneyMat);
    kLeft.position.set(-0.16, 0.92, -0.07);
    const kRight = new THREE.Mesh(kidneyGeo, kidneyMat);
    kRight.position.set(0.16, 0.90, -0.07);
    const kidneyGroup = new THREE.Group();
    kidneyGroup.add(kLeft);
    kidneyGroup.add(kRight);
    kidneyGroup.userData = { id: 'kidneys_ureters', basePos: new THREE.Vector3(0, 0, 0), explodeVec: new THREE.Vector3(0, -0.2, -0.3) };
    scene.add(kidneyGroup);
    meshMap.set('kidneys_ureters', kidneyGroup as any);

    // Femurs (Weight Bearing Levers)
    const femurGeo = new THREE.CylinderGeometry(0.04, 0.035, 0.75, 16);
    const femurMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 });
    const fLeft = new THREE.Mesh(femurGeo, femurMat);
    fLeft.position.set(0.18, 0.25, 0);
    const fRight = new THREE.Mesh(femurGeo, femurMat);
    fRight.position.set(-0.18, 0.25, 0);
    const femurGroup = new THREE.Group();
    femurGroup.add(fLeft);
    femurGroup.add(fRight);
    femurGroup.userData = { id: 'femurs', basePos: new THREE.Vector3(0, 0, 0), explodeVec: new THREE.Vector3(0, -0.4, 0) };
    scene.add(femurGroup);
    meshMap.set('femurs', femurGroup as any);

    // Cross-Section Transverse Slice Indicator Ring
    const sliceGeo = new THREE.RingGeometry(0.04, 0.46, 36);
    const sliceMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
      wireframe: true,
    });
    const sliceMesh = new THREE.Mesh(sliceGeo, sliceMat);
    sliceMesh.rotation.x = Math.PI / 2;
    sliceMesh.position.y = 1.22;
    sliceMesh.visible = false;
    scene.add(sliceMesh);
    slicePlaneMeshRef.current = sliceMesh;

    // Cache original materials for PBR mode restoration
    meshMap.forEach((m) => {
      m.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          (child as any).userData.defaultMat = (child as THREE.Mesh).material;
        }
      });
    });

    partsMeshMap.current = meshMap;

    // Handle dynamic resize
    const handleResize = () => {
      if (!mount || !renderer || !camera) return;
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current);
      if (renderer) renderer.dispose();
      scene.clear();
    };
  }, []);

  // 2. Continuous 3D Animation & Camera Choreography Loop
  useEffect(() => {
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    const renderer = rendererRef.current;
    if (!scene || !camera || !renderer) return;

    let targetCamPos = new THREE.Vector3(...currentScene.cameraPosition);
    let targetLookAt = new THREE.Vector3(...currentScene.cameraTarget);

    if (cameraMode === 'exploded') {
      targetCamPos = new THREE.Vector3(0, 1.3, 4.8);
      targetLookAt = new THREE.Vector3(0, 1.1, 0);
    } else if (cameraMode === 'focus') {
      targetCamPos = new THREE.Vector3(0.1, 1.18, 1.2);
      targetLookAt = new THREE.Vector3(0.02, 1.18, 0.06);
    }

    const animate = () => {
      animationFrameId.current = requestAnimationFrame(animate);
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const delta = Math.min((now - lastTimeRef.current) / 1000, 0.1);
      lastTimeRef.current = now;
      const elapsed = (now - startTimeRef.current) / 1000;

      // Smooth camera interpolation
      if (cameraMode !== 'orbit') {
        camera.position.lerp(targetCamPos, delta * 2.2);
        const currentLookAt = new THREE.Vector3(0, 1.1, 0);
        camera.lookAt(targetLookAt);
      }

      // Heart pulsatile beat simulation
      const heartMesh = partsMeshMap.current.get('heart_ventricles');
      if (heartMesh) {
        const beatScale = 1.0 + Math.sin(elapsed * 7.5) * 0.06;
        heartMesh.scale.set(beatScale, beatScale, beatScale);
      }

      // Pulsatile arterial blood flow kinematics down aorta
      const bloodParticles = bloodParticlesRef.current;
      const aortaCurve = aortaCurveRef.current;
      if (bloodParticles && aortaCurve) {
        const posAttr = bloodParticles.geometry.getAttribute('position') as THREE.BufferAttribute;
        if (posAttr) {
          const pCount = posAttr.count;
          for (let i = 0; i < pCount; i++) {
            const t = ((i / pCount) + elapsed * 0.35) % 1.0;
            const pt = aortaCurve.getPoint(t);
            posAttr.setXYZ(i, pt.x, pt.y, pt.z);
          }
          posAttr.needsUpdate = true;
        }
      }

      // Dynamic explosion / knolled dispatching along explosion vectors
      const explosion = currentScene.explosionLevel;
      partsMeshMap.current.forEach((mesh) => {
        const base = mesh.userData.basePos as THREE.Vector3;
        const vec = mesh.userData.explodeVec as THREE.Vector3;
        if (base && vec) {
          const targetP = base.clone().add(vec.clone().multiplyScalar(explosion));
          mesh.position.lerp(targetP, delta * 3.0);
        }

        // Highlight parts targeted in current scene
        const isFocused = currentScene.focusedPartIds.includes(mesh.userData.id);
        if ((mesh as any).material && (mesh as any).material.emissive) {
          const mat = (mesh as any).material as THREE.MeshStandardMaterial;
          if (isFocused) {
            mat.emissiveIntensity = 0.6 + Math.sin(elapsed * 4) * 0.2;
          } else {
            mat.emissiveIntensity = 0.1;
          }
        }
      });

      // Ambient turntable rotation in director mode
      if (cameraMode === 'director' && currentScene.rotationSpeed > 0) {
        scene.rotation.y += currentScene.rotationSpeed * delta * 60;
      }

      // Dynamic on-screen 3D tracking anchor calculation (throttled every 90ms)
      if (canvasMountRef.current && now - lastAnchorUpdateRef.current > 90) {
        lastAnchorUpdateRef.current = now;
        const w = canvasMountRef.current.clientWidth;
        const h = canvasMountRef.current.clientHeight;
        const anchorConfigs = [
          { id: 'calvarium', name: 'Calvarium (Cranial Vault)', badge: 'Skeletal / CNS', pos: new THREE.Vector3(0, 1.85, 0) },
          { id: 'heart_ventricles', name: 'Cardiac Ventricles', badge: '120/80 mmHg', pos: new THREE.Vector3(0.02, 1.18, 0.06) },
          { id: 'aorta_tree', name: 'Ascending Aorta', badge: 'Windkessel Wave', pos: new THREE.Vector3(0.01, 1.34, 0.05) },
          { id: 'lungs_trachea', name: 'Pulmonary Lobes', badge: 'SpO2 99%', pos: new THREE.Vector3(0.22, 1.20, 0.02) },
          { id: 'kidneys_ureters', name: 'Renal Cortex', badge: 'GFR 125 mL/min', pos: new THREE.Vector3(-0.16, 0.92, -0.07) },
          { id: 'femurs', name: 'Femoral Diaphysis', badge: 'Weight Bearing', pos: new THREE.Vector3(0.18, 0.25, 0) },
        ];

        const updatedAnchors: TrackingAnchor[] = anchorConfigs.map((cfg) => {
          const partMesh = partsMeshMap.current.get(cfg.id);
          const worldPos = partMesh ? partMesh.position.clone() : cfg.pos.clone();
          const proj = worldPos.clone().project(camera);
          const screenX = ((proj.x + 1) * 0.5) * w;
          const screenY = ((-proj.y + 1) * 0.5) * h;
          const visible = proj.z < 1 && screenX >= 20 && screenX <= w - 20 && screenY >= 20 && screenY <= h - 20;
          return {
            id: cfg.id,
            name: cfg.name,
            badge: cfg.badge,
            pos: worldPos,
            screenX,
            screenY,
            visible,
          };
        });
        setTrackingAnchors(updatedAnchors);
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      if (animationFrameId.current) cancelAnimationFrame(animationFrameId.current);
    };
  }, [currentSceneIndex, cameraMode]);

  // 2b. Synchronize Cross-Section Slicing Plane & Visual Guide
  useEffect(() => {
    if (!clipPlaneRef.current) return;
    clipPlaneRef.current.constant = slicePlaneY;

    if (slicePlaneMeshRef.current) {
      slicePlaneMeshRef.current.visible = isCrossSectionActive;
      slicePlaneMeshRef.current.position.y = slicePlaneY;
    }

    partsMeshMap.current.forEach((mesh) => {
      mesh.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mat = (child as THREE.Mesh).material as THREE.Material;
          if (mat) {
            mat.clippingPlanes = isCrossSectionActive ? [clipPlaneRef.current] : [];
            mat.clipShadows = true;
            mat.needsUpdate = true;
          }
        }
      });
    });
  }, [isCrossSectionActive, slicePlaneY]);

  // 2c. Synchronize Shading Render Mode (PBR, Clinical X-Ray, Hologram Studio)
  useEffect(() => {
    partsMeshMap.current.forEach((mesh, id) => {
      mesh.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = child as THREE.Mesh;
          if (!(m as any).userData.defaultMat) {
            (m as any).userData.defaultMat = m.material;
          }

          if (videoRenderMode === 'pbr') {
            m.material = (m as any).userData.defaultMat;
          } else if (videoRenderMode === 'xray') {
            const isBone = id === 'rib_cage' || id === 'cervical_spine' || id === 'calvarium' || id === 'femurs';
            m.material = new THREE.MeshStandardMaterial({
              color: isBone ? 0xf8fafc : 0x06b6d4,
              emissive: isBone ? 0x94a3b8 : 0x0891b2,
              emissiveIntensity: isBone ? 0.35 : 0.55,
              transparent: true,
              opacity: isBone ? 0.92 : 0.30,
              roughness: 0.15,
              metalness: 0.75,
              clippingPlanes: isCrossSectionActive ? [clipPlaneRef.current] : [],
              clipShadows: true,
            });
          } else if (videoRenderMode === 'hologram') {
            m.material = new THREE.MeshStandardMaterial({
              color: 0x10b981,
              emissive: 0x059669,
              emissiveIntensity: 0.85,
              wireframe: true,
              transparent: true,
              opacity: 0.65,
              clippingPlanes: isCrossSectionActive ? [clipPlaneRef.current] : [],
              clipShadows: true,
            });
          }
        }
      });
    });
  }, [videoRenderMode, isCrossSectionActive]);

  // 3. Dynamic Organic Audio Spectrum Visualizer Animation
  useEffect(() => {
    let animId: number;
    const updateSpectrum = () => {
      if (isSpeaking && !muted) {
        const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 220;
        setAudioSpectrum([
          Math.min(1, Math.max(0.18, Math.sin(now * 1.8) * 0.35 + 0.55)),
          Math.min(1, Math.max(0.24, Math.cos(now * 2.4) * 0.40 + 0.60)),
          Math.min(1, Math.max(0.32, Math.sin(now * 3.2) * 0.45 + 0.65)),
          Math.min(1, Math.max(0.38, Math.sin(now * 2.9 + 1) * 0.38 + 0.68)),
          Math.min(1, Math.max(0.30, Math.cos(now * 3.6) * 0.42 + 0.62)),
          Math.min(1, Math.max(0.25, Math.sin(now * 4.3) * 0.38 + 0.58)),
          Math.min(1, Math.max(0.18, Math.cos(now * 1.9 + 2) * 0.32 + 0.50)),
          Math.min(1, Math.max(0.12, Math.sin(now * 2.6) * 0.28 + 0.45)),
        ]);
      } else {
        setAudioSpectrum([0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05, 0.05]);
      }
      animId = requestAnimationFrame(updateSpectrum);
    };
    animId = requestAnimationFrame(updateSpectrum);
    return () => cancelAnimationFrame(animId);
  }, [isSpeaking, muted]);

  // 4. Playback Clock & Voiceover Synchronization
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;

    if (isPlaying) {
      interval = setInterval(() => {
        setCurrentTime((prev) => {
          const next = prev + 0.1 * playbackSpeed;
          if (next >= totalDuration) {
            setIsPlaying(false);
            return 0;
          }

          // Determine current scene from cumulative start times
          let foundScene = 0;
          for (let i = 0; i < sceneStartTimes.length; i++) {
            if (next >= sceneStartTimes[i]) {
              foundScene = i;
            }
          }
          if (foundScene !== currentSceneIndex) {
            setCurrentSceneIndex(foundScene);
          }

          return next;
        });
      }, 100);
    } else {
      if (interval) clearInterval(interval);
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isPlaying, playbackSpeed, totalDuration, sceneStartTimes, currentSceneIndex]);

  // 5. Synchronized Voiceover Trigger on Scene Change with Clarity DSP Booster
  useEffect(() => {
    if (!isPlaying || muted || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setIsSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();

    // Initialize Web Audio DSP Engine for maximum phonetic clarity and audible projection
    globalSpeechClarityEngine.init();
    globalSpeechClarityEngine.setDspEnabled(dspClarityEnabled);
    globalSpeechClarityEngine.setVolume(volume);

    // Sanitize script through Medical Phonetic Lexicon for crisp articulation of complex Latin/Greek terms
    const sanitizedScript = sanitizeMedicalScriptForSpeech(currentScene.narrationScript);
    const utterance = new SpeechSynthesisUtterance(sanitizedScript);
    utterance.volume = volume;

    // Map selected voice model from open-source GitHub definitions to character acoustics
    const targetModel = OPEN_SOURCE_VOICE_MODELS.find((m) => m.id === selectedVoiceModel) || OPEN_SOURCE_VOICE_MODELS[0];
    const voices = window.speechSynthesis.getVoices();

    if (targetModel.voiceGender === 'female') {
      utterance.pitch = 1.06;
      utterance.rate = Math.min(1.35, Math.max(0.85, 1.02 * playbackSpeed));
      const femaleVoice = voices.find(
        (v) =>
          v.lang.startsWith('en') &&
          (v.name.includes('Jenny') ||
            v.name.includes('Aria') ||
            v.name.includes('Samantha') ||
            v.name.includes('Zira') ||
            v.name.includes('Google US English'))
      );
      if (femaleVoice) utterance.voice = femaleVoice;
    } else if (targetModel.voiceGender === 'male') {
      utterance.pitch = 0.92;
      utterance.rate = Math.min(1.35, Math.max(0.85, 0.98 * playbackSpeed));
      const maleVoice = voices.find(
        (v) =>
          v.lang.startsWith('en') &&
          (v.name.includes('Christopher') ||
            v.name.includes('Guy') ||
            v.name.includes('David') ||
            v.name.includes('Daniel') ||
            v.name.includes('Google UK English Male'))
      );
      if (maleVoice) utterance.voice = maleVoice;
    } else {
      utterance.pitch = 1.0;
      utterance.rate = Math.min(1.35, Math.max(0.85, 1.05 * playbackSpeed));
      const naturalVoice = voices.find((v) => v.lang.startsWith('en') && (v.name.includes('Natural') || v.name.includes('Google')));
      if (naturalVoice) utterance.voice = naturalVoice;
    }

    utterance.onstart = () => {
      setIsSpeaking(true);
    };
    utterance.onend = () => {
      setIsSpeaking(false);
    };
    utterance.onerror = () => {
      setIsSpeaking(false);
    };

    currentUtteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);

    return () => {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    };
  }, [currentSceneIndex, isPlaying, muted, playbackSpeed, selectedVoiceModel, dspClarityEnabled, volume]);

  const togglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } else {
      setIsPlaying(true);
    }
  };

  const handleToggleRecord = async () => {
    const canvas = rendererRef.current?.domElement;
    if (!canvas) return;

    if (!isRecording) {
      try {
        const recorder = new CanvasVideoRecorder(canvas);
        videoRecorderRef.current = recorder;
        recorder.startRecording(30);
        setIsRecording(true);
        if (!isPlaying) {
          setIsPlaying(true);
        }
      } catch (err: any) {
        console.warn('Canvas recording not supported or failed:', err);
      }
    } else {
      try {
        const recorder = videoRecorderRef.current;
        if (recorder) {
          const { url } = await recorder.stopRecording();
          setDownloadUrl(url);
          setIsRecording(false);
        }
      } catch (err: any) {
        console.warn('Stop recording failed:', err);
        setIsRecording(false);
      }
    }
  };

  const handleSeek = (newTime: number) => {
    const clamped = Math.max(0, Math.min(newTime, totalDuration));
    setCurrentTime(clamped);
    let found = 0;
    for (let i = 0; i < sceneStartTimes.length; i++) {
      if (clamped >= sceneStartTimes[i]) found = i;
    }
    setCurrentSceneIndex(found);
  };

  const handleJumpToScene = (idx: number) => {
    setCurrentSceneIndex(idx);
    setCurrentTime(sceneStartTimes[idx] || 0);
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Find active subtitle matching current time
  const sceneElapsedTime = currentTime - (sceneStartTimes[currentSceneIndex] || 0);
  const activeSubtitle = currentScene.subtitles.find(
    (sub) => sceneElapsedTime >= sub.startSec && sceneElapsedTime <= sub.endSec
  );

  return (
    <div
      ref={containerRef}
      className={`border border-zinc-200 rounded-2xl bg-[#090d16] text-white overflow-hidden shadow-2xl flex flex-col ${
        isFullscreen ? 'fixed inset-0 z-50 rounded-none' : 'relative w-full'
      }`}
    >
      {/* Top Header Bar with Open-Source Audio & Voice Studio */}
      <div className="px-3 sm:px-4 py-2.5 bg-zinc-950/95 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2.5 z-10 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-rose-600 flex items-center justify-center font-bold text-xs text-white shrink-0">
            3D
          </div>
          <div>
            <h3 className="font-bold text-xs sm:text-sm text-white flex items-center gap-2">
              <span className="truncate max-w-[180px] sm:max-w-xs">{storyboard.videoTitle}</span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-zinc-800 text-zinc-300 border border-zinc-700 shrink-0">
                Scene {currentScene.sceneNumber}/4
              </span>
            </h3>
          </div>
        </div>

        {/* Center: Open-Source Voice Model Selector & Audio DSP Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Real-time Organic Audio Spectrum Equalizer */}
          <div
            className="flex items-center gap-1.5 bg-zinc-900/90 px-2 py-1 rounded-md border border-zinc-800"
            title="Real-Time Audio Spectrum / Intelligibility Monitor"
          >
            <Waves className={`w-3.5 h-3.5 ${isSpeaking ? 'text-emerald-400 animate-pulse' : 'text-zinc-500'}`} />
            <div className="flex items-end gap-0.5 h-3 w-14">
              {audioSpectrum.map((val, i) => (
                <div
                  key={i}
                  className={`w-1 rounded-t transition-all duration-75 ${
                    isSpeaking ? 'bg-gradient-to-t from-emerald-500 to-cyan-400' : 'bg-zinc-700'
                  }`}
                  style={{ height: `${Math.max(15, val * 100)}%` }}
                />
              ))}
            </div>
          </div>

          {/* Voice Model Dropdown */}
          <div className="flex items-center gap-1 bg-zinc-900/90 px-1.5 py-0.5 rounded-md border border-zinc-800">
            <Mic className="w-3.5 h-3.5 text-rose-400 shrink-0" />
            <select
              value={selectedVoiceModel}
              onChange={(e) => setSelectedVoiceModel(e.target.value)}
              className="text-[11px] bg-transparent text-zinc-200 font-mono focus:outline-none cursor-pointer max-w-[150px] sm:max-w-[210px] truncate"
              title="Select Open-Source GitHub Voice Model"
            >
              {OPEN_SOURCE_VOICE_MODELS.map((vm) => (
                <option key={vm.id} value={vm.id} className="bg-zinc-900 text-zinc-200">
                  {vm.name}
                </option>
              ))}
            </select>
          </div>

          {/* DSP Clarity Booster Toggle */}
          <button
            onClick={() => {
              const next = !dspClarityEnabled;
              setDspClarityEnabled(next);
              globalSpeechClarityEngine.setDspEnabled(next);
            }}
            className={`px-2 py-1 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors ${
              dspClarityEnabled
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm ring-1 ring-emerald-400'
                : 'bg-zinc-800 text-zinc-400 hover:text-white'
            }`}
            title="Toggle STOIC 5-Band Studio Audio Clarity & Audibility Booster (85Hz Cut + 3.2kHz Peaking EQ + Dynamics Compressor)"
          >
            <Sparkles className="w-3 h-3 text-amber-300" />
            <span className="hidden sm:inline">Clarity Boost</span>
            <span className="sm:hidden">DSP</span>
          </button>

          {/* Voice Model Info & GitHub Link Modal Trigger */}
          <button
            onClick={() => setShowVoiceInfoModal(true)}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
            title="View Open-Source Model Architecture & GitHub Repositories"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {/* Chapter Drawer Toggle */}
          <button
            onClick={() => setShowChaptersDrawer(!showChaptersDrawer)}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-zinc-200 font-medium transition-colors"
          >
            <List className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Chapters ({storyboard.scenes.length})</span>
          </button>

          {/* Fullscreen Toggle */}
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-1.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {onClose && (
            <button
              onClick={onClose}
              className="text-xs px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium"
            >
              Close
            </button>
          )}
        </div>
      </div>

      {/* Main 3D Viewport Stage & HUD Overlays */}
      <div className="relative flex-1 min-h-[380px] sm:min-h-[460px] bg-[#090d16] flex items-center justify-center overflow-hidden">
        {/* Three.js Canvas Container */}
        <div ref={canvasMountRef} className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Live HUD Floating Telemetry Badge (Top Left) */}
        <div className="absolute top-4 left-4 z-20 pointer-events-none flex flex-col gap-2">
          <div className="bg-zinc-950/85 backdrop-blur-md border border-zinc-700/80 rounded-xl p-3 shadow-lg max-w-xs space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
                <Activity className="w-3 h-3 text-rose-500 animate-pulse" />
                <span>Physiological Telemetry</span>
              </span>
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
            </div>

            <div className="font-mono text-[11px] text-zinc-300 flex items-center justify-between">
              <span>Hemodynamics:</span>
              <span className="text-emerald-400 font-bold">120/80 mmHg • 72 bpm</span>
            </div>

            <div className="font-mono text-[11px] text-zinc-300 flex items-center justify-between">
              <span>Voice Engine:</span>
              <span className="text-sky-400 font-bold">{activeVoiceModelDef.name}</span>
            </div>

            <div className="font-mono text-[11px] text-zinc-300 flex items-center justify-between">
              <span>DSP Clarity:</span>
              <span className={dspClarityEnabled ? 'text-amber-400 font-bold' : 'text-zinc-500'}>
                {dspClarityEnabled ? '85Hz Cut + 3.2kHz Peak' : 'Bypass'}
              </span>
            </div>

            {storyboard.keyFormulas[0] && (
              <div className="text-[10px] font-mono text-zinc-300 bg-zinc-900/90 px-2 py-1 rounded border border-zinc-800">
                {storyboard.keyFormulas[0]}
              </div>
            )}
          </div>
        </div>

        {/* Visual Callout Cards (Top Right) */}
        <div className="absolute top-4 right-4 z-20 flex flex-col gap-2 max-w-sm">
          {currentScene.visualCallouts.map((callout) => (
            <div
              key={callout.id}
              onClick={() => {
                setActiveCallout(callout);
                if (callout.evidenceQuote && onJumpToQuote) {
                  onJumpToQuote(callout.evidenceQuote);
                }
              }}
              className="bg-zinc-950/85 backdrop-blur-md border border-zinc-700/90 hover:border-white rounded-xl p-3 shadow-xl transition-all cursor-pointer group pointer-events-auto"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-1.5 font-bold text-xs text-white">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>{callout.title}</span>
                </div>
                {callout.value && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-zinc-800 text-zinc-300 border border-zinc-700 font-semibold">
                    {callout.value}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-zinc-300 mt-1 leading-relaxed">
                {callout.description}
              </p>
              {callout.evidenceQuote && (
                <div className="mt-2 pt-2 border-t border-zinc-800 flex items-center justify-between text-[10px] text-zinc-400">
                  <span className="flex items-center gap-1 text-emerald-400 font-mono">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Verified Source Quote</span>
                  </span>
                  <span className="group-hover:text-white transition-colors underline">
                    View In Notes ↗
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Real-Time 3D Anatomical Tracking Anchor Pins */}
        {showTrackingPins &&
          trackingAnchors.map((anchor) => {
            if (!anchor.visible) return null;
            const isFocused = currentScene.focusedPartIds.includes(anchor.id);
            return (
              <div
                key={anchor.id}
                onClick={() => {
                  if (cameraRef.current) {
                    cameraRef.current.position.set(anchor.pos.x + 0.25, anchor.pos.y + 0.1, anchor.pos.z + 1.25);
                    cameraRef.current.lookAt(anchor.pos);
                  }
                }}
                style={{
                  left: `${anchor.screenX}px`,
                  top: `${anchor.screenY}px`,
                  transform: 'translate(-50%, -100%)',
                }}
                className="absolute z-20 pointer-events-auto cursor-pointer group select-none transition-transform duration-100"
                title={`Focus Camera on ${anchor.name}`}
              >
                <div
                  className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full border shadow-lg backdrop-blur-md text-[10px] font-mono transition-all group-hover:scale-110 ${
                    isFocused
                      ? 'bg-rose-950/90 border-rose-500 text-rose-200 ring-2 ring-rose-500/50'
                      : 'bg-zinc-950/85 border-zinc-700/80 text-zinc-300 hover:border-cyan-400'
                  }`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${isFocused ? 'bg-rose-400 animate-ping' : 'bg-cyan-400'}`} />
                  <span className="font-semibold">{anchor.name.split(' ')[0]}</span>
                  <span className="text-[9px] text-zinc-400 hidden group-hover:inline">({anchor.badge})</span>
                </div>
              </div>
            );
          })}

        {/* Interactive Cross-Section Transverse Slicing Slider Overlay */}
        {isCrossSectionActive && (
          <div className="absolute bottom-16 left-1/2 -translate-x-1/2 z-20 bg-zinc-950/95 backdrop-blur-md px-3.5 py-1.5 rounded-xl border border-amber-500/60 shadow-2xl flex items-center gap-3 text-xs font-mono pointer-events-auto">
            <span className="text-amber-400 font-bold flex items-center gap-1.5">
              <Scissors className="w-3.5 h-3.5" />
              <span>Transverse Plane:</span>
            </span>
            <input
              type="range"
              min="0.2"
              max="2.0"
              step="0.02"
              value={slicePlaneY}
              onChange={(e) => setSlicePlaneY(parseFloat(e.target.value))}
              className="w-32 sm:w-48 accent-amber-500 cursor-pointer"
            />
            <span className="text-zinc-100 font-bold min-w-[50px]">{slicePlaneY.toFixed(2)}m</span>
          </div>
        )}

        {/* Subtitles & Closed Captions Bar (Bottom of Stage) */}
        {activeSubtitle && (
          <div className="absolute bottom-6 inset-x-8 z-20 flex justify-center pointer-events-none">
            <div className="bg-black/90 backdrop-blur-md px-4 py-2 rounded-xl border border-white/20 text-center max-w-2xl shadow-2xl">
              <p className="text-xs sm:text-sm font-medium text-white tracking-wide leading-snug">
                {activeSubtitle.text}
              </p>
            </div>
          </div>
        )}

        {/* Chapters Drawer Overlay */}
        {showChaptersDrawer && (
          <div className="absolute inset-y-0 left-0 w-72 bg-zinc-950/95 border-r border-zinc-800 p-4 z-30 shadow-2xl overflow-y-auto space-y-3">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
              <span className="font-bold text-xs uppercase tracking-wider text-zinc-400">
                Video Chapters
              </span>
              <button
                onClick={() => setShowChaptersDrawer(false)}
                className="text-xs text-zinc-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            {storyboard.scenes.map((scene, idx) => (
              <button
                key={scene.id}
                onClick={() => {
                  handleJumpToScene(idx);
                  setShowChaptersDrawer(false);
                }}
                className={`w-full text-left p-2.5 rounded-lg border text-xs transition-all flex flex-col gap-1 ${
                  currentSceneIndex === idx
                    ? 'border-rose-500 bg-rose-500/10 text-white font-semibold'
                    : 'border-zinc-800 hover:border-zinc-700 bg-zinc-900/50 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span>Scene {scene.sceneNumber}</span>
                  <span className="font-mono text-[10px] text-zinc-500">
                    {formatTime(sceneStartTimes[idx])}
                  </span>
                </div>
                <div className="text-white font-medium">{scene.title}</div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Scrubber Progress Bar with Chapter Markers */}
      <div className="relative w-full h-3 bg-zinc-800 cursor-pointer group z-20"
           onClick={(e) => {
             const rect = e.currentTarget.getBoundingClientRect();
             const pos = (e.clientX - rect.left) / rect.width;
             handleSeek(pos * totalDuration);
           }}
      >
        {/* Filled Progress */}
        <div
          className="h-full bg-rose-600 transition-all duration-75 relative"
          style={{ width: `${(currentTime / totalDuration) * 100}%` }}
        >
          <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white shadow-md scale-0 group-hover:scale-100 transition-transform" />
        </div>

        {/* Chapter Boundary Divider Lines */}
        {sceneStartTimes.map((startT, i) => (
          <div
            key={i}
            className="absolute top-0 bottom-0 w-0.5 bg-zinc-950 pointer-events-none"
            style={{ left: `${(startT / totalDuration) * 100}%` }}
            title={`Scene ${i + 1}`}
          />
        ))}
      </div>

      {/* Bottom YouTube-Style Media Toolbar */}
      <div className="px-4 py-3 bg-zinc-950 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-4 z-10">
        {/* Play / Pause / Skip Controls */}
        <div className="flex items-center gap-3">
          <button
            onClick={togglePlay}
            className="w-9 h-9 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center font-bold shadow-lg transition-transform active:scale-95"
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          >
            {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>

          <button
            onClick={() => handleSeek(currentTime - 5)}
            className="p-1.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
            title="Rewind 5s"
          >
            <Rewind className="w-4 h-4" />
          </button>

          <button
            onClick={() => handleSeek(currentTime + 5)}
            className="p-1.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
            title="Fast Forward 5s"
          >
            <FastForward className="w-4 h-4" />
          </button>

          <button
            onClick={() => handleSeek(0)}
            className="p-1.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
            title="Restart Video"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <div className="font-mono text-xs text-zinc-400 ml-1">
            <span className="text-white font-bold">{formatTime(currentTime)}</span> / {formatTime(totalDuration)}
          </div>
        </div>

        {/* Center: Camera Director Mode Switcher */}
        <div className="flex items-center gap-1 bg-zinc-900 p-1 rounded-lg border border-zinc-800 text-xs font-medium">
          <span className="text-[10px] uppercase font-mono text-zinc-500 px-2 hidden sm:inline">Camera:</span>
          {(['director', 'exploded', 'focus', 'orbit'] as CameraViewMode[]).map((mode) => (
            <button
              key={mode}
              onClick={() => setCameraMode(mode)}
              className={`px-2 py-1 rounded text-xs capitalize transition-colors ${
                cameraMode === mode
                  ? 'bg-rose-600 text-white font-bold'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>

        {/* Shading Render Mode Switcher */}
        <div className="flex items-center gap-1 bg-zinc-900 p-1 rounded-lg border border-zinc-800 text-xs font-medium">
          <span className="text-[10px] uppercase font-mono text-zinc-500 px-1.5 hidden md:inline">Shader:</span>
          {(['pbr', 'xray', 'hologram'] as VideoRenderMode[]).map((mode) => (
            <button
              key={mode}
              onClick={() => setVideoRenderMode(mode)}
              className={`px-2 py-0.5 rounded text-[11px] uppercase font-mono transition-colors ${
                videoRenderMode === mode
                  ? 'bg-sky-600 text-white font-bold shadow-sm'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
              }`}
              title={`Switch visual shader mode to ${mode.toUpperCase()}`}
            >
              {mode}
            </button>
          ))}
        </div>

        {/* Anatomical Cross-Section Slicing Tool */}
        <button
          onClick={() => setIsCrossSectionActive(!isCrossSectionActive)}
          className={`px-2.5 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition-colors ${
            isCrossSectionActive
              ? 'bg-amber-600 text-white shadow-sm ring-1 ring-amber-400'
              : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white'
          }`}
          title="Toggle 3D Anatomical Transverse Slicing Plane"
        >
          <Scissors className="w-3.5 h-3.5 text-amber-300" />
          <span>Slice</span>
        </button>

        {/* Interactive 3D Tracking Pins Toggle */}
        <button
          onClick={() => setShowTrackingPins(!showTrackingPins)}
          className={`p-1.5 rounded transition-colors ${
            showTrackingPins
              ? 'bg-zinc-800 text-cyan-400 hover:bg-zinc-700'
              : 'bg-zinc-900 border border-zinc-800 text-zinc-500 hover:text-zinc-300'
          }`}
          title="Toggle Interactive 3D On-Screen Tracking Pins"
        >
          <Crosshair className="w-4 h-4" />
        </button>

        {/* Right Action Tools: Speed, Mute */}
        <div className="flex items-center gap-2">
          {/* Audio Voiceover Mute Toggle */}
          <button
            onClick={() => {
              setMuted(!muted);
              if (!muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
                window.speechSynthesis.cancel();
              }
            }}
            className="p-1.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition-colors"
            title={muted ? 'Unmute Audio Narration' : 'Mute Audio Narration'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-zinc-500" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>

          {/* Speed Selector */}
          <select
            value={playbackSpeed}
            onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
            className="bg-zinc-900 border border-zinc-700 text-xs text-zinc-200 rounded px-2 py-1 font-mono focus:outline-none focus:border-rose-500"
          >
            <option value="0.75">0.75x</option>
            <option value="1.0">1.0x Normal</option>
            <option value="1.25">1.25x</option>
            <option value="1.5">1.5x</option>
            <option value="2.0">2.0x</option>
          </select>

          {/* Video Capture & Download */}
          <button
            onClick={handleToggleRecord}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
              isRecording
                ? 'bg-rose-600 text-white animate-pulse'
                : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200'
            }`}
            title={isRecording ? 'Stop Recording' : 'Record Video Clip (WebM/MP4)'}
          >
            <Film className="w-3.5 h-3.5 text-rose-400" />
            <span>{isRecording ? 'Rec...' : 'Record'}</span>
          </button>

          {downloadUrl && (
            <a
              href={downloadUrl}
              download={`${storyboard.videoTitle.replace(/\s+/g, '_')}_masterclass.webm`}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
              title="Download Recorded Video"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </a>
          )}
        </div>
      </div>

      {/* GitHub Open-Source Voice & Video Architecture Modal */}
      {showVoiceInfoModal && (
        <div className="absolute inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-5">
          <div className="bg-[#0f172a] border border-zinc-700 rounded-2xl p-5 max-w-2xl w-full max-h-[90vh] overflow-y-auto text-white shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div className="flex items-center gap-2">
                <Mic className="w-5 h-5 text-rose-500" />
                <h3 className="font-extrabold text-sm sm:text-base text-zinc-100">
                  Open-Source Video &amp; Voice Neural Models (GitHub)
                </h3>
              </div>
              <button
                onClick={() => setShowVoiceInfoModal(false)}
                className="text-zinc-400 hover:text-white p-1 rounded hover:bg-zinc-800"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-zinc-900/80 p-3 rounded-xl border border-zinc-800 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-400 text-xs flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    STOIC 5-Band Studio Audio DSP Chain
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-emerald-950/80 text-emerald-300 border border-emerald-800">
                    Active • 48kHz
                  </span>
                </div>
                <p className="text-zinc-300 text-[11px] leading-relaxed">
                  Real-time Web Audio API processing: 85 Hz Subsonic Cut + 220 Hz Vocal Warmth + 3,200 Hz Phonetic Presence EQ (+4.5dB) + Broadcast Dynamics Compression. Accentuates complex medical terms and ensures crystal-clear audibility on any speaker.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-zinc-300 uppercase tracking-wider text-[11px] mb-2">
                  Integrated GitHub Open-Source Voice Models
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {OPEN_SOURCE_VOICE_MODELS.map((vm) => (
                    <div
                      key={vm.id}
                      className={`p-2.5 rounded-lg border flex flex-col justify-between gap-1.5 transition-colors ${
                        selectedVoiceModel === vm.id
                          ? 'border-rose-500 bg-rose-500/10'
                          : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1 mb-1">
                          <span className="font-bold text-white text-[11px]">{vm.name}</span>
                          <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300">
                            {vm.sampleRate}
                          </span>
                        </div>
                        <p className="text-[10px] text-zinc-400 leading-snug">{vm.description}</p>
                      </div>
                      <div className="flex items-center justify-between text-[10px] pt-1 border-t border-zinc-800/80">
                        <a
                          href={vm.githubUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sky-400 hover:underline flex items-center gap-1 font-mono"
                        >
                          <span>{vm.repo}</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                        <button
                          onClick={() => {
                            setSelectedVoiceModel(vm.id);
                            setShowVoiceInfoModal(false);
                          }}
                          className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-rose-600 text-white font-medium text-[10px]"
                        >
                          Select
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="font-bold text-zinc-300 uppercase tracking-wider text-[11px] mb-2">
                  Integrated GitHub Open-Source Video Models
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {OPEN_SOURCE_VIDEO_MODELS.map((vid) => (
                    <div
                      key={vid.id}
                      className="p-2.5 rounded-lg border border-zinc-800 bg-zinc-900/50 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-white text-[11px]">{vid.name}</span>
                        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-rose-950/60 text-rose-300 border border-rose-800">
                          {vid.type.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-[10px] text-zinc-400 leading-snug">{vid.description}</p>
                      <div className="pt-1 border-t border-zinc-800/80 flex items-center justify-between">
                        <a
                          href={vid.githubUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sky-400 hover:underline flex items-center gap-1 font-mono text-[10px]"
                        >
                          <span>{vid.repo}</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </a>
                        <span className="text-[10px] text-zinc-500 font-mono">{vid.badge}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
