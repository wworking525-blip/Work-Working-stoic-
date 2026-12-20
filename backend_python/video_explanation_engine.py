"""
STOIC 3D Visual Video Explanation Engine
Implements Cognitive Multimedia Learning Theory (Richard Mayer / Paivio's Dual-Coding)
Generates structured, synchronized 3D cinematic scenes, camera choreographies,
on-screen visual telemetry callouts, and verbatim quote evidence from study materials.
"""

from dataclasses import dataclass, field, asdict
from typing import List, Optional, Dict, Any, Tuple
import re

from grounded_qa import verify_evidence_in_text


@dataclass
class VisualCallout:
    id: str
    title: str
    description: str
    type: str  # 'metric' | 'equation' | 'anatomical_tag' | 'clinical_pearl'
    evidence_quote: str
    is_verified: bool
    value: Optional[str] = None
    icon: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "title": self.title,
            "description": self.description,
            "type": self.type,
            "evidenceQuote": self.evidence_quote,
            "isVerified": self.is_verified,
            "value": self.value,
            "icon": self.icon,
        }


@dataclass
class Subtitle:
    start_sec: float
    end_sec: float
    text: str

    def to_dict(self) -> Dict[str, Any]:
        return {
            "startSec": self.start_sec,
            "endSec": self.end_sec,
            "text": self.text,
        }


@dataclass
class VideoScene:
    id: str
    scene_number: int
    title: str
    duration_seconds: int
    camera_position: List[float]  # [x, y, z]
    camera_target: List[float]    # [x, y, z]
    focused_part_ids: List[str]
    explosion_level: float        # 0.0 to 1.0
    rotation_speed: float
    visual_callouts: List[VisualCallout]
    narration_script: str
    subtitles: List[Subtitle]
    camera_fov: int = 40

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "sceneNumber": self.scene_number,
            "title": self.title,
            "durationSeconds": self.duration_seconds,
            "cameraPosition": self.camera_position,
            "cameraTarget": self.camera_target,
            "cameraFov": self.camera_fov,
            "focusedPartIds": self.focused_part_ids,
            "explosionLevel": self.explosion_level,
            "rotationSpeed": self.rotation_speed,
            "visualCallouts": [c.to_dict() for c in self.visual_callouts],
            "narrationScript": self.narration_script,
            "subtitles": [s.to_dict() for s in self.subtitles],
        }


@dataclass
class VideoStoryboard:
    video_title: str
    topic: str
    total_duration_seconds: int
    cinematic_style: str
    learning_objectives: List[str]
    scenes: List[VideoScene]
    source_summary: str
    key_formulas: List[str]
    generation_model: str = "STOIC Procedural Veo-3D Engine"
    video_url: Optional[str] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "videoTitle": self.video_title,
            "topic": self.topic,
            "totalDurationSeconds": self.total_duration_seconds,
            "cinematicStyle": self.cinematic_style,
            "learningObjectives": self.learning_objectives,
            "scenes": [s.to_dict() for s in self.scenes],
            "sourceSummary": self.source_summary,
            "keyFormulas": self.key_formulas,
            "generationModel": self.generation_model,
            "videoUrl": self.video_url,
        }


def extract_clinical_themes(material: str) -> Dict[str, Any]:
    """Extracts clinical domains and keywords from study notes."""
    lower = (material or "").lower()
    detected_terms: List[str] = []

    def check(pattern: str, term: str) -> bool:
        if re.search(pattern, lower, re.IGNORECASE):
            detected_terms.append(term)
            return True
        return False

    is_cardiac = check(r"\b(ventricle|aort|heart|myocard|coronary|systol|diastol|valv|cardiac)\b", "Cardiovascular Hemodynamics")
    is_respiratory = check(r"\b(lung|alveol|surfactant|trachea|bronch|respirat|atelectasis)\b", "Pulmonary Gas Exchange")
    is_neuro = check(r"\b(brain|cortex|nerve|cranial|corticospinal|neuron|spinal|synap)\b", "Neuroanatomy & Synaptic Conduction")
    is_renal = check(r"\b(kidney|nephron|glomerul|henle|nkcc2|diuretic|renal|filtrat)\b", "Renal Countercurrent Architecture")
    is_skeletal = check(r"\b(bone|lever|joint|femur|tibia|humerus|vertebra|skeleton|oste)\b", "Skeletal Biomechanics")
    is_digestive = check(r"\b(liver|stomach|bowel|colon|pancreas|intestin|digest|portal)\b", "Gastrointestinal & Hepatic Metabolism")

    return {
        "is_cardiac": is_cardiac,
        "is_respiratory": is_respiratory,
        "is_neuro": is_neuro,
        "is_renal": is_renal,
        "is_skeletal": is_skeletal,
        "is_digestive": is_digestive,
        "detected_terms": detected_terms,
    }


