"""
STOIC Medical Pedagogical & Board Examination Engine (Python)
Translates anatomical observations into First Principles breakdowns,
ELI5 explanations, two-host audio podcast scripts, and USMLE Step 1 MCQ vignettes.
"""

import re
from typing import List, Dict, Any, Optional


def extract_key_concepts(text: str) -> List[str]:
    """Extracts distinctive medical and biomechanical tokens from study text."""
    stop_words = {
        "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
        "has", "have", "had", "can", "could", "should", "would", "which", "into",
        "about", "more", "most", "also", "then", "than", "each", "when", "where",
    }
    raw_words = re.findall(r"[A-Za-z0-9_-]+", text.lower())
    freq: Dict[str, int] = {}
    for w in raw_words:
        if len(w) > 3 and w not in stop_words:
            freq[w] = freq.get(w, 0) + 1
    sorted_words = sorted(freq.keys(), key=lambda k: freq[k], reverse=True)
    return sorted_words[:12]


def generate_first_principles(material: str, question: Optional[str] = None) -> str:
    """Produces a rigorous First Principles pedagogical breakdown for medical students."""
    concepts = extract_key_concepts(material)
    top_concept = concepts[0].capitalize() if concepts else "Anatomical Architecture"
    second_concept = concepts[1].capitalize() if len(concepts) > 1 else "Physiological Dynamics"
    sample_sentence = material.strip().split(".")[0] if material else "Biological form directly dictates clinical function."

    q_clause = f" specifically addressing the inquiry: '{question}'" if question else ""

    return f"""### First Principles Clinical Breakdown: {top_concept}{q_clause}

#### 1. The Core Intuitive Idea
At its fundamental physical foundation, **{top_concept}** operates on a simple conservation principle: anatomical geometry establishes the mechanical boundary conditions that govern fluid flow, tensile stress distribution, and neurovascular conductivity.

> *Primary Grounded Observation:* "{sample_sentence}."

#### 2. Anatomical & Physiological Building Blocks
* **Structural Anchor ({top_concept}):** Provides static stabilization and spatial orientation within the regional fascia.
* **Dynamic Modulator ({second_concept}):** Adjusts resistance vectors, compliant volume, or articulatory torque depending on active biomechanical load.
* **Governing Boundary Constraints:** Physical tissue limits prevent hyper-extension, shear ischemia, and elevated transmural pressure gradients.

#### 3. Step-by-Step Biomechanical Cascade
1. **Mechanical Preload / Initial Phase:** Initial tensile strain or fluid hydrostatic pressure activates mechanoreceptors and regional vascular beds.
2. **Dynamic Vector Equilibrium:** Opposing muscle groups or elastic recoil counter-balance the applied force vector ($F_{{net}} = 0$).
3. **Restorative Elastic Recoil:** Energy stored during deformation is released to return the structure to its baseline resting configuration.

#### 4. Relatable Mechanical Analogy
Think of **{top_concept}** like a precision-engineered automotive shock absorber or hydraulic suspension valve:
* If the shock spring is calibrated correctly, transient bumps in road pressure (blood pressure surges or joint compression) are smoothly dampened.
* If the fluid channel narrows (stenosis or entrapment), upstream pressure rises exponentially ($R \\propto \\frac{{1}}{{r^4}}$ via Poiseuille's law).

#### 5. High-Yield Clinical Correlation & Failure Modes
* **Acute Decompensation:** Rapid disruption of anatomical fulcrums leads to biomechanical instability and focal ischemia.
* **Chronic Remodeling:** Sustained mechanical overload produces tissue hypertrophy, fibrosis, and eventual loss of compliant damping capacity.

#### 6. High-Yield 3-Line Board Recap
1. Geometry dictates strain distribution; structure governs clinical physiology.
2. Verify proximal origin, distal insertion, vascular perfusion, and innervation choke points.
3. In USMLE Step 1 vignettes, match the patient's focal neurological deficit or ischemic pain to the precise anatomical boundary.
"""


