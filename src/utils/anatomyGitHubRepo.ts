/**
 * OPEN-SOURCE GITHUB ANATOMY REPOSITORY ENRICHMENT ENGINE
 *
 * Aggregates structured anatomical, embryological, biomechanical, and clinical
 * data across open-source GitHub anatomical repositories & biomedical ontologies:
 * - Z-Anatomy (Z-Anatomy/Models-of-human-anatomy, CC BY-SA 4.0)
 * - BodyParts3D / Foundational Model of Anatomy (dbcls/bp3d & FMA)
 * - Uberon Multi-Species Anatomy Ontology (obophenotype/uberon)
 * - OpenStax Anatomy & Physiology + Free Exercise DB Biomechanics
 */

export interface AnatomySectionEntry {
  heading: string;
  content: string;
}

export interface RelatedStructureRef {
  rawName: string;
  displayName: string;
  relation: string;
}

export interface AnatomicalRegionClinicalSpec {
  pattern: RegExp;
  label: string;
  uberonHint?: string;
  fmaHint?: string;
  mechanicalRole: string;
  attachments: string;
  innervation: string;
  bloodSupply: string;
  commonPathology: string;
  highYieldPearl: string;
}

export const GITHUB_ANATOMY_REPOS = [
  'Z-Anatomy/Models-of-human-anatomy',
  'obophenotype/uberon',
  'dbcls/bp3d (FMA)',
  'openstax/anatomy-and-physiology',
] as const;

