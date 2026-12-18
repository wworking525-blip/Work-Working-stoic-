import {
  AnatomySectionEntry,
  RelatedStructureRef,
  extractDefinitionSections,
  findRelatedZAnatomyStructures,
  matchClinicalOntology,
} from './anatomyGitHubRepo';

import {
  FEMALE_HRA_STRUCTURES,
  lookupFemaleStructureSpec,
} from './femaleAnatomyRepo';

export type ZAnatomySystemKey =
  | 'skeletal'
  | 'joints'
  | 'muscular'
  | 'cardiovascular'
  | 'lymphatic'
  | 'nervous'
  | 'visceral';

export interface ZAnatomyLexiconEntry {
  la?: string;
  official?: boolean;
}

export interface ZAnatomySearchEntry {
  rawName: string;
  displayName: string;
  latinName?: string;
  official?: boolean;
  system: ZAnatomySystemKey;
}

export interface ZAnatomyMetadata {
  rawName: string;
  displayName: string;
  latinName: string;
  isOfficialTA: boolean;
  system: ZAnatomySystemKey;
  description: string;
  wikipediaUrl?: string;
  highYieldFact: string;
  mechanicalRole: string;
  attachments?: string;
  innervation?: string;
  bloodSupply?: string;
  commonPathology?: string;
  feneisCode?: string;
  uberonId?: string;
  fmaId?: string;
  sections: AnatomySectionEntry[];
  relatedStructures: RelatedStructureRef[];
  githubSources: string[];
}

const SHEATH_MATERIAL_RE =
  /^(fascia|peritoneum|lcr|articular capsule|bursa|cornea|meninges|pleura|pericardium)$/i;

const SHEATH_NAME_RE =
  /\b(fascia|fasciae|peritoneum|peritoneal|pericardi|pleura|pleural|dura mater|arachnoid|pia mater|retinaculum|aponeurosis|capsule|bursa|synovial sheath|interosseous membrane)\b/i;

const MALE_SPECIFIC_MESH_RE =
  /\b(prostate|prostatic|seminal|ejaculatory|testis|testicular|epididymis|ductus deferens|vas deferens|spermatic|scrotum|scrotal|penis|penile|corpus cavernosum|corpus spongiosum|glans|prepuce|bulbourethral|cremaster|dartos)\b/i;

const FEMALE_SPECIFIC_MESH_RE =
  /\b(uterus|uterine|cervix|cervical|cervicovaginal|vagina|vaginal|ovary|ovarian|fallopian|salpinx|fimbriae?|infundibulum|ampulla|isthmus|fundus|cornua|tubal-ostia|lower-segment|internal-os|external-os|broad-ligament|mesosalpinx|mesovarium|round-ligaments|cardinal-ligaments|uterosacral-ligaments|suspensory-ligaments|uterine-arteries|uterine-veins|mammary|breast|areola|lactiferous|clitoris|labia)\b|^body$/i;

export function isMaleSpecificAnatomyMesh(name?: string): boolean {
  if (!name) return false;
  return MALE_SPECIFIC_MESH_RE.test(name);
}

export function isFemaleSpecificAnatomyName(name?: string): boolean {
  if (!name) return false;
  return FEMALE_SPECIFIC_MESH_RE.test(name) || Boolean(lookupFemaleStructureSpec(name));
}

export const FEMALE_REPRODUCTIVE_SEARCH_ENTRIES: ZAnatomySearchEntry[] = [
  ...FEMALE_HRA_STRUCTURES.map((spec) => ({
    rawName: spec.meshNodeNames[0] || spec.id,
    displayName: spec.displayName,
    latinName: spec.latinName,
    official: true,
    system: spec.system as ZAnatomySystemKey,
  })),
  {
    rawName: 'Ovary.r',
    displayName: 'Ovary (Right)',
    latinName: 'Ovarium dextrum',
    official: true,
    system: 'visceral',
  },
  {
    rawName: 'Mammary gland.r',
    displayName: 'Mammary gland (Right)',
    latinName: 'Glandula mammaria dextra',
    official: true,
    system: 'visceral',
  },
];

export const FEMALE_REPRODUCTIVE_METADATA: Record<
  string,
  {
    latinName: string;
    description: string;
    wikipediaUrl: string;
    highYieldFact: string;
    attachments: string;
    innervation: string;
    bloodSupply: string;
    commonPathology: string;
    mechanicalRole: string;
  }