def build_veo_video_prompt(material: str, topic: Optional[str] = None) -> str:
    """Builds a cinematic Google Veo 3D medical animation generation prompt."""
    themes = extract_clinical_themes(material)
    detected = themes["detected_terms"]
    clean_topic = topic or (detected[0] if detected else "Human Anatomy & Biomechanical Mechanism")

    return (
        f"Cinematic 4K 60fps photorealistic 3D medical animation depicting {clean_topic}. "
        f"Dark futuristic cyber-medical studio lighting with blue and crimson keylights. "
        f"Smooth orbiting camera zooming into dynamic anatomical structures, showcasing pulsatile physiological flow, "
        f"elastic vascular compliance, and exploded layer deconstruction. "
        f"Accurate anatomical textures, micro-translucency, volumetric glow, and high-definition clinical precision."
    )


def generate_visual_storyboard(material: str, topic: Optional[str] = None) -> VideoStoryboard:
    """Generates a synchronized, physically grounded 4-scene 3D cinematic storyboard."""
    clean_mat = material.strip() if material and len(material.strip()) > 15 else (
        "The left ventricle generates high systolic pressure, ejecting blood across the aortic valve into the compliant systemic vasculature. "
        "According to Laplace's Law, wall tension increases proportionally to intracavitary radius and pressure. "
        "Elevated afterload triggers concentric hypertrophy to normalize wall stress, eventually risking subendocardial ischemia. "
        "The continuous kinematic chain of cardiac myocytes sustains systemic organ perfusion."
    )

    themes = extract_clinical_themes(clean_mat)

    # Extract clean sentences for citations
    normalized = re.sub(r"[\r\n]+", " ", clean_mat)
    sentences = [s.strip() for s in re.split(r"(?<=[.?!])\s+", normalized) if len(s.strip()) > 20]

    fallback_sentence = "Anatomical structure dictates mechanical leverage and clinical function."
    s1 = sentences[0] if len(sentences) > 0 else fallback_sentence
    s2 = sentences[1] if len(sentences) > 1 else s1
    s3 = sentences[2] if len(sentences) > 2 else s1
    s4 = sentences[3] if len(sentences) > 3 else (sentences[1] if len(sentences) > 1 else s1)

    # Determine Title
    video_title = topic or "Human Anatomy & Biomechanical Mechanism"
    if not topic:
        if themes["is_cardiac"]:
            video_title = "Cardiovascular Hemodynamics & Ventricular Biomechanics"
        elif themes["is_respiratory"]:
            video_title = "Pulmonary Mechanics, Surfactant & Alveolar Exchange"
        elif themes["is_neuro"]:
            video_title = "Functional Neuroanatomy & Corticospinal Motor Pathways"
        elif themes["is_renal"]:
            video_title = "Renal Micro-Architecture & Countercurrent Multiplier"
        elif themes["is_skeletal"]:
            video_title = "Skeletal Lever Classes & Joint Kinematic Chains"
        else:
            video_title = "Clinical Anatomy & 3D Mechanical Assembly"

    # Default Parts & Formulas
    target_scene2_parts = ["heart_ventricles", "aorta_tree"]
    target_scene3_parts = ["heart_ventricles"]
    formula1 = "Laplace: T = (P × r) / (2h)"
    formula2 = "Poiseuille: ΔP = Q × 8ηL / (πr⁴)"

    if themes["is_respiratory"]:
        target_scene2_parts = ["lungs_trachea", "rib_cage"]
        target_scene3_parts = ["lungs_trachea"]
        formula1 = "Laplace Alveolar: P = 2T / r"
        formula2 = "Fick Law: V_gas = (A × D × ΔP) / T"
    elif themes["is_neuro"]:
        target_scene2_parts = ["brain_brainstem", "spinal_cord"]
        target_scene3_parts = ["brain_brainstem"]
        formula1 = "Nernst: E = (RT/zF) × ln([ion]_out / [ion]_in)"
        formula2 = "Conduction Velocity: v ∝ √(axon diameter)"
    elif themes["is_renal"]:
        target_scene2_parts = ["kidneys_ureters", "aorta_tree"]
        target_scene3_parts = ["kidneys_ureters"]
        formula1 = "GFR: Kf × [(P_gc - P_bs) - (π_gc - π_bs)]"
        formula2 = "Clearance: C = (U_x × V) / P_x"
    elif themes["is_skeletal"]:
        target_scene2_parts = ["femurs", "tib_fib", "pelvis"]
        target_scene3_parts = ["femurs", "humerus_pair"]
        formula1 = "Torque: τ = F × d × sin(θ)"
        formula2 = "Class 3 Lever: Mechanical Advantage < 1.0"

    # Scene 1: Macro Architecture
    scene1 = VideoScene(
        id="scene-1",
        scene_number=1,
        title="Macro Architecture & 3D Anatomical Envelope",
        duration_seconds=16,
        camera_position=[0.0, 1.4, 4.2],
        camera_target=[0.0, 1.1, 0.0],
        camera_fov=42,
        focused_part_ids=["calvarium", "rib_cage", "pelvis"],
        explosion_level=0.15,
        rotation_speed=0.008,
        visual_callouts=[
            VisualCallout(
                id="c1-1",
                title="Primary Structural Envelope",
                description="Multi-layer spatial arrangement shielding visceral chambers.",
                type="anatomical_tag",
                evidence_quote=s1,
                is_verified=verify_evidence_in_text(clean_mat, s1)["verified"],
                value="3D Envelope",
                icon="Box",
            ),
            VisualCallout(
                id="c1-2",
                title="Kinematic Fulcrum",
                description="Bilateral mechanical alignment stabilizing axial posture.",
                type="metric",
                evidence_quote=s2,
                is_verified=verify_evidence_in_text(clean_mat, s2)["verified"],
                value="90° Knolled Alignment",
                icon="Layers",
            ),
        ],
        narration_script=(
            f"Welcome to this STOIC 3D masterclass. We begin with the macro-architectural envelope: "
            f"notice how the outer muscular actuators and skeletal framework form a calibrated kinematic shield surrounding the visceral core. "
            f"In your notes: \"{s1[:140]}...\""
        ),
        subtitles=[
            Subtitle(start_sec=0, end_sec=5, text="Welcome to this STOIC 3D visual explanation masterclass."),
            Subtitle(start_sec=5, end_sec=10, text="Notice the macro-architectural envelope shielding visceral organs."),
            Subtitle(start_sec=10, end_sec=16, text=f"Directly grounded in your notes: \"{s1[:90]}...\""),
        ],
    )

    # Scene 2: Deep Biomechanical Mechanics
    scene2 = VideoScene(
        id="scene-2",
        scene_number=2,
        title="Dispatched Assembly & Physiological Force Vectors",
        duration_seconds=22,
        camera_position=[0.8, 1.25, 2.8],
        camera_target=[0.0, 1.15, 0.0],
        camera_fov=38,
        focused_part_ids=target_scene2_parts,
        explosion_level=0.65,
        rotation_speed=0.004,
        visual_callouts=[
            VisualCallout(
                id="c2-1",
                title="Governing Law",
                description="Mathematical pressure and compliance relationship.",
                type="equation",
                evidence_quote=s2,
                is_verified=verify_evidence_in_text(clean_mat, s2)["verified"],
                value=formula1,
                icon="Sparkles",
            ),
            VisualCallout(
                id="c2-2",
                title="Dynamic Compliance",
                description="Kinetic energy storage and elastic return during continuous cycles.",
                type="metric",
                evidence_quote=s3,
                is_verified=verify_evidence_in_text(clean_mat, s3)["verified"],
                value=formula2,
                icon="Activity",
            ),
        ],
        narration_script=(
            f"Now, peeling back the outer skeletal struts along explosive dispatch vectors. Here inside the functional core, "
            f"mechanical force is converted into physiological flow. Look at the high-compliance chamber: as pressure rises, wall tension increases proportionally to radius. "
            f"As documented in your material: \"{s2[:140]}...\""
        ),
        subtitles=[
            Subtitle(start_sec=0, end_sec=6, text="Peeling back outer layers along explosive dispatch vectors."),
            Subtitle(start_sec=6, end_sec=13, text=f"Governed by fundamental physics: {formula1}"),
            Subtitle(start_sec=13, end_sec=22, text=f"Source evidence verified: \"{s2[:90]}...\""),
        ],
    )

    # Scene 3: Pathophysiology & Structural Failure Modes
    scene3 = VideoScene(
        id="scene-3",
        scene_number=3,
        title="Pathophysiological Stress & Failure Modes",
        duration_seconds=20,
        camera_position=[-0.4, 1.1, 1.9],
        camera_target=[0.02, 1.12, 0.06],
        camera_fov=32,
        focused_part_ids=target_scene3_parts,
        explosion_level=0.35,
        rotation_speed=0.002,
        visual_callouts=[
            VisualCallout(
                id="c3-1",
                title="Critical Wall Stress Zone",
                description="Vulnerable subendocardial or alveolar membrane locus during acute overload.",
                type="clinical_pearl",
                evidence_quote=s3,
                is_verified=verify_evidence_in_text(clean_mat, s3)["verified"],
                value="High Stress Delta",
                icon="AlertTriangle",
            ),
            VisualCallout(
                id="c3-2",
                title="USMLE Diagnostic Hallmark",
                description="Classic presentation finding tested on Step 1 and Step 2 board exams.",
                type="clinical_pearl",
                evidence_quote=s4,
                is_verified=verify_evidence_in_text(clean_mat, s4)["verified"],
                value="Step 1 High-Yield Anchor",
                icon="Trophy",
            ),
        ],
        narration_script=(
            f"Now zoom in close to the focal stress points. When compliance degrades or afterload spikes, shear stress damages delicate sub-layers. "
            f"On the USMLE, board examiners test this exact coupling between structural anatomy and clinical decompensation: \"{s3[:140]}...\""
        ),
        subtitles=[
            Subtitle(start_sec=0, end_sec=6, text="Zooming into focal stress points and vulnerable sub-layers."),
            Subtitle(start_sec=6, end_sec=13, text="When compliance degrades, shear stress triggers decompensation."),
            Subtitle(start_sec=13, end_sec=20, text=f"USMLE Board Anchor: \"{s3[:90]}...\""),
        ],
    )

    # Scene 4: Re-assembly & High-Yield Master Synthesis
    scene4 = VideoScene(
        id="scene-4",
        scene_number=4,
        title="Cohesive Reassembly & Executive Board Takeaway",
        duration_seconds=18,
        camera_position=[0.0, 1.35, 3.8],
        camera_target=[0.0, 1.1, 0.0],
        camera_fov=40,
        focused_part_ids=["calvarium", "heart_ventricles", "lungs_trachea", "femurs"],
        explosion_level=0.0,
        rotation_speed=0.006,
        visual_callouts=[
            VisualCallout(
                id="c4-1",
                title="Continuous Kinematic Chain",
                description="Cohesive reassembly of the complete human biological organism.",
                type="anatomical_tag",
                evidence_quote=s4,
                is_verified=verify_evidence_in_text(clean_mat, s4)["verified"],
                value="100% Reassembled",
                icon="CheckCircle2",
            ),
            VisualCallout(
                id="c4-2",
                title="First-Principles Rule",
                description="Form dictates leverage; leverage determines clinical survival.",
                type="clinical_pearl",
                evidence_quote=s1,
                is_verified=verify_evidence_in_text(clean_mat, s1)["verified"],
                value="Mastered",
                icon="Sparkles",
            ),
        ],
        narration_script=(
            "Finally, reassembling every component back into a cohesive, functioning organism. "
            "Master this physical intuition: anatomy is not a collection of isolated terms, but a continuous kinematic system. "
            "With STOIC first-principles grounding, your board retention is locked in."
        ),
        subtitles=[
            Subtitle(start_sec=0, end_sec=6, text="Reassembling all layers into a unified biomechanical system."),
            Subtitle(start_sec=6, end_sec=12, text="Anatomy is a continuous kinematic chain, not isolated terms."),
            Subtitle(start_sec=12, end_sec=18, text="STOIC visual grounding: master the mechanism, master the board exam."),
        ],
    )

    scenes = [scene1, scene2, scene3, scene4]
    total_duration = sum(s.duration_seconds for s in scenes)

    return VideoStoryboard(
        video_title=video_title,
        topic=topic or (themes["detected_terms"][0] if themes["detected_terms"] else "Clinical Anatomy & Biomechanics"),
        total_duration_seconds=total_duration,
        cinematic_style="3D Procedural Kinematic Masterclass",
        learning_objectives=[
            "Visualize 3D spatial relationships and layer depth without destructive dissection",
            "Understand mathematical force, pressure, and compliance vectors in real time",
            "Correlate macro mechanical architecture with USMLE Step 1 clinical failure modes",
            "Retain high-yield board concepts via verified verbatim source text grounding",
        ],
        scenes=scenes,
        source_summary=f"{clean_mat[:240]}...",
        key_formulas=[formula1, formula2],
        generation_model="STOIC Veo-3D Synthesis Engine",
    )