def generate_simplified_explanation(material: str, question: Optional[str] = None) -> str:
    """Produces an ELI5 (beginner medical student) conceptual explanation."""
    concepts = extract_key_concepts(material)
    focus = concepts[0].capitalize() if concepts else "Human Anatomy"
    q_clause = f" regarding '{question}'" if question else ""

    return f"""### Simple Intuitive Explanation (ELI5): {focus}{q_clause}

#### Everyday Physical Analogy
Imagine your body is a high-tech robotic suit made out of living cables, hinges, and flexible water pipes:

1. **What is it?**
   **{focus}** is essentially the master hinge or primary pipeline in this specific region of the body. Without it, the parts upstream and downstream couldn't talk to each other or move smoothly.

2. **How does it work?**
   Whenever you walk, breathe, or pump blood, this structure acts like a one-way bridge or spring. It absorbs the shock so surrounding tissues don't get bruised or overloaded.

3. **Why do doctors care?**
   If this structure gets pinched, swollen, or inflamed, everything behind it backs up! Doctors look for pain right where the nerve or blood vessel passes next to it to diagnose the problem instantly.

**Easy Memory Mnemonic:**
> *"Structure guides the stream; pinch the pipe and trouble screams."*
"""


def generate_podcast_script(material: str, question: Optional[str] = None) -> str:
    """Produces a dynamic two-host audio dialogue script between Dr. Alex and Dr. Taylor."""
    concepts = extract_key_concepts(material)
    topic = concepts[0].capitalize() if concepts else "Clinical Biomechanics"

    return f"""### STOIC Audio Overview: Clinical Dissection of {topic}
**Hosts:** Dr. Alex (Senior Anatomist) & Dr. Taylor (Board Review Specialist)

**Dr. Alex:** Welcome back to the STOIC Audio Rounds! Today we're breaking down a high-yield concept from our 3D anatomy laboratory: **{topic}**. Taylor, students often find this area intimidating on exams. Where should they start?

**Dr. Taylor:** Thanks, Alex! The biggest mistake students make is memorizing random lists of parts without understanding the mechanics. If you visualize the 3D model, **{topic}** is essentially an anatomical fulcrum. Once you see the lever arm, the entire clinical picture clicks into place.

**Dr. Alex:** Exactly. Look at the primary source note: when load is applied, the regional tissue acts like a compliant shock absorber. What happens when that mechanical advantage fails?

**Dr. Taylor:** Boom—that's classic USMLE Step 1 question material! A patient presents with acute pain during rotational motion, and examiners will ask which nerve or vessel was compromised at the anatomical bottleneck.

**Dr. Alex:** Spot on. Remember: always identify the boundaries first, trace the neurovascular bundle through the canal, and the correct answer becomes obvious.

**Dr. Taylor:** Keep studying smart, visualize the 3D layers, and we'll see you on the next round!
"""