export const CLINICAL_ANATOMY_ONTOLOGY: AnatomicalRegionClinicalSpec[] = [
  // ================= CARDIOVASCULAR =================
  {
    pattern: /\b(left ventricle|ventricul(us|i) sinist|right ventricle|left atrium|right atrium|atrium|heart|mitral|tricuspid|aortic valve|pulmonary valve|papillary muscle|chordae)\b/i,
    label: 'Cardiac Pump & Valvular Apparatus',
    uberonHint: 'UBERON:0000948',
    fmaHint: 'FMA:7088',
    mechanicalRole:
      '4-chamber striated syncytial dual-pump converting ATP into pulsatile stroke volume via spiral myocardial torsion and sequential AV/semilunar valve closure.',
    attachments:
      'Anchored centrally in the middle mediastinum inside the fibrous pericardium; fibrous skeleton supports all four valve rings and electrically insulates atria from ventricles.',
    innervation:
      'Intrinsic SA/AV nodal pacemakers modulated by sympathetic cardioaccelerator fibers (T1–T4, NE at β1 receptors) and parasympathetic vagal fibers (CN X, ACh at M2 receptors).',
    bloodSupply:
      'Left (LAD, LCx) and Right Coronary Arteries filling predominantly during ventricular diastole; venous drainage via great/middle/small cardiac veins into the coronary sinus → right atrium.',
    commonPathology:
      'Acute coronary ischemia (LAD anterior wall MI, LCx lateral MI, RCA inferior MI), calcific aortic stenosis (concentric LVH), mitral regurgitation, papillary muscle rupture, and systolic HFrEF.',
    highYieldPearl:
      'Laplace Law (σ = P·r / 2h): Chronic pressure overload (HTN/AS) drives parallel sarcomere addition (concentric hypertrophy), whereas volume overload adds sarcomeres in series (eccentric dilation).',
  },
  {
    pattern: /\b(aorta|aortic arch|ascending aorta|descending aorta|abdominal aorta|brachiocephalic|subclavian|common carotid|internal carotid|external carotid|cerebral artery|basilar|vertebral artery|coeliac|celiac|mesenteric|renal artery|iliac artery|femoral artery|popliteal artery|tibial artery|radial artery|ulnar artery|brachial artery|axillary artery|coronary artery|dorsalis pedis|artery|arteria|arteries)\b/i,
    label: 'Systemic Arterial Conduit',
    uberonHint: 'UBERON:0001637',
    fmaHint: 'FMA:50720',
    mechanicalRole:
      'High-pressure elastic Windkessel & muscular resistance conduits distributing oxygenated blood across organ beds; compliant tunica media stores systolic elastic energy for diastolic runoff.',
    attachments:
      'Tri-layered vascular wall (endothelial tunica intima, smooth-muscle/elastin tunica media, collagenous vasa-vasorum tunica adventitia) tethered inside neurovascular sheaths.',
    innervation:
      'Sympathetic postganglionic vasomotor plexus (α1-adrenergic vasoconstriction); aortic arch & carotid sinus baroreceptors (CN IX/X) regulate systemic arterial tone.',
    bloodSupply:
      'Luminal nutrient diffusion into intima and inner media; large-vessel outer media & adventitia nourished by intramural vasa vasorum.',
    commonPathology:
      'Atherosclerotic plaque stenosis, aortic dissection (intimal tear into media), abdominal aortic aneurysm below renal arteries, thromboembolism, and peripheral arterial claudication.',
    highYieldPearl:
      'Poiseuille Law (Q ∝ ΔP·r⁴ / η·L): Small arteriolar radius changes produce fourth-power shifts in vascular resistance and regional organ perfusion.',
  },
  {
    pattern: /\b(vena cava|jugular|subclavian vein|brachiocephalic vein|hepatic portal|portal vein|splenic vein|mesenteric vein|azygos|saphenous|femoral vein|popliteal vein|basilic|cephalic|coronary sinus|dural venous|cavernous sinus|vein|vena|venous)\b/i,
    label: 'Systemic & Portal Venous Capacitance',
    uberonHint: 'UBERON:0001638',
    fmaHint: 'FMA:50723',
    mechanicalRole:
      'High-compliance, low-pressure (~60% unstressed blood volume) capacitance vessels utilizing one-way semilunar bicuspid valves, skeletal muscle pumps, and thoracic abdominothoracic pressure gradients for venous return.',
    attachments:
      'Paired venae comitantes alongside deep arteries within neurovascular compartments, or superficial subcutaneous drainage veins perforating deep fascia.',
    innervation:
      'Sympathetic α1 venoconstriction reduces venous capacitance to acutely shift stressed volume toward the right atrium (raising CVP and preload).',
    bloodSupply:
      'Adventitial vasa vasorum supplying thin smooth-muscle media (most vulnerable to hypoxic dilation under chronic stasis).',
    commonPathology:
      'Deep vein thrombosis (Virchow triad: stasis, endothelial injury, hypercoagulability) risking pulmonary embolism, portal hypertension varices (esophagus/caput medusae/rectum), and chronic venous insufficiency.',
    highYieldPearl:
      'Dural venous sinuses and emissary/angular facial veins lack valves—allowing retrograde spread of infection from the danger triangle of the face into the cavernous sinus (CN III/IV/V1/V2/VI).',
  },

  // ================= NERVOUS SYSTEM =================
  {
    pattern: /\b(precentral|postcentral|frontal lobe|parietal lobe|temporal lobe|occipital lobe|cerebr|cortex|hippocamp|amygdala|caudate|putamen|thalamus|hypothalamus|basal ganglia|corpus callosum|internal capsule|ventricle of brain|lateral ventricle|choroid plexus|insula)\b/i,
    label: 'Cerebral Hemisphere & Deep Nuclei',
    uberonHint: 'UBERON:0000955',
    fmaHint: 'FMA:50801',
    mechanicalRole:
      'Hierarchical cortical & subcortical neural integrator governing voluntary motor initiation (corticospinal UMN), somatosensory discrimination, memory consolidation, limbic homeostasis, and executive language.',
    attachments:
      'Suspended in CSF-filled subarachnoid space inside cranial fossae, partitioned by falx cerebri and tentorium cerebelli.',
    innervation:
      'Organized into somatotopic cortical columns (motor/sensory homunculus), corticostriatal-thalamocortical loops, and reciprocal monoaminergic brainstem projections.',
    bloodSupply:
      'Circle of Willis (ACA medial cortex/leg, MCA lateral cortex/face+arm & Broca/Wernicke, PCA occipital/visual cortex & midbrain) draining via bridging veins to dural sinuses.',
    commonPathology:
      'Ischemic MCA/ACA/PCA stroke, lenticulostriate lacunar infarct (internal capsule), middle meningeal epidural hematoma, subdural bridging-vein hemorrhage, and Alzheimer/Parkinson neurodegeneration.',
    highYieldPearl:
      'Motor homunculus somatotopy: MCA strokes cause contralateral face & upper-limb paralysis, whereas ACA strokes predominantly affect the contralateral lower extremity.',
  },
  {
    pattern: /\b(midbrain|pons|medulla|brainstem|cerebell|spinal cord|anterior horn|posterior horn|corticospinal|spinothalamic|dorsal column|gracile|cuneate|olive|collicul|peduncle)\b/i,
    label: 'Brainstem, Cerebellum & Spinal Conduits',
    uberonHint: 'UBERON:0002298',
    fmaHint: 'FMA:79876',
    mechanicalRole:
      'Long-tract sensory/motor relay and autonomic life-support core coordinating cranial nerve reflexes, respiratory rhythmogenesis, postural equilibrium, and segmental spinal motor output.',
    attachments:
      'Brainstem occupies the posterior cranial fossa anterior to cerebellum along the clivus; spinal cord extends from foramen magnum to conus medullaris (L1–L2) anchored by filum terminale & denticulate ligaments.',
    innervation:
      'Contains cranial nerve nuclei III–XII (midbrain III–IV, pons V–VIII, medulla IX–XII), corticospinal decussation at medullary pyramids, and dorsal column/spinothalamic sensory pathways.',
    bloodSupply:
      'Vertebrobasilar system (PICA, AICA, SCA, paramedian basilar perforators, anterior spinal artery, artery of Adamkiewicz); drainage via anterior/posterior spinal & petrosal venous plexuses.',
    commonPathology:
      'Lateral medullary (Wallenberg) PICA syndrome (ipsilateral Horner/ataxia, dysphagia, crossed pain/temp loss), medial medullary stroke (CN XII + contralateral hemiparesis), syringomyelia, and Brown-Séquard hemisection.',
    highYieldPearl:
      'Rule of 4s in the Brainstem: 4 midline structures begin with M (Motor pathway/MLF/Medial lemniscus/Motor nuclei III,IV,VI,XII) and 4 lateral structures begin with S (Spinocerebellar, Spinothalamic, Sensory V, Sympathetic tract).',
  },
  {
    pattern: /\b(olfactory|optic nerve|oculomotor|trochlear|trigeminal|abducens|facial nerve|vestibulocochlear|glossopharyngeal|vagus|accessory nerve|hypoglossal|brachial plexus|median nerve|ulnar nerve|radial nerve|axillary nerve|musculocutaneous|sciatic|femoral nerve|obturator nerve|tibial nerve|fibular nerve|phrenic|intercostal nerve|pudendal|saphenous nerve|sural|plantar nerve|cutaneous nerve|nerve|nervus|plexus)\b/i,
    label: 'Peripheral / Cranial Nerve Conduit',
    uberonHint: 'UBERON:0001021',
    fmaHint: 'FMA:65132',
    mechanicalRole:
      'Myelinated (Schwann-cell) axonal bundle propagating saltatory action potentials between CNS nuclei/anterior horn cells and target motor endplates or cutaneous mechanoreceptors.',
    attachments:
      'Protected hierarchically by endoneurium, perineurium (blood-nerve barrier), and epineurium; passes through characteristic osseofibrous tunnels and intermuscular septa.',
    innervation:
      'Carries efferent motor (GSE/SVE), afferent sensory (GSA/SSA), and/or preganglionic autonomic fibers along predictable dermatome & myotome maps.',
    bloodSupply:
      'Segmental vasa nervorum deriving from adjacent companion named arteries (e.g., deep brachial, axillary, median, or femoral arterial arcades).',
    commonPathology:
      'Entrapment/stretch neuropathies: carpal tunnel (median nerve), cubital tunnel/Guyon canal (ulnar nerve), spiral groove fracture (radial wrist drop), fibular neck fracture (common fibular foot drop), or CN palsies.',
    highYieldPearl:
      'Sunderland/Seddon Nerve Injury: Neuropraxia (focal demyelination, intact axon) recovers rapidly; Axonotmesis preserves endoneurium allowing ~1 mm/day axonal regeneration.',
  },

  // ================= SKELETAL & JOINTS =================
  {
    pattern: /\b(frontal bone|parietal|temporal bone|occipital bone|sphenoid|ethmoid|maxilla|mandible|zygomatic|nasal bone|lacrimal|vomer|palatine|cranium|skull|hyoid)\b/i,
    label: 'Craniofacial Skeleton & Vault',
    uberonHint: 'UBERON:0003128',
    fmaHint: 'FMA:5018',
    mechanicalRole:
      'Fused intramembranous & endochondral vault enclosing the brain, cranial nerves, and special-sense organs while transmitting masticatory forces across sutures.',
    attachments:
      'Articulates along serrated cranial sutures (coronal, sagittal, lambdoid, squamous) and the bilateral temporomandibular joints (TMJ); anchors muscles of facial expression and mastication.',
    innervation:
      'Periosteum and dura innervated by trigeminal nerve (CN V1/V2/V3) anteriorly/laterally and C2/C3/vagal meningeal branches posteriorly.',
    bloodSupply:
      'Middle meningeal artery (branch of maxillary artery) externally along the inner table, internal carotid/ophthalmic branches centrally, and diploic emissary veins.',
    commonPathology:
      'Pterion fracture tearing the middle meningeal artery (epidural hematoma with lucid interval), basilar skull fracture (CSF rhinorrhea/otorrhea, Battle sign), and Le Fort midface fractures.',
    highYieldPearl:
      'Foramina Triad of the Middle Cranial Fossa: Rotundum (V2 maxillary), Ovale (V3 mandibular), and Spinosum (middle meningeal artery) align rostrocaudally along the sphenoid.',
  },
  {
    pattern: /\b(atlas|axis|vertebra|sacrum|coccyx|intervertebral|sternum|manubrium|xiphoid|rib|costal|clavicle|scapula)\b/i,
    label: 'Axial & Pectoral Girdle Framework',
    uberonHint: 'UBERON:0002097',
    fmaHint: 'FMA:7165',
    mechanicalRole:
      'Load-bearing articulated axial pillar and costal bellows housing the spinal cord, cardiopulmonary organs, and transmitting upper-limb ground/leverage forces to the trunk.',
    attachments:
      'Stabilized by anterior/posterior longitudinal ligaments, ligamentum flavum, interspinous ligaments, costovertebral capsules, and claviculosternal/acromioclavicular joints.',
    innervation:
      'Recurrent meningeal (sinuvertebral) nerves innervate outer annulus fibrosus & periosteum; facet joints supplied by medial branches of posterior rami.',
    bloodSupply:
      'Segmental intercostal, lumbar, vertebral, and internal thoracic arterial arcades draining into Batson valveless paravertebral venous plexus.',
    commonPathology:
      'Posterolateral L4–L5 or L5–S1 disc herniation compressing lower nerve root, Jefferson C1 burst fracture, Hangman C2 spondylolisthesis, rib fracture neurovascular bundle injury, and clavicular middle-third fracture.',
    highYieldPearl:
      'Valveless Batson venous plexus communicates freely between pelvic viscera, vertebral bodies, and cranial dural sinuses—explaining vertebral osteomyelitis and prostatic/breast osseous metastases.',
  },
  {
    pattern: /\b(humerus|radius|ulna|carpal|scaphoid|lunate|triquetrum|pisiform|trapezium|trapezoid|capitate|hamate|metacarpal|phalanx|femur|patella|tibia|fibula|tarsal|talus|calcaneus|navicular|cuboid|cuneiform|metatarsal|hip bone|ilium|ischium|pubis)\b/i,
    label: 'Appendicular Lever Bone',
    uberonHint: 'UBERON:0002481',
    fmaHint: 'FMA:24014',
    mechanicalRole:
      'Rigid Wolff-law mineralized trabecular-cortical strut acting as a Class I/III biomechanical lever across diarthrodial joints to convert muscle tension into locomotion and grip torque.',
    attachments:
      'Periosteal Sharpey fibers anchor tendinous entheses, interosseous membranes, joint capsules, and stabilizing collateral ligaments.',
    innervation:
      'Hilton Law: The nerve supplying a muscle crossing a joint also innervates both the joint capsule and overlying skin; periosteum is richly innervated by unmyelinated C-fibers.',
    bloodSupply:
      'Nutrient diaphyseal artery entering obliquely through the nutrient foramen, plus metaphyseal-epiphyseal periarticular anastomotic rings.',
    commonPathology:
      'Retrograde blood supply avascular necrosis (scaphoid waist, femoral head after femoral neck fracture, talar neck), distal radius Colles fracture, and supracondylar humeral fracture.',
    highYieldPearl:
      'Retrograde Arterial Supply Board Rule: Scaphoid (distal-to-proximal radial branch), Femoral Head (medial femoral circumflex retinacular vessels), and Talar Dome carry high risk of proximal pole avascular necrosis after fracture.',
  },
  {
    pattern: /\b(ligament|meniscus|capsule|labrum|retinaculum|disc|symphysis|bursa|aponeurosis|tendon|membrane|fascia)\b/i,
    label: 'Articular Stabilizer, Sheath & Dense Connective Matrix',
    uberonHint: 'UBERON:0000211',
    fmaHint: 'FMA:30318',
    mechanicalRole:
      'Anisotropic Type I collagen tension-band & hydrostatic synovial interface guiding joint kinematics, preventing pathologic translation, and compartmentalizing neurovascular bundles.',
    attachments:
      'Bridges opposing articular cortices or wraps muscle bellies into low-friction osteofascial gliding compartments.',
    innervation:
      'Ruffini corpuscles, Pacinian mechanoreceptors, and free nociceptors mediate joint proprioception and protective stretch reflexes.',
    bloodSupply:
      'Generally hypovascular/avascular centrally (e.g., inner meniscus, central articular disc); peripheral capsular/enthesis zones rely on synovial diffusion and epiligamentous vessels.',
    commonPathology:
      'ACL/MCL/medial meniscus unhappy triad, ankle inversion ATFL sprain, adhesive capsulitis, Dupuytren palmar fascial contracture, and acute compartment syndrome.',
    highYieldPearl:
      'ACL prevents anterior tibial translation and internal rotation relative to the femur (tested by Lachman), whereas PCL prevents posterior tibial sag.',
  },

  // ================= MUSCULAR SYSTEM =================
  {
    pattern: /\b(pectoralis|deltoid(?:s|eus)?|supraspinatus|infraspinatus|teres|subscapularis|trapezius|traps|latissimus|rhomboid(?:s|eus)?|levator scapulae|serratus|rotator cuff)\b/i,
    label: 'Shoulder & Scapular Prime Mover',
    uberonHint: 'UBERON:0001482',
    fmaHint: 'FMA:37370',
    mechanicalRole:
      'Multi-planar glenohumeral & scapulothoracic actuator coordinating force couples (rotator cuff concavity-compression + upward scapular rotation) to position the hand across 3D space.',
    attachments:
      'Bridges clavicle, sternum, thoracic/cervical spinous processes, and ribs onto the scapula and proximal humeral greater/lesser tubercles or intertubercular sulcus.',
    innervation:
      'Brachial plexus branches & spinal accessory nerve (CN XI for trapezius, C5–C7 long thoracic for serratus anterior, suprascapular/axillary/thoracodorsal/pectoral nerves).',
    bloodSupply:
      'Thoracoacromial, circumflex humeral, suprascapular, circumflex scapular, and thoracodorsal branches of the subclavian-axillary arterial axis.',
    commonPathology:
      'Rotator cuff impingement/supraspinatus tear, winged scapula (long thoracic nerve palsy during axillary dissection or trauma), and axillary nerve deltoid atrophy after surgical neck fracture.',
    highYieldPearl:
      'Rotator Cuff (SITS): Supraspinatus initiates 0–15° abduction (suprascapular n.); Infraspinatus & Teres Minor externally rotate; Subscapularis internally rotates onto the lesser tubercle.',
  },
  {
    pattern: /\b(biceps(?:\s+brachii)?(?!\s+femoris)|brachialis|coracobrachialis|triceps(?:\s+brachii)?(?!\s+surae)|anconeus|pronator|flexor carpi|flexor digitorum|extensor carpi|extensor digitorum|brachioradialis|supinator|forearm|thenar|hypothenar|lumbrical|interossei|pollicis)\b/i,
    label: 'Upper-Limb Flexor / Extensor Actuator',
    uberonHint: 'UBERON:0004469',
    fmaHint: 'FMA:37664',
    mechanicalRole:
      'Lever-arm torque generator producing elbow flexion/supination, pronation, and high-dexterity intrinsic & extrinsic wrist/digital precision grip.',
    attachments:
      'Anterior flexors typically arise near the medial humeral epicondyle; posterior extensors arise near the lateral epicondyle or interosseous membrane before inserting on phalanges/metacarpals.',
    innervation:
      'Compartment Rule: Musculocutaneous (anterior arm), Radial (all posterior arm/forearm extensors), Median (most anterior forearm flexors & recurrent branch to thenar LOAF), Ulnar (FCU, medial FDP, most hand intrinsics).',
    bloodSupply:
      'Brachial, deep brachial (profunda brachii), radial, ulnar, and common/anterior/posterior interosseous arteries forming superficial and deep palmar arches.',
    commonPathology:
      'Lateral epicondylitis (ECRB tennis elbow), median nerve carpal tunnel syndrome (thenar atrophy), ulnar claw hand / Froment sign, and spiral groove radial nerve wrist drop.',
    highYieldPearl:
      'Hand LOAF Muscles (Median Nerve): 1st & 2nd Lumbricals, Opponens pollicis, Abductor pollicis brevis, Flexor pollicis brevis. All interossei (PAD/DAB) are Ulnar (C8–T1).',
  },
  {
    pattern: /\b(glute(?:us|al|als|s)?|piriformis|iliopsoas|psoas|iliacus|rectus femoris|vastus|quadriceps|sartorius|biceps femoris|semitendinosus|semimembranosus|hamstrings?|adductor(?:s|es)?|gracilis|pectineus|tensor fasciae latae|gastrocnemius|soleus|calves|calf|triceps surae|tibialis|fibularis|peroneus|hallucis|calcaneal tendon)\b/i,
    label: 'Lower-Limb Locomotor & Postural Actuator',
    uberonHint: 'UBERON:0004468',
    fmaHint: 'FMA:50208',
    mechanicalRole:
      'High-power bipedal stride & anti-gravity stabilizer generating hip extension/abduction (preventing Trendelenburg drop), knee extension/flexion, and plantar/dorsiflexion propulsion.',
    attachments:
      'Links iliac crest, pubic ramus, and ischial tuberosity across hip/knee/ankle joints to femoral trochanters/linea aspera, tibial tuberosity, fibular head, and calcaneus.',
    innervation:
      'Superior/Inferior gluteal nerves (gluteals), Femoral nerve (anterior thigh quads/hip flexors), Obturator nerve (medial adductors), Sciatic/Tibial/Common Fibular (posterior thigh & all leg compartments).',
    bloodSupply:
      'Gluteal, profunda femoris, femoral, popliteal, anterior tibial, posterior tibial, and fibular arteries.',
    commonPathology:
      'Trendelenburg gait (superior gluteal nerve lesion), patellar tendonitis, hamstring strain, Achilles tendon rupture, compartment syndrome, and common fibular nerve foot drop.',
    highYieldPearl:
      'Gluteus Medius & Minimus (Superior Gluteal Nerve L4–S1) abduct the weight-bearing hip to keep the contralateral pelvis level—droop occurs on the side OPPOSITE the weak nerve.',
  },
  {
    pattern: /\b(diaphragm|intercostal|rectus abdominis|abdominals?|obliques?|transversus abdominis|erector spinae|iliocostalis|longissimus|spinalis|sternocleidomastoid|scalene|masseter|temporalis|pterygoid|orbicularis|digastric|mylohyoid)\b/i,
    label: 'Respiratory, Trunk & Craniofacial Actuator',
    uberonHint: 'UBERON:0001103',
    fmaHint: 'FMA:13295',
    mechanicalRole:
      'Generates thoracoabdominal pressure gradients for ventilation, Valsalva stabilization, vertebral extension, cervical rotation, and temporomandibular mastication torque.',
    attachments:
      'Anchors to xiphoid process, costal cartilages, linea alba, iliac crest, thoracolumbar fascia, or cranial arches.',
    innervation:
      'Phrenic nerve (C3–C5 diaphragm), intercostal nerves (T1–T11), dorsal rami (deep back erectors), CN V3 (mastication), and CN VII (facial expression).',
    bloodSupply:
      'Superior/inferior epigastric, musculophrenic, pericardiacophrenic, posterior intercostal, and maxillary/facial arterial arcades.',
    commonPathology:
      'Referred C3–C5 diaphragmatic shoulder pain (Kehr sign), abdominal diastasis/incisional hernia, torticollis, and Bell CN VII palsy.',
    highYieldPearl:
      'Diaphragm Apertures (Caval, Esophageal, Aortic): T8 (IVC + right phrenic), T10 (Esophagus + vagal trunks), T12 (Aorta + thoracic duct + azygos vein).',
  },

  // ================= VISCERAL, RESPIRATORY & LYMPHATIC =================
  {
    pattern: /\b(lung|bronch|trachea|larynx|arytenoid|cricoid|thyroid cartilage|epiglottis|pleura|alveol)\b/i,
    label: 'Airway & Pulmonary Gas-Exchange Organ',
    uberonHint: 'UBERON:0002048',
    fmaHint: 'FMA:7195',
    mechanicalRole:
      'Low-resistance conducting & elastic parenchymal interface optimizing Fick alveolar-capillary gas diffusion (O2 loading / CO2 elimination) and mucociliary clearance.',
    attachments:
      'Hilum suspends pulmonary root within pleural cavity; hyaline C-rings (trachea) and cartilaginous plates maintain patency down to segmental bronchi.',
    innervation:
      'Pulmonary plexus: vagal parasympathetic bronchoconstriction & secretomotor (CN X); sympathetic β2 bronchodilation.',
    bloodSupply:
      'Dual circulation: Deoxygenated pulmonary arteries (gas exchange) + systemic bronchial arteries off thoracic aorta (nourishing airway wall stroma).',
    commonPathology:
      'Right mainstem foreign-body aspiration (wider, shorter, more vertical), apical Pancoast tumor (brachial plexus/Horner syndrome), COPD/emphysema elastin loss, and PE.',
    highYieldPearl:
      'Anatomical Right vs. Left Lung: Right has 3 lobes + horizontal/oblique fissures (epa-arterial bronchus); Left has 2 lobes + lingula + cardiac notch.',
  },
  {
    pattern: /\b(liver|gallbladder|bile duct|cystic|stomach|duodenum|jejunum|ileum|colon|caecum|cecum|appendix|rectum|pancreas|omentum|mesentery|oesophagus|esophagus|pharynx)\b/i,
    label: 'Gastrointestinal & Hepatobiliary Viscerus',
    uberonHint: 'UBERON:0002107',
    fmaHint: 'FMA:7197',
    mechanicalRole:
      'Peristaltic enzymatic hydrolysis, bile-emulsified nutrient absorption, portal first-pass hepatic detoxification, endocrine/exocrine secretion, and water/electrolyte recovery.',
    attachments:
      'Peritoneal or secondarily retroperitoneal (SAD PUCKER) anchored by hepatoduodenal ligament, root of the mesentery, falciform ligament, and greater omentum.',
    innervation:
      'Enteric nervous system (Auerbach myenteric peristalsis + Meissner submucosal secretion) modulated by vagal (CN X foregut/midgut), pelvic splanchnic (S2–S4 hindgut), and thoracic/lumbar splanchnic sympathetic ganglia.',
    bloodSupply:
      'Embryologic Triad: Foregut = Celiac Trunk; Midgut = Superior Mesenteric Artery (SMA); Hindgut = Inferior Mesenteric Artery (IMA); venous drainage into hepatic portal vein → IVC.',
    commonPathology:
      'Acute appendicitis (McBurney point visceral → parietal shift), gallstone impaction at cystic duct/ampulla of Vater, splenic flexure watershed ischemia (Griffith point), and duodenal ulcer eroding gastroduodenal artery.',
    highYieldPearl:
      'Hepatoduodenal Ligament (Pringle Maneuver): Contains Portal Vein posteriorly, Hepatic Artery proper anteromedially, and Common Bile Duct anterolaterally.',
  },
  {
    pattern: /\b(kidney|renal|ureter|urinary bladder|urethra|nephron)\b/i,
    label: 'Renal Filtration & Urinary Conduit',
    uberonHint: 'UBERON:0002113',
    fmaHint: 'FMA:7203',
    mechanicalRole:
      'Ultrafiltration, countercurrent medullary solute concentration, acid-base HCO3-/H+ homeostasis, RAAS volume sensing, and low-pressure compliant micturition reservoir.',
    attachments:
      'Retroperitoneal inside Gerota renal fascia and perirenal fat (T12–L3; right slightly lower under liver); bladder lies extraperitoneally behind pubic symphysis.',
    innervation:
      'Renal sympathetic plexus (T10–L1 renin release & afferent/efferent tone); bladder detrusor controlled by parasympathetic pelvic splanchnic (S2–S4) and sympathetic hypogastric (T11–L2).',
    bloodSupply:
      'Direct abdominal aorta renal arteries dividing into 5 end-arterial segmental branches; left renal vein passes anterior to aorta underneath SMA (Nutcracker site).',
    commonPathology:
      'Nephrolithiasis impaction at 3 physiologic constrictions (UPJ, pelvic brim crossing iliac vessels, UVJ), renal colic radiating Loin-to-Groin, and acute tubular necrosis.',
    highYieldPearl:
      'Three Sites of Ureteral Calculus Impaction: (1) Ureteropelvic junction (UPJ), (2) Pelvic brim over common iliac bifurcation, (3) Ureterovesical junction (UVJ) — "Water (ureter) under the bridge (uterine a. / vas deferens)".',
  },
  {
    pattern: /\b(mammary|breast|areola|lactiferous|cooper)\b/i,
    label: 'Mammary Gland & Superficial Thoracic Fascia',
    uberonHint: 'UBERON:0001911',
    fmaHint: 'FMA:9601',
    mechanicalRole:
      'Modified apocrine tubuloalveolar secretory gland anchored to pectoralis major deep fascia across ribs 2–6 via Cooper suspensory ligaments.',
    attachments:
      'Rests on pectoralis major & serratus anterior fascia across retromammary space; superolateral axillary tail of Spence pierces axillary fascia.',
    innervation:
      'Anterior and lateral cutaneous branches of 2nd–6th intercostal nerves (T4 supplies nipple-areolar complex).',
    bloodSupply:
      'Internal thoracic medial mammary perforators (~60%), lateral thoracic & thoracoacromial branches of axillary artery, posterior intercostals.',
    commonPathology:
      'Invasive ductal carcinoma (Cooper ligament dimpling / peau d’orange dermal lymphatic edema), fibroadenoma, fibrocystic change, and lactational mastitis.',
    highYieldPearl:
      'Lymphatic drainage: >75% laterally to pectoral → central → apical axillary nodes; medial quadrants drain to parasternal internal thoracic nodes.',
  },
  {
    pattern: /\b(uterus|uterine|cervix|vagina|ovary|ovarian|fallopian|fimbriae|infundibulum|ampulla|broad-ligament|cardinal-ligaments|uterosacral-ligaments|round-ligaments|prostate|testis|epididymis|seminal vesicle|ejaculatory|ductus deferens|penis|corpus cavernosum)\b/i,
    label: 'Pelvic Reproductive Viscerus',
    uberonHint: 'UBERON:0000995',
    fmaHint: 'FMA:17558',
    mechanicalRole:
      'Gametogenesis, steroidogenesis, cyclical endometrial/myometrial remodeling or prostatic/seminal transport across the pelvic floor levator ani sling.',
    attachments:
      'Supported by broad/cardinal/uterosacral ligaments (female) or endopelvic fascia & spermatic cord inside the deep/superficial inguinal canal (male).',
    innervation:
      'Inferior hypogastric (pelvic) autonomic plexus + S2–S4 pudendal somatic innervation of the pelvic floor and external genitalia.',
    bloodSupply:
      'Internal iliac visceral branches (uterine, vaginal, inferior vesical) + direct abdominal aortic gonadal arteries (ovarian / testicular); venous drainage asymmetrical (left gonadal → left renal vein, right gonadal → IVC).',
    commonPathology:
      'Ampullary ectopic pregnancy, uterine fibroids/cervical CIN at transformation zone, BPH transition zone urinary obstruction vs. peripheral zone adenocarcinoma, and left-sided varicocele.',
    highYieldPearl:
      'Lymphatic Drainage Split: Gonads (ovaries/testes) drain retroperitoneally to PARA-AORTIC nodes; lower uterus, bladder, prostate & upper vagina drain to INTERNAL/EXTERNAL ILIAC nodes; superficial perineum drains to SUPERFICIAL INGUINAL nodes.',
  },
  {
    pattern: /\b(spleen|thymus|lymph|node|tonsil|adenoid|thoracic duct|cisterna chyli|pituitary|adenohypophysis|neurohypophysis|thyroid|parathyroid|suprarenal|adrenal|pineal)\b/i,
    label: 'Endocrine, Hematolymphoid & Immune Organ',
    uberonHint: 'UBERON:0002106',
    fmaHint: 'FMA:7196',
    mechanicalRole:
      'Immune surveillance, encapsulated antigen presentation, RBC filtration, chylomicron transport, or feedback-regulated systemic hormone secretion.',
    attachments:
      'Anchored along vascular pedicles, mediastinal fascial planes, or retroperitoneal/intraperitoneal suspensory ligaments (splenorenal, gastrosplenic).',
    innervation:
      'Celiac, cervical, or prevertebral autonomic plexuses regulating capsular tone, blood flow, and neuroendocrine release (preganglionic sympathetic fibers directly innervate adrenal medulla chromaffin cells).',
    bloodSupply:
      'High-perfusion fenestrated capillary sinusoidal networks: splenic, superior/inferior thyroid, adrenal, or segmental nodal arteries.',
    commonPathology:
      'Rib 9–11 fracture splenic rupture, thoracic duct injury causing chylothorax, recurrent laryngeal nerve damage during thyroidectomy, and Virchow supraclavicular node metastasis.',
    highYieldPearl:
      'Thoracic Duct Drainage: Drains lymph from the entire body EXCEPT right head/neck, right upper limb, and right thorax (which drain to the right lymphatic duct); enters the left venous angle (IJV + subclavian vein).',
  },
];