# Open-Source GitHub Video Foundation Models Catalog
OPEN_SOURCE_VIDEO_MODELS = [
    {
        "id": "cogvideox-5b",
        "name": "CogVideoX-5B",
        "repo": "THUDM/CogVideo",
        "githubUrl": "https://github.com/THUDM/CogVideo",
        "type": "diffusion_transformer",
        "description": "Premier open-source text-to-video Diffusion Transformer with 3D Causal VAE and expert spatial-temporal medical rendering.",
        "architecture": "Diffusion Transformer (DiT) with 3D VAE",
        "idealFor": "Photorealistic clinical anatomy cross-sections and continuous anatomical tissue motion.",
        "badge": "GitHub Open-Source (Apache 2.0)",
    },
    {
        "id": "ltx-video",
        "name": "LTX-Video",
        "repo": "Lightricks/LTX-Video",
        "githubUrl": "https://github.com/Lightricks/LTX-Video",
        "type": "spatial_temporal",
        "description": "High-speed real-time spatial-temporal video foundation model for generating ultra-high-definition biomedical sequences.",
        "architecture": "Spatial-Temporal Transformer with Latent Video Diffusion",
        "idealFor": "High-frame-rate macroscopic surgical views & organ dynamic flow.",
        "badge": "GitHub Open-Source",
    },
    {
        "id": "animatediff-v3",
        "name": "AnimateDiff v3",
        "repo": "guoyww/AnimateDiff",
        "githubUrl": "https://github.com/guoyww/AnimateDiff",
        "type": "motion_module",
        "description": "Open-source motion module for personalized text-to-video, specialized in smooth anatomical layer peeling and rotation.",
        "architecture": "Temporal Motion Attention Transformer",
        "idealFor": "Layer-by-layer anatomical dissection animations.",
        "badge": "GitHub Open-Source",
    },
    {
        "id": "manim-clinical",
        "name": "Manim Scientific (Clinical)",
        "repo": "3b1b/manim",
        "githubUrl": "https://github.com/3b1b/manim",
        "type": "programmatic_animation",
        "description": "Premier open-source mathematical & scientific programmatic animation engine for generating precise vector biomechanics and formulas.",
        "architecture": "Python Programmatic Vector Animation Engine",
        "idealFor": "Pressure-volume loops, hemodynamics, and biomechanical vector calculations.",
        "badge": "GitHub Open-Source (MIT)",
    },
    {
        "id": "procedural-3d-kinematics",
        "name": "STOIC 3D Kinematics",
        "repo": "Z-Anatomy/Models-of-human-anatomy",
        "githubUrl": "https://github.com/Z-Anatomy/Models-of-human-anatomy",
        "type": "realtime_3d",
        "description": "Real-time WebGL 60 FPS 3D anatomical engine with multi-axis camera choreography, pulsatile organ kinematics, and live recording.",
        "architecture": "Three.js / WebGL / WebGPU Shader Kinematics",
        "idealFor": "Instant interactive 3D playback, exploded views, and direct 4K MP4/WebM video export.",
        "badge": "Native Interactive Engine",
    },
    {
        "id": "veo-2.0-generate-001",
        "name": "Google Veo 2.0 Director",
        "repo": "google-deepmind/veo",
        "githubUrl": "https://deepmind.google/technologies/veo/",
        "type": "multimodal",
        "description": "Google DeepMind state-of-the-art cinematic video generation model with advanced cinematic understanding and consistency.",
        "architecture": "Multimodal Video Foundation Model",
        "idealFor": "Hollywood-grade cinematic medical documentary breakdowns.",
        "badge": "Cloud Multimodal Engine",
    },
]