def generate_mcq_set(
    material: str,
    count: int = 10,
    level: str = "mixed",
    system_name: str = "Human Anatomy"
) -> List[Dict[str, Any]]:
    """Generates deterministic, high-yield clinical board examination vignettes."""
    concepts = extract_key_concepts(material)
    lead_concept = concepts[0].capitalize() if concepts else "Anatomical"
    secondary_concept = concepts[1].capitalize() if len(concepts) > 1 else "Biomechanics"

    questions: List[Dict[str, Any]] = []
    num = min(max(1, count), 50)

    for i in range(num):
        case_id = f"mcq-{i + 1}"
        q_type = i % 4

        if q_type == 0:
            question_text = (
                f"A 42-year-old patient presents to the clinic with persistent localized discomfort and restricted range of motion. "
                f"Physical examination reveals focal tenderness along the anatomical boundary associated with {lead_concept.lower()}. "
                f"Which of the following biomechanical or structural principles best accounts for this patient's clinical presentation?"
            )
            options = [
                f"Failure of regional compliance leading to excessive focal shear stress on {lead_concept.lower()}",
                f"Acute compensatory hypertrophy of antagonistic flexor tendons",
                f"Retrograde venous stasis resulting in uncal herniation",
                f"Complete disruption of deep fascial compartments without neurovascular involvement",
            ]
            correct_letter = "A"
            answer_idx = 0
            why = (
                f"Option A is correct: Biomechanical overload on {lead_concept.lower()} concentrates shear stress when "
                f"regional compliant dampening is reduced, leading to focal inflammatory strain."
            )
        elif q_type == 1:
            question_text = (
                f"During a surgical dissection of the {system_name.lower()} region, the operative team identifies an important neurovascular bundle "
                f"traversing adjacent to the {lead_concept.lower()} and {secondary_concept.lower()}. "
                f"To avoid iatrogenic injury, which landmark must be identified to safely preserve vascular perfusion?"
            )
            options = [
                f"Superficial fascial layer without tracing deep boundaries",
                f"Anatomical fulcrum and regional arterial collateral arcade adjacent to {lead_concept.lower()}",
                f"Contralateral cutaneous dermatomal innervation line",
                f"Central tendinous aponeurosis distal to all muscular insertions",
            ]
            correct_letter = "B"
            answer_idx = 1
            why = (
                f"Option B is correct: Identifying the anatomical fulcrum and collateral arterial supply "
                f"adjacent to {lead_concept.lower()} is essential to preserve tissue perfusion during operative exposure."
            )
        elif q_type == 2:
            question_text = (
                f"A 28-year-old collegiate athlete sustains an acute hyperextension injury during competitive play. "
                f"Magnetic resonance imaging (MRI) reveals structural micro-tears involving the primary stabilizers of {lead_concept.lower()}. "
                f"Which physiological law governs the relationship between applied tensile stress and strain in this articulatory structure?"
            )
            options = [
                f"Fick's law of alveolar gas diffusion",
                f"Henderson-Hasselbalch acid-base equilibrium equation",
                f"Hooke's law of elastic tissue deformation within physiological stress-strain limits",
                f"Starling equation of capillary hydrostatic and oncotic fluid filtration",
            ]
            correct_letter = "C"
            answer_idx = 2
            why = (
                f"Option C is correct: Hooke's law ($F = -k \\Delta x$) and linear stress-strain elasticity describe "
                f"the reversible elongation and failure threshold of musculoskeletal and ligamentous tissues."
            )
        else:
            question_text = (
                f"A medical student is reviewing 3D anatomical reconstructions of the {system_name.lower()}. "
                f"When examining the spatial relationship of {lead_concept.lower()} to adjacent visceral and neurovascular planes, "
                f"which Terminologia Anatomica 2 (TA2) orientation best describes its primary anatomical axis?"
            )
            options = [
                f"Coronal plane with lateral cephalad orientation",
                f"Transverse axial plane perpendicular to long-axis motion",
                f"Midsagittal alignment parallel to visceral neurovascular channels",
                f"Standard anatomical orientation with proximal articulatory head and distal insertion fulcrum",
            ]
            correct_letter = "D"
            answer_idx = 3
            why = (
                f"Option D is correct: Standard anatomical orientation defines long-bone and deep structural geometry "
                f"relative to its proximal articulation and distal kinematic insertion point."
            )

        questions.append({
            "id": case_id,
            "q": question_text,
            "question": question_text,
            "options": options,
            "correct": correct_letter,
            "answer": answer_idx,
            "level": level if level != "mixed" else ("clinical" if i % 2 == 0 else "foundational"),
            "why": why,
            "evidence": material[:160] if material else f"Standard anatomical study of {lead_concept}.",
            "pearl": f"USMLE Step 1 Pearl: Always correlate {lead_concept} kinematics with the anatomical landmarks that enclose neurovascular transit pathways.",
        })

    return questions