export function extractFeneisCode(rawDef?: string): string | undefined {
  if (!rawDef) return undefined;
  const match = rawDef.match(/\bFeneis\s+([0-9]+(?:\.[0-9]+)?[a-zA-Z]?)\b/i);
  return match ? `Feneis ${match[1]}` : undefined;
}

export function extractDefinitionSections(rawDef?: string): {
  summary: string;
  sections: AnatomySectionEntry[];
  wikipediaUrl?: string;
  feneisCode?: string;
  extractedInnervation?: string;
  extractedBloodSupply?: string;
  extractedAttachments?: string;
  extractedFunction?: string;
  extractedClinical?: string;
} {
  if (!rawDef || !rawDef.trim()) {
    return { summary: '', sections: [] };
  }

  let wikipediaUrl: string | undefined;
  const urlMatch = rawDef.match(/https?:\/\/[^\s]+/i);
  if (urlMatch) {
    wikipediaUrl = urlMatch[0].replace(/[),.;]+$/, '');
  }

  const feneisCode = extractFeneisCode(rawDef);

  const withoutUrl = rawDef.replace(/https?:\/\/[^\s]+/gi, '').trim();
  const headingRegex = /(={2,4})\s*([^=]+?)\s*\1/g;

  const sections: AnatomySectionEntry[] = [];
  const matches = [...withoutUrl.matchAll(headingRegex)];

  let leadSummary = '';
  if (matches.length === 0) {
    leadSummary = withoutUrl.replace(/\s+/g, ' ').trim();
  } else {
    leadSummary = withoutUrl.slice(0, matches[0].index).replace(/\s+/g, ' ').trim();
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i];
      const heading = m[2].trim();
      const bodyStart = (m.index || 0) + m[0].length;
      const bodyEnd = i + 1 < matches.length ? matches[i + 1].index : withoutUrl.length;
      const content = withoutUrl.slice(bodyStart, bodyEnd).replace(/\s+/g, ' ').trim();
      if (content) {
        sections.push({ heading, content });
      }
    }
  }

  // Backward-compatible combined single-line summary string if needed
  const flatSummary =
    leadSummary ||
    sections.map((s) => `${s.heading}: ${s.content}`).join(' ') ||
    '';

  let extractedInnervation: string | undefined;
  let extractedBloodSupply: string | undefined;
  let extractedAttachments: string | undefined;
  let extractedFunction: string | undefined;
  let extractedClinical: string | undefined;

  for (const sec of sections) {
    const h = sec.heading.toLowerCase();
    if (/innervat|nerve/i.test(h) && !extractedInnervation) {
      extractedInnervation = sec.content;
    } else if (/blood|vascular|arter|vein/i.test(h) && !extractedBloodSupply) {
      extractedBloodSupply = sec.content;
    } else if (/origin|insertion|attach|relation|course|structure|anatomy/i.test(h) && !extractedAttachments) {
      extractedAttachments = sec.content;
    } else if (/function|action|role/i.test(h) && !extractedFunction) {
      extractedFunction = sec.content;
    } else if (/clinical|injury|tear|pathology|significance|variation/i.test(h) && !extractedClinical) {
      extractedClinical = sec.content;
    }
  }

  return {
    summary: flatSummary,
    sections,
    wikipediaUrl,
    feneisCode,
    extractedInnervation,
    extractedBloodSupply,
    extractedAttachments,
    extractedFunction,
    extractedClinical,
  };
}