> = {
  Uterus: {
    latinName: 'Uterus',
    description:
      'Hollow, pear-shaped muscular organ of the true pelvis positioned posterosuperior to the urinary bladder and anterior to the rectum. Composed of perimetrium, thick smooth-muscle myometrium, and cyclical endometrium.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Uterus',
    mechanicalRole: 'Cyclical endometrium implantation bed and forceful oxytocin-driven smooth-muscle expulsive pump.',
    attachments: 'Supported laterally by cardinal (Mackenrodt) & uterosacral ligaments, broad ligament mesometrium, and round ligament.',
    innervation: 'Uterovaginal plexus via inferior hypogastric autonomic plexus (T12–L2 sympathetic; S2–S4 visceral afferents above pelvic pain line).',
    bloodSupply: 'Uterine arteries (from internal iliac anterior division) anastomosing with ovarian arteries; drained via uterine venous plexus.',
    commonPathology: 'Leiomyomas (fibroids), adenomyosis, endometriosis, endometrial carcinoma, and uterine prolapse.',
    highYieldFact:
      'Normally anteverted and anteflexed over the bladder; the uterine artery crosses anterior/superior to the ureter ("water under the bridge").',
  },
  'Cervix of uterus': {
    latinName: 'Cervix uteri',
    description:
      'Cylindrical inferior fibromuscular neck of the uterus projecting into the upper vaginal vault, forming the internal and external cervical os around the endocervical canal.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Cervix',
    mechanicalRole: 'Dense collagenous sphincter maintaining fetal gestation under intrauterine pressure until effacement and dilation.',
    attachments: 'Stabilized at the pelvic floor by the cardinal (transverse cervical) and pubocervical ligaments.',
    innervation: 'Pelvic splanchnic parasympathetic & pain fibers (S2–S4) below the pelvic pain line.',
    bloodSupply: 'Cervicovaginal descending branch of the uterine artery; lymphatic drainage to internal/external iliac & obturator nodes.',
    commonPathology: 'Cervical intraepithelial neoplasia (CIN), HPV 16/18 squamous cell carcinoma, and cervical incompetence.',
    highYieldFact:
      'The transformation zone (squamocolumnar junction) between columnar endocervix and stratified squamous ectocervix is the prime site for HPV-driven dysplasia.',
  },
  Vagina: {
    latinName: 'Vagina',
    description:
      'Distensible fibromuscular canal extending posterosuperiorly from the vestibule to the uterine cervix, forming anterior, posterior, and lateral vaginal fornices.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Vagina',
    mechanicalRole: 'Elastic reproductive & parturition conduit supported dynamically by the pubococcygeus levator ani sling.',
    attachments: 'Superiorly encloses the uterine cervix forming fornices; anteriorly relates to bladder base/urethra; posteriorly relates to Pouch of Douglas and rectum.',
    innervation: 'Upper 2/3 visceral autonomic (S2–S4 pelvic splanchnic); lower 1/3 somatic pain fibers via pudendal nerve (S2–S4).',
    bloodSupply: 'Vaginal & uterine arteries (internal iliac) Superiorly; internal pudendal artery inferiorly.',
    commonPathology: 'Pelvic organ prolapse (cystocele/rectocele), bacterial vaginosis, and upper vs. lower nodal metastatic divergence.',
    highYieldFact:
      'The posterior vaginal fornix lies directly adjacent to the rectouterine pouch (Pouch of Douglas), allowing culdocentesis access to intraperitoneal fluid.',
  },
  'Fallopian tube': {
    latinName: 'Tuba uterina',
    description:
      'Paired seromuscular uterine tubes connecting the uterine cornua to the peritoneal cavity near each ovary via the intramural, isthmic, ampullary, and fimbriated infundibular segments.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Fallopian_tube',
    mechanicalRole: 'Ciliated peristaltic mucosal escalator transporting ovulated oocytes medially and spermatozoa laterally.',
    attachments: 'Suspended along the superior free border of the broad ligament via the mesosalpinx.',
    innervation: 'Mixed autonomic sympathetic (T10–L2) and parasympathetic fibers travelling along ovarian & uterine plexuses.',
    bloodSupply: 'Dual anastomotic arcade from tubal branches of both uterine and ovarian arteries.',
    commonPathology: 'Ectopic pregnancy (>90% ampullary), acute salpingitis/pelvic inflammatory disease (PID), and Fitz-Hugh-Curtis adhesions.',
    highYieldFact:
      'Fertilization typically occurs in the wide ampullary segment, which is also the most frequent implantation site for ectopic pregnancy.',
  },
  Ovary: {
    latinName: 'Ovarium',
    description:
      'Paired almond-shaped female gonads suspended on the posterior broad ligament by the mesovarium, ovarian ligament medially, and suspensory (infundibulopelvic) ligament laterally.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Ovary',
    mechanicalRole: 'Primary female gametogenic and steroidogenic endocrine gonad synthesizing estradiol, progesterone, and inhibin.',
    attachments: 'Suspended between the pelvic sidewall (suspensory ligament) and lateral uterus (proper ovarian ligament) via posterior mesovarium.',
    innervation: 'Ovarian autonomic plexus (T10–T11 renal/aortic sympathetic) descending inside the suspensory ligament.',
    bloodSupply: 'Ovarian artery directly from abdominal aorta (L2) via suspensory ligament; para-aortic lymphatic drainage.',
    commonPathology: 'PCOS follicular cysts, ovarian torsion (infundibulopelvic pedicle twist), dermoid teratoma, and epithelial surface carcinoma.',
    highYieldFact:
      'Ovarian vessels travel in the suspensory ligament (from abdominal aorta) while the uterine-ovarian anastomosis runs with the ovarian ligament.',
  },
  'Ovarian ligament': {
    latinName: 'Ligamentum ovarii proprium',
    description:
      'Fibromuscular cord within the broad ligament anchoring the medial pole of each ovary to the lateral uterine cornu just inferior to the fallopian tube.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Ovarian_ligament',
    mechanicalRole: 'Static fibromuscular tether stabilizing ovarian position and housing the utero-ovarian vascular anastomosis.',
    attachments: 'Connects inferior/medial ovarian pole to lateral uterine body posteroinferior to utero-tubal junction.',
    innervation: 'Autonomic afferent fibers accompanying the utero-ovarian arterial branch.',
    bloodSupply: 'Anastomotic ovarian branch of the uterine artery.',
    commonPathology: 'Surgical landmark during oophorectomy/salpingo-oophorectomy; elongated in ovarian torsion.',
    highYieldFact:
      'Embryologically derived from the gubernaculum, homologous to the round ligament of the uterus distally.',
  },
};