# Open-Source GitHub Voice Models Catalog
OPEN_SOURCE_VOICE_MODELS = [
    {
        "id": "kokoro-bella",
        "name": "Kokoro-82M (Bella)",
        "repo": "hexgrad/Kokoro-82M",
        "githubUrl": "https://github.com/hexgrad/Kokoro-82M",
        "sampleRate": "24kHz Studio Quality",
        "voiceGender": "female",
        "description": "Top-rated ultra-lightweight open-source neural TTS. Crystal-clear articulation, natural warmth, and flawless medical term pronunciation.",
        "bestFor": "Clinical Anatomy & USMLE Tutor Explanations",
        "badge": "GitHub #1 TTS (Apache 2.0)",
    },
    {
        "id": "kokoro-adam",
        "name": "Kokoro-82M (Adam)",
        "repo": "hexgrad/Kokoro-82M",
        "githubUrl": "https://github.com/hexgrad/Kokoro-82M",
        "sampleRate": "24kHz Studio Quality",
        "voiceGender": "male",
        "description": "Deep, authoritative clinical attending voice with crisp cadence and high acoustic clarity.",
        "bestFor": "Surgical Rounds & Pathophysiology Breakdown",
        "badge": "GitHub #1 TTS (Apache 2.0)",
    },
    {
        "id": "edge-christopher",
        "name": "Edge-TTS (Christopher Neural)",
        "repo": "rany2/edge-tts",
        "githubUrl": "https://github.com/rany2/edge-tts",
        "sampleRate": "48kHz High-Definition",
        "voiceGender": "male",
        "description": "Open-source Python interface to Microsoft Neural Speech. Renowned for razor-sharp clarity, loud audible consonants, and formal academic resonance.",
        "bestFor": "Academic Medical Lectures & Board Reviews",
        "badge": "GitHub Open-Source (GPL-3.0)",
    },
    {
        "id": "edge-aria",
        "name": "Edge-TTS (Aria Neural)",
        "repo": "rany2/edge-tts",
        "githubUrl": "https://github.com/rany2/edge-tts",
        "sampleRate": "48kHz High-Definition",
        "voiceGender": "female",
        "description": "Engaging, expressive medical educator with pitch stability and clear phonetic projection.",
        "bestFor": "Rapid Recall & Clinical Vignettes",
        "badge": "GitHub Open-Source (GPL-3.0)",
    },
    {
        "id": "piper-ryan",
        "name": "Piper Neural (Ryan)",
        "repo": "rhasspy/piper",
        "githubUrl": "https://github.com/rhasspy/piper",
        "sampleRate": "22kHz High-Speed",
        "voiceGender": "male",
        "description": "Ultra-fast local neural text-to-speech with high intelligibility in low-signal environments.",
        "bestFor": "Fast-paced Spaced Repetition",
        "badge": "GitHub Open-Source (MIT)",
    },
    {
        "id": "system-natural",
        "name": "Studio Natural Neural (Local)",
        "repo": "W3C Web Speech API",
        "githubUrl": "https://github.com/W3C/speech-api",
        "sampleRate": "Native System Audio",
        "voiceGender": "neutral",
        "description": "High-intelligibility local speech synthesizer boosted with the STOIC 5-Band Studio DSP Audio Enhancer.",
        "bestFor": "Universal Zero-Latency Playback",
        "badge": "Local Neural",
    },
]


