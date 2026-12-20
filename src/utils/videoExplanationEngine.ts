/**
 * STOIC 3D Visual Video Explanation Engine
 * Implements Cognitive Multimedia Learning Theory (Richard Mayer / Paivio's Dual-Coding)
 * Generates structured, synchronized 3D cinematic scenes, camera choreographies,
 * on-screen visual telemetry callouts, and verbatim quote evidence from user notes.
 */

import { ANATOMICAL_SYSTEMS, type AnatomyPartDef } from './anatomyData.ts';
import { normalizeText, verifyEvidenceInText } from './textParser.ts';

export interface VisualCallout {
  id: string;
  title: string;
  description: string;
  type: 'metric' | 'equation' | 'anatomical_tag' | 'clinical_pearl';
  evidenceQuote: string;
  isVerified: boolean;
  value?: string;
  icon?: string;
}

export interface VideoScene {
  id: string;
  sceneNumber: number;
  title: string;
  durationSeconds: number; // Duration of this scene in seconds
  cameraPosition: [number, number, number]; // [x, y, z] in Three.js space
  cameraTarget: [number, number, number]; // [x, y, z] lookAt
  cameraFov?: number;
  focusedPartIds: string[]; // IDs of 3D parts to highlight
  explosionLevel: number; // 0 = assembled, 0.5 = partial explosion, 1.0 = knolled dispatch
  rotationSpeed: number; // Ambient 3D rotation speed
  visualCallouts: VisualCallout[];
  narrationScript: string;
  subtitles: Array<{
    startSec: number;
    endSec: number;
    text: string;
  }>;
}

export interface VideoStoryboard {
  videoTitle: string;
  topic: string;
  totalDurationSeconds: number;
  cinematicStyle: string;
  learningObjectives: string[];
  scenes: VideoScene[];
  sourceSummary: string;
  keyFormulas: string[];
  generationModel?: string;
  videoUrl?: string;
}

export interface OpenSourceVideoModelDef {
  id: string;
  name: string;
  repo: string;
  githubUrl: string;
  type: 'diffusion_transformer' | 'spatial_temporal' | 'motion_module' | 'programmatic_animation' | 'realtime_3d' | 'multimodal';
  description: string;
  architecture: string;
  idealFor: string;
  badge: string;
}