export function matchClinicalOntology(
  structureName: string,
  systemName = ''
): AnatomicalRegionClinicalSpec | null {
  const haystack = `${structureName} ${systemName}`;
  for (const spec of CLINICAL_ANATOMY_ONTOLOGY) {
    if (spec.pattern.test(haystack)) {
      return spec;
    }
  }
  return null;
}

const RELATION_STOPWORDS = new Set([
  'the',
  'of',
  'and',
  'in',
  'to',
  'left',
  'right',
  'part',
  'branch',
  'division',
  'anterior',
  'posterior',
  'superior',
  'inferior',
  'medial',
  'lateral',
  'superficial',
  'deep',
  'head',
  'muscle',
  'bone',
  'nerve',
  'artery',
  'vein',
  'ligament',
  'nodes',
  'node',
]);

export function findRelatedZAnatomyStructures(
  targetRawName: string,
  systemKey: string,
  systemsMap: Record<string, string[]>,
  cleanNameFn: (s: string) => string,
  limit = 6
): RelatedStructureRef[] {
  const cleanTarget = cleanNameFn(targetRawName).toLowerCase();
  const rootTokens = cleanTarget
    .replace(/\((left|right)\)/g, '')
    .split(/[^a-z0-9]+/i)
    .map((t) => t.trim())
    .filter((t) => t.length >= 4 && !RELATION_STOPWORDS.has(t));

  const seenClean = new Set<string>([cleanTarget.replace(/\s*\((left|right)\)$/i, '')]);
  const results: RelatedStructureRef[] = [];

  const scanList = (list: string[], relationLabel: string) => {
    for (const candidate of list) {
      if (results.length >= limit) break;
      const cDisplay = cleanNameFn(candidate);
      const cBase = cDisplay.toLowerCase().replace(/\s*\((left|right)\)$/i, '');
      if (seenClean.has(cBase)) continue;
      if (rootTokens.some((tok) => cBase.includes(tok))) {
        seenClean.add(cBase);
        results.push({
          rawName: candidate,
          displayName: cDisplay,
          relation: relationLabel,
        });
      }
    }
  };

  // 1. Check same anatomical system first
  if (Array.isArray(systemsMap[systemKey])) {
    scanList(systemsMap[systemKey], `Same system (${systemKey})`);
  }

  // 2. Check cross-system neurovascular / articular connections (e.g., radial nerve <-> radial artery <-> radius)
  for (const [sys, list] of Object.entries(systemsMap)) {
    if (sys === systemKey || !Array.isArray(list)) continue;
    scanList(list, `Related (${sys})`);
    if (results.length >= limit) break;
  }

  return results.slice(0, limit);
}