export function cleanZAnatomyName(rawName: string): string {
  if (!rawName) return 'Anatomical Structure';
  let name = rawName.trim().replace(/_\d+$/, '');
  let suffix = '';
  if (/\.l$/i.test(name)) {
    suffix = ' (Left)';
    name = name.replace(/\.l$/i, '');
  } else if (/\.r$/i.test(name)) {
    suffix = ' (Right)';
    name = name.replace(/\.r$/i, '');
  }
  name = name
    .replace(/^\((.+)\)$/, '$1')
    .replace(/[_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return `${name}${suffix}`.trim();
}

export function stripLaterality(rawName: string): string {
  return rawName
    .trim()
    .replace(/_\d+$/, '')
    .replace(/\.[lr]$/i, '')
    .replace(/^\((.+)\)$/, '$1')
    .trim();
}

export function isTranslucentSheathMaterialOrMesh(
  materialName?: string,
  meshName?: string
): boolean {
  if (materialName && SHEATH_MATERIAL_RE.test(materialName.trim())) {
    return true;
  }
  if (meshName && SHEATH_NAME_RE.test(meshName)) {
    return true;
  }
  return false;
}

export function parseZAnatomyDefinition(rawDef?: string): {
  summary: string;
  wikipediaUrl?: string;
  sections: AnatomySectionEntry[];
  feneisCode?: string;
  extractedInnervation?: string;
  extractedBloodSupply?: string;
  extractedAttachments?: string;
  extractedFunction?: string;
  extractedClinical?: string;
} {
  return extractDefinitionSections(rawDef);
}

function findDictionaryValue<T>(
  dict: Record<string, T>,
  rawName: string
): T | undefined {
  const bare = stripLaterality(rawName);
  const candidates = [
    rawName,
    bare,
    `(${bare})`,
    `${bare}.l`,
    `${bare}.r`,
    `(${rawName})`,
  ];
  for (const key of candidates) {
    if (key in dict && dict[key] !== undefined) {
      return dict[key];
    }
  }
  return undefined;
}

const SYSTEM_HIGH_YIELD_HINTS: Record<ZAnatomySystemKey, string> = {
  skeletal:
    'Check articular surfaces, vascular foramina, and bony landmarks for fracture lines and nerve entrapment.',
  joints:
    'Assess ligamentous stabilizers, capsular attachments, and joint range-of-motion axes.',
  muscular:
    'Trace proximal origin, distal insertion, primary vector action, and peripheral motor nerve innervation.',
  cardiovascular:
    'Correlate arterial territory, anastomotic collaterals, and venous drainage pathways for ischemic syndromes.',
  lymphatic:
    'Map regional lymph node drainage basins to evaluate infection spread and metastatic staging.',
  nervous:
    'Localize central nuclei, tract decussation levels, and peripheral sensory/motor root distribution.',
  visceral:
    'Identify peritoneal vs. retroperitoneal relations, dual blood supply, and visceral autonomic innervation.',
};

export function lookupZAnatomyMetadata(
  meshName: string,
  fallbackSystem: ZAnatomySystemKey,
  definitions: Record<string, string>,
  lexicon: Record<string, ZAnatomyLexiconEntry>,
  systemsMap: Record<string, string[]>
): ZAnatomyMetadata {
  const displayName = cleanZAnatomyName(meshName);
  const bare = stripLaterality(meshName);

  const hraSpec = lookupFemaleStructureSpec(meshName);
  if (hraSpec) {
    return {
      rawName: meshName,
      displayName: /\.l$/i.test(meshName)
        ? `${hraSpec.displayName} (Left)`
        : /\.r$/i.test(meshName)
          ? `${hraSpec.displayName} (Right)`
          : hraSpec.displayName,
      latinName: hraSpec.latinName,
      isOfficialTA: true,
      system: hraSpec.system as ZAnatomySystemKey,
      description: hraSpec.description,
      wikipediaUrl: hraSpec.wikipediaUrl,
      highYieldFact: hraSpec.highYieldFact,
      mechanicalRole: hraSpec.mechanicalRole,
      attachments: hraSpec.attachments,
      innervation: hraSpec.innervation,
      bloodSupply: hraSpec.bloodSupply,
      commonPathology: hraSpec.commonPathology,
      uberonId: hraSpec.uberonId,
      fmaId: hraSpec.fmaId,
      sections: [],
      relatedStructures:
        hraSpec.group === 'Anterior Thoracic (Mammary)'
          ? [
              {
                rawName: 'Sternocostal head of pectoralis major muscle.l',
                displayName: 'Pectoralis Major (Left)',
                relation: 'Deep Muscular Bed',
              },
              {
                rawName: 'Body of sternum',
                displayName: 'Body of sternum',
                relation: 'Medial Sternal Border',
              },
              {
                rawName: 'Mammary gland.r',
                displayName: 'Mammary Gland (Right)',
                relation: 'Contralateral Symmetry',
              },
            ]
          : FEMALE_HRA_STRUCTURES.filter(
              (s) => s.id !== hraSpec.id && s.group !== 'Anterior Thoracic (Mammary)'
            )
              .slice(0, 5)
              .map((s) => ({
                rawName: s.meshNodeNames[0] || s.id,
                displayName: s.displayName,
                relation: s.group,
              })),
      githubSources: [
        'HuBMAP HRA (Visible Human Female, CC BY 4.0)',
        'organui/uterus-3d',
        'obophenotype/uberon',
      ],
    };
  }

  const femaleMeta = FEMALE_REPRODUCTIVE_METADATA[bare];
  if (femaleMeta) {
    return {
      rawName: meshName,
      displayName,
      latinName: femaleMeta.latinName,
      isOfficialTA: true,
      system: 'visceral',
      description: femaleMeta.description,
      wikipediaUrl: femaleMeta.wikipediaUrl,
      highYieldFact: femaleMeta.highYieldFact,
      mechanicalRole: femaleMeta.mechanicalRole,
      attachments: femaleMeta.attachments,
      innervation: femaleMeta.innervation,
      bloodSupply: femaleMeta.bloodSupply,
      commonPathology: femaleMeta.commonPathology,
      sections: [],
      relatedStructures: findRelatedZAnatomyStructures(meshName, 'visceral', systemsMap, cleanZAnatomyName, 5),
      githubSources: ['Z-Anatomy (Models-of-human-anatomy)', 'obophenotype/uberon', 'BodyParts3D / FMA'],
    };
  }

  const lexEntry = findDictionaryValue(lexicon, meshName);
  const latinName = lexEntry?.la || `${displayName} (Terminologia Anatomica)`;
  const isOfficialTA = Boolean(lexEntry?.official);

  const rawDef = findDictionaryValue(definitions, meshName);
  const parsed = parseZAnatomyDefinition(rawDef);

  let resolvedSystem: ZAnatomySystemKey = fallbackSystem;
  for (const [sysKey, list] of Object.entries(systemsMap)) {
    if (
      Array.isArray(list) &&
      (list.includes(meshName) ||
        list.includes(bare) ||
        list.includes(`(${bare})`))
    ) {
      resolvedSystem = sysKey as ZAnatomySystemKey;
      break;
    }
  }

  const ontologySpec = matchClinicalOntology(`${displayName} ${bare}`, resolvedSystem);

  const description =
    parsed.summary ||
    `${displayName} is an anatomical structure of the ${resolvedSystem} system, registered with surrounding musculoskeletal and neurovascular landmarks.`;

  const relatedStructures = findRelatedZAnatomyStructures(
    meshName,
    resolvedSystem,
    systemsMap,
    cleanZAnatomyName,
    6
  );

  const githubSources = ['Z-Anatomy (Models-of-human-anatomy)'];
  if (ontologySpec) {
    githubSources.push('BodyParts3D / FMA', 'obophenotype/uberon');
  }
  if (parsed.wikipediaUrl) {
    githubSources.push('Open Wikipedia Anatomy Reference');
  }

  return {
    rawName: meshName,
    displayName,
    latinName,
    isOfficialTA,
    system: resolvedSystem,
    description,
    wikipediaUrl: parsed.wikipediaUrl,
    highYieldFact: ontologySpec?.highYieldPearl || SYSTEM_HIGH_YIELD_HINTS[resolvedSystem],
    mechanicalRole:
      parsed.extractedFunction ||
      ontologySpec?.mechanicalRole ||
      `${resolvedSystem.toUpperCase()} anatomical component contributing to regional mechanical integrity and physiological homeostasis.`,
    attachments: parsed.extractedAttachments || ontologySpec?.attachments,
    innervation: parsed.extractedInnervation || ontologySpec?.innervation,
    bloodSupply: parsed.extractedBloodSupply || ontologySpec?.bloodSupply,
    commonPathology: parsed.extractedClinical || ontologySpec?.commonPathology,
    feneisCode: parsed.feneisCode,
    uberonId: ontologySpec?.uberonHint,
    fmaId: ontologySpec?.fmaHint,
    sections: parsed.sections,
    relatedStructures,
    githubSources,
  };
}

export function buildSearchableCatalog(
  systemsMap: Record<string, string[]>,
  lexicon: Record<string, ZAnatomyLexiconEntry>
): ZAnatomySearchEntry[] {
  const seen = new Set<string>();
  const entries: ZAnatomySearchEntry[] = [];

  for (const [sysKey, names] of Object.entries(systemsMap)) {
    if (!Array.isArray(names)) continue;
    const system = sysKey as ZAnatomySystemKey;
    for (const rawName of names) {
      if (!rawName || seen.has(rawName)) continue;
      seen.add(rawName);
      const displayName = cleanZAnatomyName(rawName);
      const lexEntry = findDictionaryValue(lexicon, rawName);
      entries.push({
        rawName,
        displayName,
        latinName: lexEntry?.la,
        official: lexEntry?.official,
        system,
      });
    }
  }

  for (const femaleEntry of FEMALE_REPRODUCTIVE_SEARCH_ENTRIES) {
    if (!seen.has(femaleEntry.rawName)) {
      seen.add(femaleEntry.rawName);
      entries.push(femaleEntry);
    }
  }

  return entries.sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export function searchZAnatomyCatalog(
  entries: ZAnatomySearchEntry[],
  query: string,
  limit = 12
): ZAnatomySearchEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return entries.slice(0, limit);

  const exactOrPrefix: ZAnatomySearchEntry[] = [];
  const contains: ZAnatomySearchEntry[] = [];

  for (const entry of entries) {
    const en = entry.displayName.toLowerCase();
    const la = (entry.latinName || '').toLowerCase();
    if (en.startsWith(q) || la.startsWith(q)) {
      exactOrPrefix.push(entry);
    } else if (en.includes(q) || la.includes(q) || entry.system.includes(q)) {
      contains.push(entry);
    }
    if (exactOrPrefix.length >= limit) break;
  }

  return [...exactOrPrefix, ...contains].slice(0, limit);
}