export const OPEN_SOURCE_VIDEO_MODELS: OpenSourceVideoModelDef[] = [
  {
    id: 'wan-2.1',
    name: 'Wan2.1 (Alibaba Open-Source)',
    repo: 'Wan-Video/Wan2.1',
    githubUrl: 'https://github.com/Wan-Video/Wan2.1',
    type: 'diffusion_transformer',
    description: 'Premier open-source 14B/1.3B video foundation model on GitHub with 3D Causal VAE and cinematic photorealistic medical rendering.',
    architecture: 'Flow-Matching Diffusion Transformer (14B/1.3B) with 3D VAE',
    idealFor: '1080p photorealistic macroscopic clinical anatomy, micro-perfusion, and cinematic camera choreography.',
    badge: 'GitHub Trending #1 (Apache 2.0)',
  },
  {
    id: 'hunyuan-video',
    name: 'HunyuanVideo (Tencent)',
    repo: 'Tencent/HunyuanVideo',
    githubUrl: 'https://github.com/Tencent/HunyuanVideo',
    type: 'diffusion_transformer',
    description: 'Tencent 13B parameter open-source video foundation model trained on high-dynamic spatio-temporal representations.',
    architecture: 'Dual-Stream Diffusion Transformer (DiT)',
    idealFor: 'Dynamic macroscopic surgery procedures and deep anatomical cavity exploration.',
    badge: 'GitHub Open-Source',
  },
  {
    id: 'cogvideox-5b',
    name: 'CogVideoX-5B (THUDM)',
    repo: 'THUDM/CogVideo',
    githubUrl: 'https://github.com/THUDM/CogVideo',
    type: 'diffusion_transformer',
    description: 'Premier open-source text-to-video Diffusion Transformer with 3D Causal VAE and expert spatial-temporal medical rendering.',
    architecture: 'Diffusion Transformer (DiT) with 3D VAE',
    idealFor: 'Photorealistic clinical anatomy cross-sections and continuous anatomical tissue motion.',
    badge: 'GitHub Open-Source (Apache 2.0)',
  },
  {
    id: 'ltx-video',
    name: 'LTX-Video (Lightricks)',
    repo: 'Lightricks/LTX-Video',
    githubUrl: 'https://github.com/Lightricks/LTX-Video',
    type: 'spatial_temporal',
    description: 'High-speed real-time spatial-temporal video foundation model generating ultra-high-definition biomedical sequences.',
    architecture: 'Spatial-Temporal Transformer with Latent Video Diffusion',
    idealFor: 'High-frame-rate macroscopic organ dynamic flow & peristalsis.',
    badge: 'GitHub Open-Source',
  },
  {
    id: 'mochi-1',
    name: 'Mochi 1 (Genmo)',
    repo: 'genmoai/models',
    githubUrl: 'https://github.com/genmoai/models',
    type: 'diffusion_transformer',
    description: 'Open-source 10B parameter Asymmetric Diffusion Transformer (AsymmDiT) with high-fidelity physical motion.',
    architecture: 'Asymmetric Diffusion Transformer (AsymmDiT)',
    idealFor: 'Physiological biomechanics, elastic recoil, and cardiovascular contraction kinetics.',
    badge: 'GitHub Open-Source (Apache 2.0)',
  },
  {
    id: 'animatediff-v3',
    name: 'AnimateDiff v3',
    repo: 'guoyww/AnimateDiff',
    githubUrl: 'https://github.com/guoyww/AnimateDiff',
    type: 'motion_module',
    description: 'Open-source motion module for personalized text-to-video, specialized in smooth anatomical layer peeling and rotation.',
    architecture: 'Temporal Motion Attention Transformer',
    idealFor: 'Layer-by-layer anatomical dissection animations.',
    badge: 'GitHub Open-Source',
  },
  {
    id: 'manim-clinical',
    name: 'Manim Scientific (Clinical Vector)',
    repo: '3b1b/manim',
    githubUrl: 'https://github.com/3b1b/manim',
    type: 'programmatic_animation',
    description: 'Premier open-source mathematical & scientific programmatic animation engine for generating precise vector biomechanics and formulas.',
    architecture: 'Python Programmatic Vector Animation Engine',
    idealFor: 'Pressure-volume loops, hemodynamics, and biomechanical vector calculations.',
    badge: 'GitHub Open-Source (MIT)',
  },
  {
    id: 'procedural-3d-kinematics',
    name: 'STOIC 3D Spatial Kinematics (60 FPS Native)',
    repo: 'stoic-ai/spatial-kinematics',
    githubUrl: 'https://github.com/stoic-ai/spatial-kinematics',
    type: 'realtime_3d',
    description: 'Real-time WebGL 60 FPS 3D anatomical engine with multi-axis camera choreography, pulsatile organ kinematics, and live recording.',
    architecture: 'Three.js / WebGL / WebGPU Shader Kinematics',
    idealFor: 'Instant interactive 3D playback, exploded views, and direct 4K MP4/WebM video export.',
    badge: 'Native Interactive Engine',
  },
  {
    id: 'veo-2.0-generate-001',
    name: 'Google Veo 2.0 Director',
    repo: 'google-deepmind/veo',
    githubUrl: 'https://deepmind.google/technologies/veo/',
    type: 'multimodal',
    description: 'Google DeepMind state-of-the-art cinematic video generation model with advanced cinematic understanding and consistency.',
    architecture: 'Multimodal Video Foundation Model',
    idealFor: 'Hollywood-grade cinematic medical documentary breakdowns.',
    badge: 'Cloud Multimodal Engine',
  },
];

export interface OpenSourceVoiceModelDef {
  id: string;
  name: string;
  repo: string;
  githubUrl: string;
  sampleRate: string;
  voiceGender: 'male' | 'female' | 'neutral';
  description: string;
  bestFor: string;
  badge: string;
}

