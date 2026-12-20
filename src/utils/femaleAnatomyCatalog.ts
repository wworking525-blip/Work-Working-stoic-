export type BodySex = 'male' | 'female';

export type FemaleModelLayerKey =
  | 'skin'
  | 'muscles'
  | 'skeleton'
  | 'organs'
  | 'nervous'
  | 'circulatory'
  | 'lymphatic'
  | 'joints';

export interface FemaleCatalogEntry {
  key: string;
  label: string;
  system: 'skin' | 'skeleton' | 'muscles' | 'organs' | 'vessels' | 'nerves' | 'joints';
  category: string;
  color: string;
  sex?: 'male' | 'female';
  anchor?: [number, number, number];
  anchorFemale?: [number, number, number];
}

export interface FemalePartClinicalNote {
  latinName: string;
  description: string;
  highYieldFact: string;
  ta2Lookup?: string;
}

const LYMPHATIC_KEYS = new Set(['thymus', 'spleen']);

/**
 * Maps an `open-anatomy-3d` group/key from `anatomy-female.glb` onto the
 * app's unified AnatomicalLayerKey.
 */
export function mapFemaleGroupToLayer(
  groupName: string,
  meshName: string
): FemaleModelLayerKey {
  if (LYMPHATIC_KEYS.has(meshName)) return 'lymphatic';
  switch (groupName) {
    case 'skin':
      return 'skin';
    case 'skeleton':
      return 'skeleton';
    case 'muscles':
      return 'muscles';
    case 'vessels':
      return 'circulatory';
    case 'nerves':
      return 'nervous';
    case 'joints':
      return 'joints';
    case 'organs':
    default:
      return 'organs';
  }
}

/**
 * Formats a female model mesh name using catalog metadata when available,
 * expanding `(L)` / `(R)` into `(Left)` / `(Right)` to match Z-Anatomy conventions.
 */
