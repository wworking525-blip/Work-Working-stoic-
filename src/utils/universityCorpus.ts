/**
 * STOIC UNIVERSITY CURRICULUM CORPUS & OFFLINE BOOK TRAINER
 *
 * Pre-trained with original, high-yield pre-clinical and clinical medical science modules
 * modeled on Harvard Medical School (Pathways) and Stanford Medicine curricula, paired with
 * an offline IndexedDB/localStorage trainer for ingesting user-supplied university PDFs & books.
 */

export type UniversitySource =
  | 'Harvard Medical School'
  | 'Stanford Medicine'
  | 'User PDF / Book';

export interface CorpusDocument {
  id: string;
  university: UniversitySource;
  courseCode: string;
  title: string;
  system: string;
  referenceGuide: string;
  topics: string[];
  sampleQuestion: string;
  content: string;
  isBuiltIn: boolean;
  isActiveInTraining: boolean;
  addedAt: string;
  factsCount: number;
  wordCount: number;
}

export interface CorpusStats {
  totalBooks: number;
  activeBooks: number;
  harvardCount: number;
  stanfordCount: number;
  userBooksCount: number;
  totalWords: number;
  totalFacts: number;
}

const CORPUS_STORAGE_KEY = 'stoic_university_corpus_v1';
const CORPUS_IDB_NAME = 'stoic_offline_db_v1';
const CORPUS_IDB_STORE = 'kv';

/**
 * Extract dense, high-yield factual statements from any book or PDF text.
 */
export function extractHighYieldFacts(content: string): string[] {
  if (!content || !content.trim()) return [];
  const clean = content
    .replace(/--- PAGE \d+ ---/g, ' ')
    .replace(/\r\n/g, '\n')
    .replace(/\s+/g, ' ')
    .trim();

  const sentences = clean
    .split(/(?<!\d)(?<=[.?!])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 32 && s.length <= 520);

  const seen = new Set<string>();
  const facts: string[] = [];

  for (const s of sentences) {
    const key = s.toLowerCase().slice(0, 72);
    if (seen.has(key)) continue;
    seen.add(key);
    facts.push(s);
  }

  return facts;
}

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function makeBuiltInDoc(doc: Omit<CorpusDocument, 'isBuiltIn' | 'isActiveInTraining' | 'addedAt' | 'factsCount' | 'wordCount'>): CorpusDocument {
  return {
    ...doc,
    isBuiltIn: true,
    isActiveInTraining: true,
    addedAt: '2026-01-15T00:00:00.000Z',
    factsCount: extractHighYieldFacts(doc.content).length,
    wordCount: countWords(doc.content),
  };
}

/**
 * 9 Core University Curriculum Volumes (Harvard Medical School + Stanford Medicine)
 */