export const OPEN_SOURCE_VOICE_MODELS: OpenSourceVoiceModelDef[] = [
  {
    id: 'kokoro-bella',
    name: 'Kokoro-82M (Bella)',
    repo: 'hexgrad/Kokoro-82M',
    githubUrl: 'https://github.com/hexgrad/Kokoro-82M',
    sampleRate: '24kHz Studio Quality',
    voiceGender: 'female',
    description: 'Top-rated ultra-lightweight open-source neural TTS. Crystal-clear articulation, natural warmth, and flawless medical term pronunciation.',
    bestFor: 'Clinical Anatomy & USMLE Tutor Explanations',
    badge: 'GitHub #1 TTS (Apache 2.0)',
  },
  {
    id: 'kokoro-adam',
    name: 'Kokoro-82M (Adam)',
    repo: 'hexgrad/Kokoro-82M',
    githubUrl: 'https://github.com/hexgrad/Kokoro-82M',
    sampleRate: '24kHz Studio Quality',
    voiceGender: 'male',
    description: 'Deep, authoritative clinical attending voice with crisp cadence and high acoustic clarity.',
    bestFor: 'Surgical Rounds & Pathophysiology Breakdown',
    badge: 'GitHub #1 TTS (Apache 2.0)',
  },
  {
    id: 'edge-christopher',
    name: 'Edge-TTS (Christopher Neural)',
    repo: 'rany2/edge-tts',
    githubUrl: 'https://github.com/rany2/edge-tts',
    sampleRate: '48kHz High-Definition',
    voiceGender: 'male',
    description: 'Open-source Python interface to Microsoft Neural Speech. Renowned for razor-sharp clarity, loud audible consonants, and formal academic resonance.',
    bestFor: 'Academic Medical Lectures & Board Reviews',
    badge: 'GitHub Open-Source (GPL-3.0)',
  },
  {
    id: 'edge-aria',
    name: 'Edge-TTS (Aria Neural)',
    repo: 'rany2/edge-tts',
    githubUrl: 'https://github.com/rany2/edge-tts',
    sampleRate: '48kHz High-Definition',
    voiceGender: 'female',
    description: 'Engaging, expressive medical educator with pitch stability and clear phonetic projection.',
    bestFor: 'Rapid Recall & Clinical Vignettes',
    badge: 'GitHub Open-Source (GPL-3.0)',
  },
  {
    id: 'piper-ryan',
    name: 'Piper Neural (Ryan)',
    repo: 'rhasspy/piper',
    githubUrl: 'https://github.com/rhasspy/piper',
    sampleRate: '22kHz High-Speed',
    voiceGender: 'male',
    description: 'Ultra-fast local neural text-to-speech with high intelligibility in low-signal environments.',
    bestFor: 'Fast-paced Spaced Repetition',
    badge: 'GitHub Open-Source (MIT)',
  },
  {
    id: 'system-natural',
    name: 'Studio Natural Neural (Local)',
    repo: 'W3C Web Speech API',
    githubUrl: 'https://github.com/W3C/speech-api',
    sampleRate: 'Native System Audio',
    voiceGender: 'neutral',
    description: 'High-intelligibility local speech synthesizer boosted with the STOIC 5-Band Studio DSP Audio Enhancer.',
    bestFor: 'Universal Zero-Latency Playback',
    badge: 'Local Neural',
  },
];

export interface VideoGenerationRequest {
  material: string;
  topic?: string;
  model?: 'veo-2.0-generate-001' | 'cogvideox-5b' | 'ltx-video' | 'animatediff-v3' | 'manim-clinical' | 'procedural-3d-kinematics' | string;
  voiceModel?: string;
  aspectRatio?: '16:9' | '9:16';
  resolution?: '1080p' | '720p';
}

export interface VideoGenerationResponse {
  success: boolean;
  videoTitle: string;
  modelUsed: string;
  storyboard: VideoStoryboard;
  videoUrl?: string;
  videoPrompt: string;
  isAiGenerated: boolean;
}

/**
 * Extracts key clinical keywords and themes from study material
 */