export function cleanFemaleMeshName(
  rawName: string,
  catalogMap?: Map<string, FemaleCatalogEntry>
): string {
  const entry = catalogMap?.get(rawName);
  if (entry?.label) {
    return entry.label
      .replace(/\s*\(L\)$/i, ' (Left)')
      .replace(/\s*\(R\)$/i, ' (Right)');
  }
  return rawName
    .replace(/_l$/i, ' (Left)')
    .replace(/_r$/i, ' (Right)')
    .replace(/\.l$/i, ' (Left)')
    .replace(/\.r$/i, ' (Right)')
    .replace(/[_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

/**
 * Rich clinical notes & TA2 aliases for female-specific and core structures
 * in `anatomy-female.glb` (Human Reference Atlas + BodyParts3D + MakeHuman).
 */
export const FEMALE_PART_CLINICAL_NOTES: Record<string, FemalePartClinicalNote> = {
  skin: {
    latinName: 'Cutis (Integumentum commune)',
    ta2Lookup: 'skin',
    description:
      'Female integumentary surface envelope derived from MakeHuman anatomical proportions, illustrating superficial landmarks, mammary contours, and pelvic girdle morphology.',
    highYieldFact:
      'Subcutaneous adipose distribution, pelvic width, and thoracic contour represent key sexually dimorphic surface anatomy landmarks.',
  },
  uterus: {
    latinName: 'Uterus',
    ta2Lookup: 'uterus',
    description:
      'Hollow, pear-shaped muscular organ in the female lesser pelvis situated between the urinary bladder anteriorly and the rectum posteriorly. Composed of perimetrium, thick smooth-muscle myometrium, and cyclical endometrium.',
    highYieldFact:
      'The uterine artery (from the internal iliac artery) crosses superior/anterior to the ureter ("water under the bridge") inside the cardinal ligament.',
  },
  ovary_l: {
    latinName: 'Ovarium sinistrum',
    ta2Lookup: 'ovary',
    description:
      'Left female gonad producing secondary oocytes and secreting estradiol and progesterone under hypothalamic-pituitary GnRH/FSH/LH regulation.',
    highYieldFact:
      'Suspended by the suspensory (infundibulopelvic) ligament containing the ovarian artery and vein; the left ovarian vein drains into the left renal vein.',
  },
  ovary_r: {
    latinName: 'Ovarium dextrum',
    ta2Lookup: 'ovary',
    description:
      'Right female gonad located in the ovarian fossa of the lateral pelvic wall, producing oocytes and ovarian steroid hormones.',
    highYieldFact:
      'The right ovarian vein drains directly into the inferior vena cava, unlike the left ovarian vein which drains into the left renal vein.',
  },
  fallopian_tubes: {
    latinName: 'Tubae uterinae',
    ta2Lookup: 'uterine tube',
    description:
      'Paired fibromuscular conduits extending from the uterine cornua to the ovaries (infundibulum with fimbriae, ampulla, isthmus, and intramural segments).',
    highYieldFact:
      'The ampulla is both the widest segment and the most common site of fertilization as well as ectopic pregnancy implantation.',
  },
  vagina: {
    latinName: 'Vagina',
    ta2Lookup: 'vagina',
    description:
      'Fibromuscular canal extending from the uterine cervix to the vestibule, lined by non-keratinized stratified squamous epithelium.',
    highYieldFact:
      'The posterior vaginal fornix lies directly adjacent to the rectouterine pouch (pouch of Douglas), the most dependent peritoneal recess in an upright female.',
  },
  breast_l: {
    latinName: 'Mamma sinistra (Glandula mammaria)',
    ta2Lookup: 'mammary gland',
    description:
      'Left mammary gland overlying the pectoralis major fascia from ribs 2 to 6, composed of 15–20 lactiferous lobules supported by Cooper suspensory ligaments.',
    highYieldFact:
      'Over 75% of mammary lymph drains laterally to the axillary lymph nodes (pectoral/anterior group); medial quadrants also drain to parasternal nodes.',
  },
  breast_r: {
    latinName: 'Mamma dextra (Glandula mammaria)',
    ta2Lookup: 'mammary gland',
    description:
      'Right mammary gland overlying the anterior thoracic wall, innervated by anterior and lateral cutaneous branches of the 2nd–6th intercostal nerves.',
    highYieldFact:
      'Skin dimpling ("peau d\'orange") results from lymphatic obstruction and traction on Cooper suspensory ligaments by an underlying mass.',
  },
  pelvis: {
    latinName: 'Pelvis feminina',
    ta2Lookup: 'pelvis',
    description:
      'Female bony pelvic girdle (ilium, ischium, pubis, sacrum, and coccyx) adapted for childbirth with a wider pelvic inlet, broader sciatic notch, and wider subpubic angle (>90°).',
    highYieldFact:
      'Compared with the male pelvis, the female gynecoid pelvis has an obtuse subpubic angle (>80–90°), everted ischial tuberosities, and a shorter, wider sacrum.',
  },
  pelvic_floor: {
    latinName: 'Diaphragma pelvis',
    ta2Lookup: 'pelvic diaphragm',
    description:
      'Muscular sling formed primarily by the levator ani (puborectalis, pubococcygeus, iliococcygeus) and coccygeus muscles supporting the bladder, uterus, and rectum.',
    highYieldFact:
      'Weakness or obstetric injury to the levator ani and pudendal nerve predisposes to pelvic organ prolapse and stress urinary incontinence.',
  },
  heart: {
    latinName: 'Cor',
    ta2Lookup: 'heart',
    description:
      'Four-chambered muscular pump in the middle mediastinum driving pulmonary and systemic circulation.',
    highYieldFact:
      'In women, myocardial ischemia more frequently presents with atypical symptoms (dyspnea, fatigue, epigastric discomfort) alongside classic chest pain.',
  },
  bladder: {
    latinName: 'Vesica urinaria',
    ta2Lookup: 'urinary bladder',
    description:
      'Extraperitoneal pelvic smooth-muscle reservoir (detrusor muscle) resting posterior to the pubic symphysis and anterior to the uterus and vagina.',
    highYieldFact:
      'The female urethra is short (~4 cm) and opens directly into the vestibule, accounting for the higher incidence of ascending urinary tract infections.',
  },
};

const TA2_ALIAS_MAP: Record<string, string> = {
  skull: 'cranium',
  spine_cervical: 'cervical vertebrae',
  spine_thoracic: 'thoracic vertebrae',
  spine_lumbar: 'lumbar vertebrae',
  ribs_l: 'ribs',
  ribs_r: 'ribs',
  lower_leg_l: 'tibia',
  lower_leg_r: 'tibia',
  forearm_l: 'radius',
  forearm_r: 'radius',
  hand_l: 'hand',
  hand_r: 'hand',
  foot_l: 'foot',
  foot_r: 'foot',
  colon: 'colon',
  small_intestine: 'small intestine',
  gallbladder: 'gallbladder',
  appendix: 'vermiform appendix',
  brainstem: 'brainstem',
  pituitary: 'pituitary gland',
  salivary_glands: 'salivary glands',
  coronary_arteries: 'coronary artery',
  vena_cava_inferior: 'inferior vena cava',
  vena_cava_superior: 'superior vena cava',
  spinal_cord: 'spinal cord',
  cranial_nerves: 'cranial nerves',
  chest_muscles_l: 'pectoralis major',
  chest_muscles_r: 'pectoralis major',
  abdominal_muscles: 'rectus abdominis',
  quadriceps_l: 'quadriceps femoris',
  quadriceps_r: 'quadriceps femoris',
  hamstrings_l: 'hamstring',
  hamstrings_r: 'hamstring',
  gluteal_l: 'gluteus maximus',
  gluteal_r: 'gluteus maximus',
  deltoid_l: 'deltoid',
  deltoid_r: 'deltoid',
  trapezius_l: 'trapezius',
  trapezius_r: 'trapezius',
  diaphragm: 'diaphragm',
};

/**
 * Generates ordered lookup candidates for `ta2_dictionary.json` from a female
 * GLB mesh key or cleaned display name.
 */
export function getFemaleTa2LookupKeys(rawName: string, cleanedName: string): string[] {
  const clinical = FEMALE_PART_CLINICAL_NOTES[rawName];
  const bare = rawName.replace(/_[lr]$/i, '').replace(/[_]+/g, ' ').trim().toLowerCase();
  const cleanBare = cleanedName.replace(/\s*\((Left|Right|L|R)\)$/i, '').trim().toLowerCase();
  const candidates = [
    clinical?.ta2Lookup,
    TA2_ALIAS_MAP[rawName],
    rawName.toLowerCase(),
    bare,
    cleanBare,
    cleanedName.toLowerCase(),
  ].filter((v): v is string => Boolean(v));
  return Array.from(new Set(candidates));
}