/**
 * Normalizes an EBI OLS4 API response (`obophenotype/uberon` or `FMA`)
 * into compact ontology metadata without leaking errors if empty.
 */
export function normalizeOlsOntologyResponse(payload: any): {
  uberonId?: string;
  fmaId?: string;
  ontologyDescription?: string;
} {
  try {
    const docs = payload?.response?.docs;
    if (!Array.isArray(docs) || docs.length === 0) return {};

    let uberonId: string | undefined;
    let fmaId: string | undefined;
    let ontologyDescription: string | undefined;

    for (const doc of docs) {
      const oboId = typeof doc?.obo_id === 'string' ? doc.obo_id.trim() : '';
      const shortForm = typeof doc?.short_form === 'string' ? doc.short_form.trim() : '';
      const ont = typeof doc?.ontology_name === 'string' ? doc.ontology_name.toLowerCase() : '';

      if ((ont === 'uberon' || oboId.startsWith('UBERON:')) && !uberonId) {
        uberonId = oboId || shortForm.replace('_', ':');
      }
      if ((ont === 'fma' || oboId.startsWith('FMA:')) && !fmaId) {
        fmaId = oboId || shortForm.replace('_', ':');
      }

      if (!ontologyDescription && Array.isArray(doc?.description) && doc.description[0]) {
        const cleanDesc = String(doc.description[0]).replace(/\s+/g, ' ').trim();
        if (cleanDesc.length >= 25) {
          ontologyDescription = cleanDesc;
        }
      }
    }

    return { uberonId, fmaId, ontologyDescription };
  } catch {
    return {};
  }
}

export function extractWikipediaSlug(wikipediaUrl?: string): string | null {
  if (!wikipediaUrl) return null;
  const match = wikipediaUrl.match(/wikipedia\.org\/wiki\/([^#?\s]+)/i);
  return match ? match[1] : null;
}