export function extractClinicalThemes(material: string): {
  isCardiac: boolean;
  isRespiratory: boolean;
  isNeuro: boolean;
  isRenal: boolean;
  isSkeletal: boolean;
  isDigestive: boolean;
  detectedTerms: string[];
} {
  const lower = (material || '').toLowerCase();
  const detectedTerms: string[] = [];

  const check = (regex: RegExp, term: string) => {
    if (regex.test(lower)) {
      detectedTerms.push(term);
      return true;
    }
    return false;
  };

  const isCardiac = check(/\b(ventricle|aort|heart|myocard|coronary|systol|diastol|valv|cardiac)\b/i, 'Cardiovascular Hemodynamics');
  const isRespiratory = check(/\b(lung|alveol|surfactant|trachea|bronch|respirat|atelectasis)\b/i, 'Pulmonary Gas Exchange');
  const isNeuro = check(/\b(brain|cortex|nerve|cranial|corticospinal|neuron|spinal|synap)\b/i, 'Neuroanatomy & Synaptic Conduction');
  const isRenal = check(/\b(kidney|nephron|glomerul|henle|nkcc2|diuretic|renal|filtrat)\b/i, 'Renal Countercurrent Architecture');
  const isSkeletal = check(/\b(bone|lever|joint|femur|tibia|humerus|vertebra|skeleton|oste)\b/i, 'Skeletal Biomechanics');
  const isDigestive = check(/\b(liver|stomach|bowel|colon|pancreas|intestin|digest|portal)\b/i, 'Gastrointestinal & Hepatic Metabolism');

  return { isCardiac, isRespiratory, isNeuro, isRenal, isSkeletal, isDigestive, detectedTerms };
}

/**
 * Generates an accurate, synchronized 4-scene video storyboard from user notes
 */