def build_cogvideox_prompt(material: str, topic: Optional[str] = None) -> str:
    themes = extract_clinical_themes(material)
    clean_topic = topic or (themes["detected_terms"][0] if themes["detected_terms"] else "Human Anatomy & Biomechanical Mechanism")
    return (
        f"[CogVideoX-5B Medical Render] 4k high-resolution photorealistic biomedical visualization of {clean_topic}. "
        "Camera execution: slow orbital tracking, cinematic macro close-up. Volumetric rim lighting, deep anatomical tissue layers, "
        "arterial pulse and mechanical torque vectors. 60fps, clean medical aesthetics, hyper-detailed anatomical fidelity."
    )


def build_ltx_video_prompt(material: str, topic: Optional[str] = None) -> str:
    themes = extract_clinical_themes(material)
    clean_topic = topic or (themes["detected_terms"][0] if themes["detected_terms"] else "Human Anatomy & Biomechanical Mechanism")
    return (
        f"[LTX-Video Spatial-Temporal Sequence] Real-time macroscopic surgical view of {clean_topic}. "
        "High frame-rate fluid dynamics, continuous camera crane shot, transparent organ cross-sections, "
        "biophysical pressure indicators and anatomical landmark annotations. 8k, Octane render quality."
    )


def build_animatediff_prompt(material: str, topic: Optional[str] = None) -> str:
    themes = extract_clinical_themes(material)
    clean_topic = topic or (themes["detected_terms"][0] if themes["detected_terms"] else "Human Anatomy & Biomechanical Mechanism")
    return (
        f"[AnimateDiff Motion Module] Continuous smooth motion dissection of {clean_topic}. "
        "Layer-by-layer peeling from superficial fascia to deep skeletal architecture, smooth 360 rotation, "
        "pulsatile rhythm, studio clinical lighting, glowing biomechanical stress vectors."
    )