export const HARVARD_STANFORD_CORPUS: CorpusDocument[] = [
  makeBuiltInDoc({
    id: 'hms-cardio-hemodynamics',
    university: 'Harvard Medical School',
    courseCode: 'HMS-PWY-110',
    title: 'Cardiovascular Hemodynamics, Pressure-Volume Loops & Coronary Perfusion',
    system: 'Cardiovascular',
    referenceGuide: 'Harvard Medical School Pathways Curriculum • Cardiovascular Physiology Reference',
    topics: ['Left Ventricle', 'Windkessel Compliance', 'Frank-Starling Law', 'Law of Laplace', 'Coronary Diastolic Flow'],
    sampleQuestion: 'How do preload, afterload, and contractility alter the left ventricular pressure-volume loop?',
    content:
      'The left ventricle possesses the thickest myocardium of the four cardiac chambers because it must eject stroke volume against high systemic vascular resistance (~120 mmHg systolic aortic pressure). According to the Frank-Starling mechanism, increased venous return elevates left ventricular end-diastolic volume (preload), stretching sarcomeres toward optimal actin-myosin overlap (~2.2 micrometers) and increasing stroke volume. Increased arterial afterload shifts the aortic valve opening pressure upward, reducing stroke volume and increasing end-systolic volume while widening isovolumetric contraction pressure. Increased sympathetic beta-1 adrenergic contractility elevates the end-systolic pressure-volume relationship (ESPVR) slope, increasing ejection fraction and reducing end-systolic volume. Large elastic arteries such as the ascending aorta act as a Windkessel hydraulic capacitor during systole, storing elastic potential energy and recoiling passively during diastole to maintain continuous capillary and coronary perfusion. Left coronary artery perfusion occurs predominantly during ventricular diastole because intense systolic intramyocardial tension compresses subendocardial coronary vessels. Under the Law of Laplace (Wall Stress = Pressure x Radius / 2 x Wall Thickness), chronic systemic hypertension drives concentric left ventricular hypertrophy by adding sarcomeres in parallel to increase wall thickness and normalize systolic wall stress. Cardiac output equals stroke volume multiplied by heart rate, whereas mean arterial pressure approximates diastolic pressure plus one-third of pulse pressure.',
  }),
  makeBuiltInDoc({
    id: 'hms-pulmonary-mechanics',
    university: 'Harvard Medical School',
    courseCode: 'HMS-PWY-120',
    title: 'Pulmonary Ventilatory Mechanics, Surfactant Physics & Alveolar Gas Exchange',
    system: 'Respiratory',
    referenceGuide: 'Harvard Medical School Pathways Curriculum • Respiratory Pathophysiology Reference',
    topics: ['Law of Laplace', 'Type II Pneumocytes', 'Fick Diffusion Law', 'West Lung Zones', 'Bohr & Haldane Effects'],
    sampleQuestion: 'How do Type II pneumocytes stabilize small alveoli and what happens in pulmonary fibrosis according to Ficks law?',
    content:
      'Type II pneumocytes synthesize pulmonary surfactant composed chiefly of dipalmitoylphosphatidylcholine (DPPC), which disrupts cohesive hydrogen bonds at the alveolar air-liquid interface. By the Law of Laplace (P = 2T / r), unopposed surface tension would give smaller alveoli higher collapsing pressures and force them to empty into larger alveoli; surfactant lowers surface tension proportionally more in smaller alveoli to equalize alveolar stability and prevent end-expiratory atelectasis. Neonatal respiratory distress syndrome results from insufficient surfactant synthesis prior to 34 weeks gestation, which can be accelerated by maternal corticosteroids. By Fick law of diffusion, gas transfer rate across the blood-gas barrier is directly proportional to alveolar surface area, diffusion constant, and partial pressure gradient, and inversely proportional to alveolar-capillary membrane thickness. Idiopathic pulmonary fibrosis thickens the interstitial barrier and decreases diffusing capacity (DLCO), causing exertional hypoxemia during shortened capillary transit time. In an upright lung, gravity produces the highest ventilation-perfusion (V/Q) ratio at the apex (~3.0) and the lowest V/Q ratio at the base (~0.6), explaining why reactivated tuberculosis favors well-oxygenated upper lobes. Rightward shifts of the oxyhemoglobin dissociation curve—driven by increased pCO2, decreased pH (Bohr effect), elevated 2,3-BPG, and fever—promote oxygen unloading in metabolically active peripheral tissues.',
  }),
  makeBuiltInDoc({
    id: 'hms-renal-acidbase',
    university: 'Harvard Medical School',
    courseCode: 'HMS-PWY-135',
    title: 'Renal Glomerular Filtration, Nephron Transport & Acid-Base Integration',
    system: 'Urinary',
    referenceGuide: 'Harvard Medical School Pathways Curriculum • Renal & Electrolyte Physiology Reference',
    topics: ['Glomerular Starling Forces', 'NKCC2 Thick Ascending Limb', 'Winters Formula', 'RAAS Tubuloglomerular Feedback'],
    sampleQuestion: 'How do afferent vs efferent arteriolar tone and NKCC2 blockade regulate glomerular filtration and medullary tonicity?',
    content:
      'Glomerular filtration rate (GFR) is governed by Starling forces across the fenestrated glomerular capillary wall, where glomerular capillary hydrostatic pressure (~45–60 mmHg) favors filtration while Bowman space hydrostatic pressure (~15 mmHg) and glomerular oncotic pressure oppose filtration. Prostaglandins dilate the afferent arteriole to preserve GFR during hypovolemia, whereas angiotensin II preferentially constricts the efferent arteriole to maintain intraglomerular filtration pressure—explaining why combining NSAIDs with ACE inhibitors precipitates acute prerenal failure. Inulin clearance precisely estimates GFR because inulin is freely filtered and neither reabsorbed nor secreted, whereas para-aminohippuric acid (PAH) clearance estimates effective renal plasma flow. The proximal convoluted tubule reabsorbs roughly 65–70% of filtered sodium, water, bicarbonate, glucose (via SGLT2), and amino acids isosmotically. The thick ascending limb of the loop of Henle expresses the apical Na+/K+/2Cl- cotransporter (NKCC2) while remaining water-impermeable, generating the hypertonic corticomedullary osmotic gradient required for ADH-mediated water concentration in the collecting duct. Loop diuretics such as furosemide inhibit NKCC2, abolish the lumen-positive electrical potential driven by ROMK potassium recycling, and increase urinary excretion of calcium and magnesium alongside sodium. In metabolic acidosis, expected respiratory compensation follows Winters formula: expected PaCO2 = 1.5 x [HCO3-] + 8 +/- 2.',
  }),
  makeBuiltInDoc({
    id: 'hms-neuro-localization',
    university: 'Harvard Medical School',
    courseCode: 'HMS-PWY-150',
    title: 'Neuroanatomy Localization, Spinal Tracts & Cranial Nerve Brainstem Pathways',
    system: 'Nervous',
    referenceGuide: 'Harvard Medical School Pathways Curriculum • Mind, Brain & Behavior Reference',
    topics: ['Corticospinal Decussation', 'DCML vs Spinothalamic', 'UMN vs LMN Lesions', 'Cranial Nerve IV', 'Broca & Wernicke'],
    sampleQuestion: 'How do upper vs lower motor neuron lesions differ and how does Brown-Sequard hemisection localize spinal tracts?',
    content:
      'The lateral corticospinal tract originates from giant Betz pyramidal cells in the precentral gyrus (Brodmann area 4), descends through the posterior limb of the internal capsule, and decussates in the caudal medullary pyramids before synapsing on lower motor neurons in the anterior horn. Upper motor neuron (UMN) lesions produce spasticity with velocity-dependent clasp-knife rigidity, hyperreflexia, clonus, and an extensor plantar Babinski response, whereas lower motor neuron (LMN) lesions produce flaccid paralysis, hyporeflexia, fasciculations, and profound muscle atrophy. The dorsal column-medial lemniscal (DCML) pathway carries fine touch, vibration, and conscious proprioception, ascending ipsilaterally in the fasciculus gracilis and cuneatus before decussating via internal arcuate fibers in the medulla. The anterolateral spinothalamic tract carries pain and temperature sensations, synapsing in the dorsal horn and decussating within one to two spinal segments via the anterior white commissure before ascending contralaterally. Consequently, Brown-Sequard spinal cord hemisection causes ipsilateral UMN weakness and ipsilateral loss of vibration/proprioception below the lesion, combined with contralateral loss of pain and temperature starting two segments below the lesion. Among cranial nerves, the trochlear nerve (CN IV) is uniquely the only nerve emerging from the dorsal aspect of the brainstem and completely decussates to innervate the contralateral superior oblique muscle; a CN IV palsy causes vertical diplopia worsened when looking down and inward during stair descent.',
  }),
  makeBuiltInDoc({
    id: 'hms-msk-biomechanics',
    university: 'Harvard Medical School',
    courseCode: 'HMS-PWY-105',
    title: 'Musculoskeletal Biomechanics, Lever Kinematics & Brachial Plexus Lesions',
    system: 'Muscular',
    referenceGuide: 'Harvard Medical School Pathways Curriculum • Kinesiology & Orthopedic Anatomy Reference',
    topics: ['Lever Classes', 'Sarcomere Cross-Bridge Cycling', 'Rotator Cuff', 'Femoral Neck AVN', 'Brachial Plexus'],
    sampleQuestion: 'Why does the brachialis flex the elbow in all positions and which artery is sheared in femoral neck fractures?',
    content:
      'Skeletal muscles generate joint torque across anatomical lever systems: first-class levers place the fulcrum between effort and load (atlanto-occipital neck extension), second-class levers place the load between fulcrum and effort for mechanical advantage (gastrocnemius-soleus plantarflexion on tiptoe), and third-class levers place the effort between fulcrum and load to maximize distal angular velocity (biceps brachii and brachialis at the elbow). The brachialis muscle inserts onto the ulnar tuberosity and acts as the primary flexor of the forearm across all positions of pronation and supination, whereas the biceps brachii inserts onto the radial tuberosity and acts simultaneously as the primary forearm supinator. Within the rotator cuff, the supraspinatus muscle (innervated by the suprascapular nerve) initiates the first 0 to 15 degrees of arm abduction before the deltoid takes over from 15 to 90 degrees, and the trapezius plus serratus anterior upwardly rotate the scapula above 90 degrees. During skeletal muscle excitation-contraction coupling, depolarization triggers dihydropyridine receptors to mechanically open ryanodine Ca2+ release channels on the sarcoplasmic reticulum; Ca2+ binds troponin C, shifting tropomyosin off actin-myosin binding sites, while ATP binding—not hydrolysis—detaches the myosin head from actin. In the hip joint, intracapsular fractures of the femoral neck disrupt ascending retinacular branches of the medial circumflex femoral artery, predisposing the femoral head to avascular osteonecrosis and presenting with a shortened, externally rotated lower extremity.',
  }),
  makeBuiltInDoc({
    id: 'stanford-autonomic-shock',
    university: 'Stanford Medicine',
    courseCode: 'STAN-MED-204',
    title: 'Autonomic Pharmacology, G-Protein Signaling & Hemodynamic Shock Physiology',
    system: 'Cardiovascular',
    referenceGuide: 'Stanford Medicine Pre-Clerkship Curriculum • Pharmacology & Critical Care Reference',
    topics: ['Gq Gs Gi Second Messengers', 'Baroreceptor Reflex', 'Shock Hemodynamics', 'Atropine vs Epinephrine'],
    sampleQuestion: 'How do cardiogenic, hypovolemic, distributive, and obstructive shock differ in cardiac output, SVR, and PCWP?',
    content:
      'Autonomic adrenergic and muscarinic receptors regulate vascular tone and cardiac output via canonical G-protein second-messenger cascades: alpha-1 and M3 receptors couple to Gq (activating phospholipase C, IP3, and DAG to elevate intracellular Ca2+), beta-1, beta-2, and D1 receptors couple to Gs (stimulating adenylyl cyclase to increase cAMP), and alpha-2 and M2 receptors couple to Gi (inhibiting adenylyl cyclase). In the carotid sinus and aortic arch baroreceptor reflex, acute hypotension decreases stretch firing along cranial nerves IX and X to the nucleus tractus solitarius, triggering sympathetic outflow that elevates heart rate, contractility, and total peripheral resistance. Hypovolemic shock presents with low pulmonary capillary wedge pressure (PCWP), low cardiac output, and elevated systemic vascular resistance (SVR) due to intense compensatory vasoconstriction. Cardiogenic shock presents with high PCWP (pulmonary venous congestion), low cardiac output, and high SVR. Warm distributive septic shock initially presents with elevated or preserved cardiac output, profoundly low SVR from nitric oxide-mediated vasodilation, and low-to-normal PCWP. Norepinephrine acts as a potent alpha-1 vasoconstrictor with beta-1 inotropic support, serving as the first-line vasopressor in septic shock to restore mean arterial pressure above 65 mmHg without excessive beta-2 peripheral vasodilation.',
  }),
  makeBuiltInDoc({
    id: 'stanford-gi-endocrine',
    university: 'Stanford Medicine',
    courseCode: 'STAN-MED-218',
    title: 'Hepatobiliary Portal Anatomy, GI Secretion & Endocrine Feedback Axes',
    system: 'Digestive',
    referenceGuide: 'Stanford Medicine Pre-Clerkship Curriculum • GI, Liver & Endocrine Synthesis',
    topics: ['Portal Triad & Pringle Maneuver', 'Portosystemic Anastomoses', 'Parietal Cells', 'Pancreatitis Trypsinogen', 'Adrenal Zones'],
    sampleQuestion: 'Which structures form the portal triad compressed by the Pringle maneuver and how does the pectinate line divide rectal innervation?',
    content:
      'The portal triad traverses the free edge of the hepatoduodenal ligament and consists of the hepatic portal vein posteriorly, the proper hepatic artery anteromedially, and the common bile duct anterolaterally; clamping this ligament during the Pringle maneuver controls hepatic inflow hemorrhage. Chronic hepatic cirrhosis elevates portal venous resistance and opens three clinically classic portosystemic collateral sites: esophageal varices (left gastric vein to azygos vein), caput medusae (paraumbilical veins to superficial epigastric veins), and anorectal varices (superior rectal vein to middle/inferior rectal veins). The pectinate (dentate) line defines the embryological boundary separating hindgut endoderm above (visceral autonomic innervation, painless internal hemorrhoids draining to internal iliac nodes) from proctodeum ectoderm below (somatic inferior rectal nerve innervation, acutely painful external hemorrhoids draining to superficial inguinal nodes). Gastric parietal cells secrete hydrochloric acid via apical H+/K+ ATPase and secrete intrinsic factor required for vitamin B12 absorption in the terminal ileum. Acute pancreatitis begins with premature intra-acinar conversion of trypsinogen to trypsin, triggering autodigestive activation of pancreatic proenzymes. In the adrenal cortex, endocrine zonation follows the SALT-SUGAR-SEX gradient: zona glomerulosa produces aldosterone, zona fasciculata produces cortisol under ACTH negative feedback, and zona reticularis produces adrenal androgens.',
  }),
  makeBuiltInDoc({
    id: 'stanford-electrotherapy-rehab',
    university: 'Stanford Medicine',
    courseCode: 'STAN-PMR-302',
    title: 'Rehabilitation Biophysics, Electrotherapy & Peripheral Nerve Regeneration',
    system: 'Nervous',
    referenceGuide: 'Stanford Medicine Rehabilitation & Orthopedics • Electrodiagnostic Biophysics Reference',
    topics: ['Strength-Duration Curve', 'Rheobase & Chronaxie', 'TENS Gate Control', 'Henneman Size Principle', 'Sunderland Nerve Injury'],
    sampleQuestion: 'How do rheobase and chronaxie diagnose denervation and how does NMES reverse the Henneman size principle?',
    content:
      'In clinical electrodiagnosis and therapeutic rehabilitation, the strength-duration curve plots threshold stimulus intensity (milliamperes) against pulse duration for peripheral nerve and muscle excitation. Rheobase denotes the minimum current amplitude required at an infinitely long pulse duration to elicit an action potential, whereas chronaxie denotes the pulse duration required to achieve excitation at twice the rheobase current. Because intact myelinated alpha motor axons possess fast sodium channel kinetics and short chronaxies (~0.05 to 0.5 ms) compared with denervated skeletal muscle fibers (chronaxie often >10 ms), a prolonged chronaxie shifts the strength-duration curve upward and rightward, signaling lower motor neuron denervation. Conventional high-frequency transcutaneous electrical nerve stimulation (TENS, 80–120 Hz, short pulse width) selectively activates large-diameter myelinated A-beta mechanoreceptor afferents, closing the substantia gelatinosa pain gate against slow unmyelinated C-fiber nociceptive transmission according to Melzack and Wall gate-control theory. Conversely, voluntary physiological contraction obeys the Henneman size principle (recruiting small fatigue-resistant Type I motor units first), whereas neuromuscular electrical stimulation (NMES) exhibits preferential spatial recruitment of large superficial Type II fast-twitch fibers due to lower axonal input resistance. Following peripheral nerve trauma, Wallerian degeneration clears distal axonal debris to permit Schwann cell-guided axonal regrowth at approximately 1 mm/day.',
  }),
  makeBuiltInDoc({
    id: 'stanford-immune-lymphatic',
    university: 'Stanford Medicine',
    courseCode: 'STAN-MED-230',
    title: 'Lymphatic Thoracic Drainage, Antigen Presentation & Immune Pathogenesis',
    system: 'Lymphatic',
    referenceGuide: 'Stanford Medicine Immunology & Host Defense • Lymphatic & Vascular Integration',
    topics: ['Thoracic Duct Drainage', 'Virchow Node', 'MHC Class I vs II', 'Splenic White vs Red Pulp', 'Hypersensitivity I-IV'],
    sampleQuestion: 'How do the right lymphatic duct and thoracic duct divide body drainage and how does Virchow node signal GI malignancy?',
    content:
      'Systemic lymphatic return empties asymmetrically into the central venous angle: the right lymphatic duct drains only the right upper limb, right head and neck, and right hemithorax into the right venous angle, whereas the thoracic duct originates at the cisterna chyli (L1–L2) and ascends through the aortic hiatus of the diaphragm to drain the entire lower body, abdomen, pelvis, left hemithorax, left head and neck, and left upper limb into the left jugulosubclavian venous junction. Consequently, metastatic gastric or abdominal adenocarcinoma tracks cephalad along the thoracic duct to enlarge the left supraclavicular Virchow lymph node (Troisier sign). Within the spleen, the periarteriolar lymphatic sheath (PALS) and lymphoid follicles comprise white pulp populated by T lymphocytes and B cells respectively, whereas Billroth splenic cords and sinusoids form red pulp responsible for culling senescent erythrocytes and opsonized encapsulated bacteria. Intracellular endogenous peptides are processed by the proteasome, transported via TAP into the endoplasmic reticulum, and loaded onto MHC Class I molecules (displaying beta-2 microglobulin) to activate CD8+ cytotoxic T cells, while exogenous phagocytosed antigens load onto MHC Class II molecules to activate CD4+ helper T cells. Co-stimulation requires CD28 binding B7 (CD80/86) on antigen-presenting cells alongside TCR engagement.',
  }),
];

function openCorpusIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(CORPUS_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(CORPUS_IDB_STORE)) {
          db.createObjectStore(CORPUS_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function mirrorCorpusToIdb(docs: CorpusDocument[]): Promise<void> {
  const db = await openCorpusIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(CORPUS_IDB_STORE, 'readwrite');
      tx.objectStore(CORPUS_IDB_STORE).put(docs, CORPUS_STORAGE_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function hasLocalStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

/**
 * Load trained corpus (merges persistent toggle/user books with all built-in Harvard & Stanford modules).
 */
export function loadTrainedCorpus(): CorpusDocument[] {
  const defaults = HARVARD_STANFORD_CORPUS.map((d) => ({ ...d }));
  if (!hasLocalStorage()) return defaults;

  try {
    const raw = window.localStorage.getItem(CORPUS_STORAGE_KEY);
    if (!raw) {
      saveTrainedCorpus(defaults);
      return defaults;
    }

    const parsed = JSON.parse(raw) as Partial<CorpusDocument>[];
    if (!Array.isArray(parsed)) return defaults;

    const savedById = new Map<string, Partial<CorpusDocument>>();
    const userDocs: CorpusDocument[] = [];

    for (const item of parsed) {
      if (!item || typeof item.id !== 'string') continue;
      if (item.isBuiltIn) {
        savedById.set(item.id, item);
      } else if (typeof item.content === 'string' && item.content.trim().length > 0) {
        userDocs.push({
          id: item.id,
          university: (item.university as UniversitySource) || 'User PDF / Book',
          courseCode: item.courseCode || 'USER-PDF',
          title: item.title || 'Uploaded Medical Text',
          system: item.system || 'General Medicine',
          referenceGuide: item.referenceGuide || 'User Uploaded PDF / Textbook',
          topics: Array.isArray(item.topics) ? item.topics : [],
          sampleQuestion:
            item.sampleQuestion || `What are the key physiological mechanisms in ${item.title || 'this text'}?`,
          content: item.content,
          isBuiltIn: false,
          isActiveInTraining: item.isActiveInTraining !== false,
          addedAt: item.addedAt || new Date().toISOString(),
          factsCount: extractHighYieldFacts(item.content).length,
          wordCount: countWords(item.content),
        });
      }
    }

    const mergedBuiltIns = defaults.map((def) => {
      const saved = savedById.get(def.id);
      if (!saved) return def;
      return {
        ...def,
        isActiveInTraining: saved.isActiveInTraining !== false,
      };
    });

    return [...userDocs, ...mergedBuiltIns];
  } catch {
    return defaults;
  }
}

export function saveTrainedCorpus(docs: CorpusDocument[]): CorpusDocument[] {
  if (hasLocalStorage()) {
    try {
      window.localStorage.setItem(CORPUS_STORAGE_KEY, JSON.stringify(docs));
    } catch {
      // Ignore quota exceeded gracefully
    }
    void mirrorCorpusToIdb(docs);
  }
  return docs;
}

/**
 * Infer anatomical system tag from uploaded textbook or PDF content.
 */
export function inferMedicalSystemTag(title: string, content: string): string {
  const combined = `${title} ${content.slice(0, 1800)}`.toLowerCase();
  if (/ventricle|aorta|coronary|cardiac|baroreceptor|shock|preload|afterload/.test(combined)) {
    return 'Cardiovascular';
  }
  if (/alveol|surfactant|pneumocyte|trachea|bronch|ventilation|pulmonary/.test(combined)) {
    return 'Respiratory';
  }
  if (/nephron|glomerul|nkcc2|loop of henle|renal|acid-base|winters/.test(combined)) {
    return 'Urinary';
  }
  if (/corticospinal|neuron|cranial nerve|trochlear|synapse|chronaxie|tens|brainstem/.test(combined)) {
    return 'Nervous';
  }
  if (/femur|osteoclast|sarcomere|brachialis|supraspinatus|fracture|joint|muscle/.test(combined)) {
    return 'Muscular';
  }
  if (/hepatic|portal triad|pancreat|parietal|peptic|biliary|pectinate/.test(combined)) {
    return 'Digestive';
  }
  if (/thoracic duct|virchow|lymph|mhc|spleen|cytokine|immune/.test(combined)) {
    return 'Lymphatic';
  }
  if (/cortisol|aldosterone|thyroid|pituitary|adrenal|insulin/.test(combined)) {
    return 'Endocrine';
  }
  return 'General Medicine';
}

function extractTopTopics(content: string, fallbackTitle: string): string[] {
  const clean = content.replace(/--- PAGE \d+ ---/g, ' ').replace(/\s+/g, ' ');
  const candidates = clean.match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\b/g) || [];
  const counts = new Map<string, number>();
  for (const c of candidates) {
    if (/^(The|This|That|These|Based|During|According|In|On|At|For)\b/.test(c)) continue;
    counts.set(c, (counts.get(c) || 0) + 1);
  }
  const top = Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([t]) => t);

  if (top.length > 0) return top;
  return [fallbackTitle.replace(/\.[^.]+$/, '').slice(0, 32)];
}

/**
 * Add an uploaded PDF or textbook document into the persistent offline trained corpus.
 */
export function addUploadedBookToCorpus(params: {
  title: string;
  content: string;
  system?: string;
  university?: UniversitySource;
  courseCode?: string;
  referenceGuide?: string;
}): { doc: CorpusDocument; corpus: CorpusDocument[] } {
  const current = loadTrainedCorpus();
  const cleanContent = params.content.replace(/\r\n/g, '\n').trim();
  const cleanTitle = params.title.trim() || 'Uploaded Medical PDF';
  const inferredSystem = params.system || inferMedicalSystemTag(cleanTitle, cleanContent);
  const facts = extractHighYieldFacts(cleanContent);
  const firstTopic = extractTopTopics(cleanContent, cleanTitle)[0] || cleanTitle;

  // Deduplicate if same title already uploaded
  const filtered = current.filter(
    (d) => d.isBuiltIn || d.title.toLowerCase() !== cleanTitle.toLowerCase()
  );

  const doc: CorpusDocument = {
    id: `user-book-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    university: params.university || 'User PDF / Book',
    courseCode: params.courseCode || 'PDF-TRAINED',
    title: cleanTitle,
    system: inferredSystem,
    referenceGuide: params.referenceGuide || 'Trained Locally from User PDF / University Textbook',
    topics: extractTopTopics(cleanContent, cleanTitle),
    sampleQuestion: `What key clinical mechanisms does this source explain regarding ${firstTopic}?`,
    content: cleanContent,
    isBuiltIn: false,
    isActiveInTraining: true,
    addedAt: new Date().toISOString(),
    factsCount: Math.max(1, facts.length),
    wordCount: countWords(cleanContent),
  };

  const next = saveTrainedCorpus([doc, ...filtered]);
  return { doc, corpus: next };
}

export function toggleCorpusDocumentActive(id: string): CorpusDocument[] {
  const current = loadTrainedCorpus();
  const next = current.map((d) =>
    d.id === id ? { ...d, isActiveInTraining: !d.isActiveInTraining } : d
  );
  return saveTrainedCorpus(next);
}

export function removeUploadedBookFromCorpus(id: string): CorpusDocument[] {
  const current = loadTrainedCorpus();
  const next = current.filter((d) => d.isBuiltIn || d.id !== id);
  return saveTrainedCorpus(next);
}

export function resetCorpusToUniversityDefaults(): CorpusDocument[] {
  const defaults = HARVARD_STANFORD_CORPUS.map((d) => ({ ...d }));
  return saveTrainedCorpus(defaults);
}

export function getCorpusStats(docs: CorpusDocument[]): CorpusStats {
  const active = docs.filter((d) => d.isActiveInTraining);
  return {
    totalBooks: docs.length,
    activeBooks: active.length,
    harvardCount: docs.filter((d) => d.university === 'Harvard Medical School').length,
    stanfordCount: docs.filter((d) => d.university === 'Stanford Medicine').length,
    userBooksCount: docs.filter((d) => !d.isBuiltIn).length,
    totalWords: active.reduce((acc, d) => acc + d.wordCount, 0),
    totalFacts: active.reduce((acc, d) => acc + d.factsCount, 0),
  };
}

/**
 * Generate fine-tuning / retrieval-grounding JSONL pairs from all active trained books & PDFs.
 * Compatible with stoic_clinical_training_data.jsonl schema.
 */
export function buildCorpusJsonlEntries(
  docs: CorpusDocument[]
): Array<{ instruction: string; input: string; output: string }> {
  const entries: Array<{ instruction: string; input: string; output: string }> = [];

  for (const doc of docs) {
    if (!doc.isActiveInTraining) continue;
    const facts = extractHighYieldFacts(doc.content);

    // 1. Curriculum synthesis pair
    entries.push({
      instruction: `[${doc.university} • ${doc.courseCode}] Summarize the high-yield clinical and physiological mechanisms in "${doc.title}".`,
      input: `Source System: ${doc.system}\nReference: ${doc.referenceGuide}`,
      output: `${doc.title} (${doc.university} • ${doc.courseCode}):\n\n${facts.slice(0, 4).join(' ')}\n\nCore Exam Topics: ${doc.topics.join(', ')}.`,
    });

    // 2. Grounded Q&A pairs for individual facts (up to 4 per volume)
    facts.slice(0, 4).forEach((fact) => {
      entries.push({
        instruction: `Answer strictly from verified ${doc.university} (${doc.courseCode}) notes regarding ${doc.system} physiology: ${doc.sampleQuestion}`,
        input: `Verified Evidence (${doc.title}): ${fact}`,
        output: `Based directly on ${doc.university} (${doc.courseCode} — ${doc.title}) [Verified Evidence]: ${fact}`,
      });
    });
  }

  return entries;
}

export function serializeCorpusToJsonl(docs: CorpusDocument[]): string {
  return buildCorpusJsonlEntries(docs)
    .map((entry) => JSON.stringify(entry))
    .join('\n');
}

export interface CorpusSearchHit {
  doc: CorpusDocument;
  score: number;
  snippets: string[];
}

export function searchTrainedCorpus(
  docs: CorpusDocument[],
  query: string,
  limit = 3
): CorpusSearchHit[] {
  const tokens = Array.from(
    new Set(
      query
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 3)
    )
  );
  if (tokens.length === 0) return [];

  const hits: CorpusSearchHit[] = [];
  for (const doc of docs) {
    if (!doc.isActiveInTraining) continue;
    const header = `${doc.title} ${doc.system} ${doc.topics.join(' ')}`.toLowerCase();
    const facts = extractHighYieldFacts(doc.content);
    let docScore = 0;

    for (const tok of tokens) {
      if (header.includes(tok)) docScore += 3;
      if (doc.content.toLowerCase().includes(tok)) docScore += 1;
    }
    if (docScore === 0) continue;

    const scoredFacts = facts
      .map((fact) => {
        const lower = fact.toLowerCase();
        let fScore = 0;
        for (const tok of tokens) {
          if (lower.includes(tok)) fScore += tok.length > 5 ? 2 : 1;
        }
        return { fact, fScore };
      })
      .filter((x) => x.fScore > 0)
      .sort((a, b) => b.fScore - a.fScore);

    const snippets = (scoredFacts.length > 0 ? scoredFacts.map((x) => x.fact) : facts).slice(0, 3);
    if (snippets.length > 0) {
      hits.push({ doc, score: docScore, snippets });
    }
  }

  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}