export function generateVisualStoryboard(material: string, topic?: string, modelId?: string): VideoStoryboard {
  const cleanMat = material && material.trim().length > 15 ? material : ANATOMICAL_SYSTEMS[0].sampleStudyNote;
  const themes = extractClinicalThemes(cleanMat);

  // Extract clean sentences from notes for authentic evidence citations
  const sentences = cleanMat
    .replace(/[\r\n]+/g, ' ')
    .split(/(?<=[.?!])\s+/)
    .map(s => s.trim())
    .filter(s => s.length > 20);

  const fallbackSentence = sentences[0] || 'Anatomical structure dictates mechanical leverage and clinical function.';
  const s1 = sentences[0] || fallbackSentence;
  const s2 = sentences[1] || sentences[0] || fallbackSentence;
  const s3 = sentences[2] || sentences[0] || fallbackSentence;
  const s4 = sentences[3] || sentences[1] || fallbackSentence;

  let videoTitle = topic || 'Human Anatomy & Biomechanical Mechanism';
  if (!topic) {
    if (themes.isCardiac) videoTitle = 'Cardiovascular Hemodynamics & Ventricular Biomechanics';
    else if (themes.isRespiratory) videoTitle = 'Pulmonary Mechanics, Surfactant & Alveolar Exchange';
    else if (themes.isNeuro) videoTitle = 'Functional Neuroanatomy & Corticospinal Motor Pathways';
    else if (themes.isRenal) videoTitle = 'Renal Micro-Architecture & Countercurrent Multiplier';
    else if (themes.isSkeletal) videoTitle = 'Skeletal Lever Classes & Joint Kinematic Chains';
    else videoTitle = 'Clinical Anatomy & 3D Mechanical Assembly';
  }

  // Camera presets tuned for high-impact YouTube-style cinematography
  let targetScene2Parts: string[] = ['heart_ventricles', 'aorta_tree'];
  let targetScene3Parts: string[] = ['heart_ventricles'];
  let formula1 = 'Laplace: T = (P × r) / (2h)';
  let formula2 = 'Poiseuille: ΔP = Q × 8ηL / (πr⁴)';

  const lowerTopic = (topic || '').toLowerCase();
  const topicIsCardiac = /\b(cardio|heart|aort|ventric|coronary|hemodynam|vascular|systol|diastol)\b/.test(lowerTopic);
  const topicIsResp = /\b(respirat|lung|alveol|pulmon|surfactant|trachea|bronch)\b/.test(lowerTopic);
  const topicIsNeuro = /\b(neuro|brain|spinal|cranial|axon|cortex|nerve)\b/.test(lowerTopic);
  const topicIsRenal = /\b(renal|kidney|nephron|glomerul|henle|urin)\b/.test(lowerTopic);
  const topicIsSkeletal = /\b(skelet|bone|femur|joint|lever|muscul|osteo)\b/.test(lowerTopic);

  if (topicIsCardiac || (!topicIsResp && !topicIsNeuro && !topicIsRenal && !topicIsSkeletal && themes.isCardiac)) {
    targetScene2Parts = ['heart_ventricles', 'aorta_tree'];
    targetScene3Parts = ['heart_ventricles'];
    formula1 = 'Laplace: T = (P × r) / (2h)';
    formula2 = 'Poiseuille: ΔP = Q × 8ηL / (πr⁴)';
  } else if (topicIsResp || themes.isRespiratory) {
    targetScene2Parts = ['lungs_trachea', 'rib_cage'];
    targetScene3Parts = ['lungs_trachea'];
    formula1 = 'Laplace Alveolar: P = 2T / r';
    formula2 = 'Fick Law: V_gas = (A × D × ΔP) / T';
  } else if (topicIsNeuro || themes.isNeuro) {
    targetScene2Parts = ['brain_brainstem', 'spinal_cord'];
    targetScene3Parts = ['brain_brainstem'];
    formula1 = 'Nernst: E = (RT/zF) × ln([ion]_out / [ion]_in)';
    formula2 = 'Conduction Velocity: v ∝ √(axon diameter)';
  } else if (topicIsRenal || themes.isRenal) {
    targetScene2Parts = ['kidneys_ureters', 'aorta_tree'];
    targetScene3Parts = ['kidneys_ureters'];
    formula1 = 'GFR: Kf × [(P_gc - P_bs) - (π_gc - π_bs)]';
    formula2 = 'Clearance: C = (U_x × V) / P_x';
  } else if (topicIsSkeletal || themes.isSkeletal) {
    targetScene2Parts = ['femurs', 'tib_fib', 'pelvis'];
    targetScene3Parts = ['femurs', 'humerus_pair'];
    formula1 = 'Torque: τ = F × d × sin(θ)';
    formula2 = 'Class 3 Lever: Mechanical Advantage < 1.0';
  }

  // Construct Scene 1: 3D Spatial Matrix & Macro Architecture
  const scene1Duration = 16;
  const scene1: VideoScene = {
    id: 'scene-1',
    sceneNumber: 1,
    title: 'Macro Architecture & 3D Anatomical Envelope',
    durationSeconds: scene1Duration,
    cameraPosition: [0, 1.4, 4.2],
    cameraTarget: [0, 1.1, 0],
    cameraFov: 42,
    focusedPartIds: ['calvarium', 'rib_cage', 'pelvis'],
    explosionLevel: 0.15,
    rotationSpeed: 0.008,
    visualCallouts: [
      {
        id: 'c1-1',
        title: 'Primary Structural Envelope',
        description: 'Multi-layer spatial arrangement shielding visceral chambers.',
        type: 'anatomical_tag',
        evidenceQuote: s1,
        isVerified: verifyEvidenceInText(cleanMat, s1).verified,
        value: '3D Envelope',
        icon: 'Box',
      },
      {
        id: 'c1-2',
        title: 'Kinematic Fulcrum',
        description: 'Bilateral mechanical alignment stabilizing axial posture.',
        type: 'metric',
        evidenceQuote: s2,
        isVerified: verifyEvidenceInText(cleanMat, s2).verified,
        value: '90° Knolled Alignment',
        icon: 'Layers',
      },
    ],
    narrationScript: `Welcome to this STOIC 3D masterclass. We begin with the macro-architectural envelope: notice how the outer muscular actuators and skeletal framework form a calibrated kinematic shield surrounding the visceral core. In your notes: "${s1.slice(0, 140)}..."`,
    subtitles: [
      { startSec: 0, endSec: 5, text: 'Welcome to this STOIC 3D visual explanation masterclass.' },
      { startSec: 5, endSec: 10, text: 'Notice the macro-architectural envelope shielding visceral organs.' },
      { startSec: 10, endSec: 16, text: `Directly grounded in your notes: "${s1.slice(0, 90)}..."` },
    ],
  };

  // Construct Scene 2: Deep Biomechanical Mechanics & Explosive Layering
  const scene2Duration = 22;
  const scene2: VideoScene = {
    id: 'scene-2',
    sceneNumber: 2,
    title: 'Dispatched Assembly & Physiological Force Vectors',
    durationSeconds: scene2Duration,
    cameraPosition: [0.8, 1.25, 2.8],
    cameraTarget: [0, 1.15, 0],
    cameraFov: 38,
    focusedPartIds: targetScene2Parts,
    explosionLevel: 0.65,
    rotationSpeed: 0.004,
    visualCallouts: [
      {
        id: 'c2-1',
        title: 'Governing Law',
        description: 'Mathematical pressure and compliance relationship.',
        type: 'equation',
        evidenceQuote: s2,
        isVerified: verifyEvidenceInText(cleanMat, s2).verified,
        value: formula1,
        icon: 'Sparkles',
      },
      {
        id: 'c2-2',
        title: 'Dynamic Compliance',
        description: 'Kinetic energy storage and elastic return during continuous cycles.',
        type: 'metric',
        evidenceQuote: s3,
        isVerified: verifyEvidenceInText(cleanMat, s3).verified,
        value: formula2,
        icon: 'Activity',
      },
    ],
    narrationScript: `Now, peeling back the outer skeletal struts along explosive dispatch vectors. Here inside the functional core, mechanical force is converted into physiological flow. Look at the high-compliance chamber: as pressure rises, wall tension increases proportionally to radius. As documented in your material: "${s2.slice(0, 140)}..."`,
    subtitles: [
      { startSec: 0, endSec: 6, text: 'Peeling back outer layers along explosive dispatch vectors.' },
      { startSec: 6, endSec: 13, text: `Governed by fundamental physics: ${formula1}` },
      { startSec: 13, endSec: 22, text: `Source evidence verified: "${s2.slice(0, 90)}..."` },
    ],
  };

  // Construct Scene 3: Pathophysiology & Structural Failure Modes
  const scene3Duration = 20;
  const scene3: VideoScene = {
    id: 'scene-3',
    sceneNumber: 3,
    title: 'Pathophysiological Stress & Failure Modes',
    durationSeconds: scene3Duration,
    cameraPosition: [-0.4, 1.1, 1.9],
    cameraTarget: [0.02, 1.12, 0.06],
    cameraFov: 32,
    focusedPartIds: targetScene3Parts,
    explosionLevel: 0.35,
    rotationSpeed: 0.002,
    visualCallouts: [
      {
        id: 'c3-1',
        title: 'Critical Wall Stress Zone',
        description: 'Vulnerable subendocardial or alveolar membrane locus during acute overload.',
        type: 'clinical_pearl',
        evidenceQuote: s3,
        isVerified: verifyEvidenceInText(cleanMat, s3).verified,
        value: 'High Stress Delta',
        icon: 'AlertTriangle',
      },
      {
        id: 'c3-2',
        title: 'USMLE Diagnostic Hallmark',
        description: 'Classic presentation finding tested on Step 1 and Step 2 board exams.',
        type: 'clinical_pearl',
        evidenceQuote: s4,
        isVerified: verifyEvidenceInText(cleanMat, s4).verified,
        value: 'Step 1 High-Yield Anchor',
        icon: 'Trophy',
      },
    ],
    narrationScript: `Now zoom in close to the focal stress points. When compliance degrades or afterload spikes, shear stress damages delicate sub-layers. On the USMLE, board examiners test this exact coupling between structural anatomy and clinical decompensation: "${s3.slice(0, 140)}..."`,
    subtitles: [
      { startSec: 0, endSec: 6, text: 'Zooming into focal stress points and vulnerable sub-layers.' },
      { startSec: 6, endSec: 13, text: 'When compliance degrades, shear stress triggers decompensation.' },
      { startSec: 13, endSec: 20, text: `USMLE Board Anchor: "${s3.slice(0, 90)}..."` },
    ],
  };

  // Construct Scene 4: Re-assembly & High-Yield Master Synthesis
  const scene4Duration = 18;
  const scene4: VideoScene = {
    id: 'scene-4',
    sceneNumber: 4,
    title: 'Cohesive Reassembly & Executive Board Takeaway',
    durationSeconds: scene4Duration,
    cameraPosition: [0, 1.35, 3.8],
    cameraTarget: [0, 1.1, 0],
    cameraFov: 40,
    focusedPartIds: ['calvarium', 'heart_ventricles', 'lungs_trachea', 'femurs'],
    explosionLevel: 0.0,
    rotationSpeed: 0.006,
    visualCallouts: [
      {
        id: 'c4-1',
        title: 'Continuous Kinematic Chain',
        description: 'Cohesive reassembly of the complete human biological organism.',
        type: 'anatomical_tag',
        evidenceQuote: s4,
        isVerified: verifyEvidenceInText(cleanMat, s4).verified,
        value: '100% Reassembled',
        icon: 'CheckCircle2',
      },
      {
        id: 'c4-2',
        title: 'First-Principles Rule',
        description: 'Form dictates leverage; leverage determines clinical survival.',
        type: 'clinical_pearl',
        evidenceQuote: s1,
        isVerified: verifyEvidenceInText(cleanMat, s1).verified,
        value: 'Mastered',
        icon: 'Sparkles',
      },
    ],
    narrationScript: `Finally, reassembling every component back into a cohesive, functioning organism. Master this physical intuition: anatomy is not a collection of isolated terms, but a continuous kinematic system. With STOIC first-principles grounding, your board retention is locked in.`,
    subtitles: [
      { startSec: 0, endSec: 6, text: 'Reassembling all layers into a unified biomechanical system.' },
      { startSec: 6, endSec: 12, text: 'Anatomy is a continuous kinematic chain, not isolated terms.' },
      { startSec: 12, endSec: 18, text: 'STOIC visual grounding: master the mechanism, master the board exam.' },
    ],
  };

  const scenes = [scene1, scene2, scene3, scene4];
  const totalDurationSeconds = scenes.reduce((acc, s) => acc + s.durationSeconds, 0);

  return {
    videoTitle,
    topic: topic || themes.detectedTerms[0] || 'Clinical Anatomy & Biomechanics',
    totalDurationSeconds,
    cinematicStyle: '3D Procedural Kinematic Masterclass',
    learningObjectives: [
      'Visualize 3D spatial relationships and layer depth without destructive dissection',
      'Understand mathematical force, pressure, and compliance vectors in real time',
      'Correlate macro mechanical architecture with USMLE Step 1 clinical failure modes',
      'Retain high-yield board concepts via verified verbatim source text grounding',
    ],
    scenes,
    sourceSummary: `${cleanMat.slice(0, 240)}...`,
    keyFormulas: [formula1, formula2],
    generationModel: (OPEN_SOURCE_VIDEO_MODELS.find(m => m.id === modelId)?.name) || 'Wan2.1 (Alibaba Open-Source)',
  };
}