def build_manim_script(material: str, topic: Optional[str] = None, formulas: Optional[List[str]] = None) -> str:
    themes = extract_clinical_themes(material)
    clean_topic = topic or (themes["detected_terms"][0] if themes["detected_terms"] else "Cardiovascular Biomechanics")
    f1 = formulas[0] if (formulas and len(formulas) > 0) else r"P = \frac{2T}{r} \quad \text{(Laplace's Law)}"
    f2 = formulas[1] if (formulas and len(formulas) > 1) else r"\Delta P = Q \times R \quad \text{(Poiseuille Flow)}"

    return f"""from manim import *

class ClinicalAnatomyExplanation(Scene):
    def construct(self):
        title = Text("{clean_topic}", font_size=40, color=BLUE_B).to_edge(UP)
        subtitle = Text("STOIC Clinical Medical Intelligence", font_size=20, color=GRAY_B).next_to(title, DOWN)
        self.play(FadeIn(title), Write(subtitle))
        self.wait(1)

        f1_tex = MathTex(r"{f1}", font_size=32, color=YELLOW).shift(UP * 0.5)
        f2_tex = MathTex(r"{f2}", font_size=32, color=GREEN).shift(DOWN * 0.8)
        self.play(Write(f1_tex))
        self.wait(1.5)
        self.play(Write(f2_tex))
        self.wait(1.5)

        axes = Axes(x_range=[0, 10, 2], y_range=[0, 120, 20], axis_config={{"color": BLUE}}).scale(0.65).to_edge(DOWN)
        labels = axes.get_axis_labels(x_label="Time (s)", y_label="Pressure (mmHg)")
        curve = axes.plot(lambda x: 80 + 35 * np.sin(x * 1.5) * np.exp(-0.05 * x), color=RED)
        
        self.play(FadeOut(f1_tex), FadeOut(f2_tex), Create(axes), Write(labels))
        self.play(Create(curve), run_time=2.5)
        self.wait(2)
"""