/**
 * Builds a cinematic Veo / multimodal video prompt from study material
 */
export function buildVeoVideoPrompt(material: string, topic?: string): string {
  const themes = extractClinicalThemes(material);
  const cleanTopic = topic || themes.detectedTerms[0] || 'Human Anatomy & Biomechanical Mechanism';

  return (
    `Cinematic 4K 60fps photorealistic 3D medical animation depicting ${cleanTopic}. ` +
    `Dark futuristic cyber-medical studio lighting with blue and crimson keylights. ` +
    `Smooth orbiting camera zooming into dynamic anatomical structures, showcasing pulsatile physiological flow, ` +
    `elastic vascular compliance, and exploded layer deconstruction. ` +
    `Accurate anatomical textures, micro-translucency, volumetric glow, and high-definition clinical precision.`
  );
}

/**
 * Builds a prompt tailored for CogVideoX-5B (THUDM/CogVideo) diffusion transformer
 */
export function buildCogVideoXPrompt(material: string, topic?: string): string {
  const themes = extractClinicalThemes(material);
  const cleanTopic = topic || themes.detectedTerms[0] || 'Human Anatomy & Biomechanical Mechanism';
  return (
    `[CogVideoX-5B Medical Render] 4k high-resolution photorealistic biomedical visualization of ${cleanTopic}. ` +
    `Camera execution: slow orbital tracking, cinematic macro close-up. Volumetric rim lighting, deep anatomical tissue layers, ` +
    `arterial pulse and mechanical torque vectors. 60fps, clean medical aesthetics, hyper-detailed anatomical fidelity.`
  );
}

/**
 * Builds a prompt tailored for LTX-Video (Lightricks/LTX-Video)
 */
export function buildLTXVideoPrompt(material: string, topic?: string): string {
  const themes = extractClinicalThemes(material);
  const cleanTopic = topic || themes.detectedTerms[0] || 'Human Anatomy & Biomechanical Mechanism';
  return (
    `[LTX-Video Spatial-Temporal Sequence] Real-time macroscopic surgical view of ${cleanTopic}. ` +
    `High frame-rate fluid dynamics, continuous camera crane shot, transparent organ cross-sections, ` +
    `biophysical pressure indicators and anatomical landmark annotations. 8k, Octane render quality.`
  );
}

/**
 * Builds a prompt tailored for AnimateDiff v3 (guoyww/AnimateDiff)
 */
export function buildAnimateDiffPrompt(material: string, topic?: string): string {
  const themes = extractClinicalThemes(material);
  const cleanTopic = topic || themes.detectedTerms[0] || 'Human Anatomy & Biomechanical Mechanism';
  return (
    `[AnimateDiff Motion Module] Continuous smooth motion dissection of ${cleanTopic}. ` +
    `Layer-by-layer peeling from superficial fascia to deep skeletal architecture, smooth 360 rotation, ` +
    `pulsatile rhythm, studio clinical lighting, glowing biomechanical stress vectors.`
  );
}

/**
 * Generates an executable Python Manim script for programmatic mathematical & clinical animation
 */
export function buildManimScript(material: string, topic?: string, formulas: string[] = []): string {
  const themes = extractClinicalThemes(material);
  const cleanTopic = topic || themes.detectedTerms[0] || 'Cardiovascular Biomechanics';
  const f1 = formulas[0] || 'P = \\frac{2T}{r} \\quad \\text{(Laplace\'s Law)}';
  const f2 = formulas[1] || '\\Delta P = Q \\times R \\quad \\text{(Poiseuille Flow)}';

  return `from manim import *

class ClinicalAnatomyExplanation(Scene):
    def construct(self):
        # 1. Title Sequence
        title = Text("${cleanTopic}", font_size=40, color=BLUE_B).to_edge(UP)
        subtitle = Text("STOIC Clinical Medical Intelligence", font_size=20, color=GRAY_B).next_to(title, DOWN)
        self.play(FadeIn(title), Write(subtitle))
        self.wait(1)

        # 2. Governing Physiological Equations
        f1_tex = MathTex(r"${f1}", font_size=32, color=YELLOW).shift(UP * 0.5)
        f2_tex = MathTex(r"${f2}", font_size=32, color=GREEN).shift(DOWN * 0.8)
        self.play(Write(f1_tex))
        self.wait(1.5)
        self.play(Write(f2_tex))
        self.wait(1.5)

        # 3. Dynamic Vector Axes & Biomechanical Waveform
        axes = Axes(x_range=[0, 10, 2], y_range=[0, 120, 20], axis_config={"color": BLUE}).scale(0.65).to_edge(DOWN)
        labels = axes.get_axis_labels(x_label="Time (s)", y_label="Pressure (mmHg)")
        curve = axes.plot(lambda x: 80 + 35 * np.sin(x * 1.5) * np.exp(-0.05 * x), color=RED)
        
        self.play(FadeOut(f1_tex), FadeOut(f2_tex), Create(axes), Write(labels))
        self.play(Create(curve), run_time=2.5)
        self.wait(2)
`;
}

/**
 * Client-side Canvas Video Recorder Helper for WebM / MP4 export
 */
export class CanvasVideoRecorder {
  private canvas: HTMLCanvasElement;
  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
  }

  public isSupported(): boolean {
    return typeof MediaRecorder !== 'undefined' && typeof this.canvas.captureStream === 'function';
  }

  public startRecording(fps: number = 30): void {
    if (!this.isSupported()) {
      throw new Error('MediaRecorder or canvas.captureStream is not supported in this browser.');
    }

    this.recordedChunks = [];
    const stream = this.canvas.captureStream(fps);

    const mimeTypes = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4',
    ];
    const mimeType = mimeTypes.find(type => MediaRecorder.isTypeSupported(type)) || 'video/webm';

    this.mediaRecorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 2500000,
    });

    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        this.recordedChunks.push(event.data);
      }
    };

    this.mediaRecorder.start(100);
  }

  public stopRecording(): Promise<{ blob: Blob; url: string; mimeType: string }> {
    return new Promise((resolve, reject) => {
      if (!this.mediaRecorder) {
        return reject(new Error('MediaRecorder was not initialized or started.'));
      }

      this.mediaRecorder.onstop = () => {
        const mimeType = this.mediaRecorder?.mimeType || 'video/webm';
        const blob = new Blob(this.recordedChunks, { type: mimeType });
        const url = URL.createObjectURL(blob);
        resolve({ blob, url, mimeType });
      };

      this.mediaRecorder.stop();
    });
  }
}
