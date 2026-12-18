/**
 * CURATED FEMALE ANATOMY & SEXUAL DIMORPHISM MODULE
 *
 * Curates clinically essential female anatomy from open-source repositories
 * instead of blindly duplicating male geometry:
 * - HuBMAP Human Reference Atlas (Visible Human Female, CC BY 4.0) via organui/uterus-3d
 * - Z-Anatomy / BodyParts3D skeletal & muscular sexual dimorphism anthropometry
 * - Terminologia Anatomica (TA98), UBERON & FMA clinical cross-references
 */

export type BodySexMode = 'male' | 'female';

export interface FemaleStructureSpec {
  id: string;
  meshNodeNames: string[];
  displayName: string;
  latinName: string;
  group:
    | 'Uterus & Cervix'
    | 'Uterine Tubes & Ovaries'
    | 'Pelvic Ligaments'
    | 'Uterine Vasculature'
    | 'Anterior Thoracic (Mammary)'
    | 'Adjacent Pelvic Viscera';
  system: 'visceral' | 'cardiovascular' | 'skeletal';
  ontologyIds: string[];
  uberonId?: string;
  fmaId?: string;
  description: string;
  mechanicalRole: string;
  attachments: string;
  innervation: string;
  bloodSupply: string;
  commonPathology: string;
  highYieldFact: string;
  wikipediaUrl: string;
}

export interface SexualDimorphismComparison {
  feature: string;
  femaleAnatomy: string;
  maleAnatomy: string;
  clinicalRelevance: string;
}

export const FEMALE_HRA_STRUCTURES: FemaleStructureSpec[] = [
  {
    id: 'body',
    meshNodeNames: ['body', 'Uterus'],
    displayName: 'Body of uterus',
    latinName: 'Corpus uteri',
    group: 'Uterus & Cervix',
    system: 'visceral',
    ontologyIds: ['UBERON:0009853', 'FMA:17558'],
    uberonId: 'UBERON:0009853',
    fmaId: 'FMA:17558',
    description:
      'Thick-walled pear-shaped fibromuscular uterine corpus segmented from the Visible Human Female, positioned anteverted and anteflexed above the urinary bladder.',
    mechanicalRole:
      'Cyclical hormone-responsive endometrial implantation bed and coordinated three-layer myometrial expulsive pump during parturition.',
    attachments:
      'Supported by cardinal (transverse cervical), uterosacral, broad (mesometrium), and round ligaments over the levator ani pelvic diaphragm.',
    innervation:
      'Uterovaginal autonomic plexus (T12–L2 sympathetic hypogastric; S2–S4 pelvic splanchnic visceral afferents above the pelvic pain line).',
    bloodSupply:
      'Uterine arteries (internal iliac anterior division) forming arcuate, radial, and spiral endometrial arterioles; anastomoses with ovarian artery.',
    commonPathology:
      'Leiomyomas (uterine fibroids), adenomyosis, endometriosis, endometrial carcinoma, and placental abruption.',
    highYieldFact:
      'Normally anteverted (cervix tilted forward relative to vagina) and anteflexed (body bent forward relative to cervix) over the bladder dome.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Uterus',
  },
  {
    id: 'fundus',
    meshNodeNames: ['fundus'],
    displayName: 'Fundus of uterus',
    latinName: 'Fundus uteri',
    group: 'Uterus & Cervix',
    system: 'visceral',
    ontologyIds: ['FMA:17561', 'UBERON:0009853'],
    uberonId: 'UBERON:0009853',
    fmaId: 'FMA:17561',
    description:
      'Rounded superior dome of the uterus situated above the bilateral utero-tubal ostia (cornua).',
    mechanicalRole:
      'Initiates downward peristaltic pacemaker contraction waves during labor and expands into the abdominal cavity during gestation.',
    attachments:
      'Peritoneal serosal dome continuous anteriorly with vesicouterine pouch and laterally with broad ligament.',
    innervation:
      'Thoracolumbar T11–L1 visceral pain afferents ascending via superior hypogastric plexus.',
    bloodSupply:
      'Anastomotic arcade between superior ascending uterine artery branches and medial ovarian artery branches.',
    commonPathology:
      'Fundal subserosal leiomyoma, postpartum uterine atony (assessed clinically via bimanual fundal massage), and fundal placental implantation.',
    highYieldFact:
      'In obstetrics, symphysis-fundal height in centimeters roughly tracks gestational age in weeks between 20 and 36 weeks.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Fundus_(uterus)',
  },
  {
    id: 'cornua',
    meshNodeNames: ['cornua', 'tubal-ostia'],
    displayName: 'Uterine cornua & tubal ostia',
    latinName: 'Cornu uteri / Ostium uterinum tubae',
    group: 'Uterus & Cervix',
    system: 'visceral',
    ontologyIds: ['FMA:77049'],
    fmaId: 'FMA:77049',
    description:
      'Superolateral horns of the uterine corpus where the intramural fallopian tubes, round ligaments, and proper ovarian ligaments converge.',
    mechanicalRole:
      'Structural junction transmitting ovulated oocytes from the fallopian lumen into the uterine cavity.',
    attachments:
      'Triple attachment convergence: uterine tube superiorly, round ligament anteroinferiorly, ovarian ligament posteroinferiorly.',
    innervation:
      'Shared utero-ovarian autonomic plexus fibers.',
    bloodSupply:
      'Sampson utero-ovarian anastomotic arterial junction.',
    commonPathology:
      'Cornual/interstitial ectopic pregnancy (high hemorrhage risk due to delayed myometrial distensibility) and septate/bicornuate Müllerian duct anomalies.',
    highYieldFact:
      'Anteriorly the round ligament attaches below the fallopian tube, whereas posteriorly the ovarian ligament sits at the cornu.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Uterine_horns',
  },
  {
    id: 'lower-segment',
    meshNodeNames: ['lower-segment'],
    displayName: 'Lower uterine segment (Isthmus)',
    latinName: 'Isthmus uteri',
    group: 'Uterus & Cervix',
    system: 'visceral',
    ontologyIds: ['FMA:17752'],
    fmaId: 'FMA:17752',
    description:
      'Narrow transitional zone (~1 cm) between the muscular uterine corpus and fibrous cervix, bounded inferiorly by the histologic internal os.',
    mechanicalRole:
      'Draws upward during late pregnancy and labor to form the thin, relatively avascular passive lower uterine segment.',
    attachments:
      'Loosely covered anteriorly by the vesicouterine peritoneal reflection; lateral relation to ureter and uterine artery.',
    innervation:
      'Transitional visceral afferents bridging hypogastric and pelvic splanchnic pain pathways.',
    bloodSupply:
      'Uterine artery bifurcating along the isthmic margin.',
    commonPathology:
      'Low transverse cesarean hysterotomy site, placenta previa implantation, and previous-scar uterine rupture.',
    highYieldFact:
      'Low transverse (Kerr) C-section incisions target the lower uterine segment because horizontal muscle fibers and lower vascularity cut rupture risk.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Isthmus_of_uterus',
  },
  {
    id: 'cervix',
    meshNodeNames: ['cervix', 'Cervix of uterus', 'internal-os', 'external-os', 'cervicovaginal-junction'],
    displayName: 'Uterine cervix & cervical canal',
    latinName: 'Cervix uteri',
    group: 'Uterus & Cervix',
    system: 'visceral',
    ontologyIds: ['UBERON:0000002', 'UBERON:0013759', 'UBERON:0013760'],
    uberonId: 'UBERON:0000002',
    fmaId: 'FMA:17740',
    description:
      'Cylindrical fibromuscular lower neck of the uterus spanning from the internal os to the external os within the vaginal fornices.',
    mechanicalRole:
      'Collagen-rich biomechanical barrier secreting hormonally responsive cervical mucus while protecting the sterile endometrial cavity.',
    attachments:
      'Primary level-I pelvic support anchored laterally by cardinal (Mackenrodt) ligaments and posteriorly by uterosacral ligaments.',
    innervation:
      'Pelvic splanchnic parasympathetic and visceral pain fibers (S2–S4) lying below the pelvic pain line.',
    bloodSupply:
      'Descending cervical branch of uterine artery anastomosing with vaginal arteries; drains to internal iliac, external iliac, and obturator nodes.',
    commonPathology:
      'HPV 16/18 cervical intraepithelial neoplasia (CIN) at the squamocolumnar transformation zone, squamous cell carcinoma, and cervical insufficiency.',
    highYieldFact:
      'Uterine artery crosses directly anterior/superior to the ureter ~2 cm lateral to the cervix ("Water under the bridge") — critical surgical landmark during hysterectomy.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Cervix',
  },
  {
    id: 'vagina',
    meshNodeNames: ['vagina', 'Vagina'],
    displayName: 'Vagina',
    latinName: 'Vagina',
    group: 'Uterus & Cervix',
    system: 'visceral',
    ontologyIds: ['UBERON:0000996', 'FMA:19949'],
    uberonId: 'UBERON:0000996',
    fmaId: 'FMA:19949',
    description:
      'Distensible fibromuscular canal extending posterosuperiorly from the vestibule to envelope the uterine cervix, forming anterior, lateral, and posterior fornices.',
    mechanicalRole:
      'Compliant copulatory and birth canal reinforced dynamically by the pubococcygeus sling of the levator ani and endopelvic fascia.',
    attachments:
      'Anterior wall contacts urethra and bladder base; posterior fornix borders the rectouterine pouch (Pouch of Douglas).',
    innervation:
      'Upper 2/3 visceral autonomic (S2–S4, insensitive to sharp touch); lower 1/3 somatic pain fibers via pudendal nerve (S2–S4).',
    bloodSupply:
      'Vaginal & uterine arteries (internal iliac) superiorly; internal pudendal & middle rectal branches inferiorly.',
    commonPathology:
      'Pelvic organ prolapse (cystocele/rectocele), bacterial vaginosis, and lymphatic spread bifurcation (upper → iliac nodes, lower 1/3 → superficial inguinal nodes).',
    highYieldFact:
      'Posterior vaginal fornix lies immediately beneath the rectouterine pouch (Pouch of Douglas) — lowest intraperitoneal recess in an upright female.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Vagina',
  },
  {
    id: 'ampulla',
    meshNodeNames: ['isthmus', 'ampulla', 'infundibulum', 'fimbriae', 'Fallopian tube.l', 'Fallopian tube.r'],
    displayName: 'Uterine (Fallopian) tube segments',
    latinName: 'Tuba uterina',
    group: 'Uterine Tubes & Ovaries',
    system: 'visceral',
    ontologyIds: ['UBERON:0003889', 'FMA:18492', 'FMA:18491', 'FMA:18494', 'FMA:18490', 'FMA:18498'],
    uberonId: 'UBERON:0003889',
    fmaId: 'FMA:18245',
    description:
      'Paired ciliated seromuscular conduits segmented anatomically into narrow isthmus, curved dilated ampulla, funnel-shaped infundibulum, and fringed fimbriae.',
    mechanicalRole:
      'Ciliated ciliary beating + smooth-muscle peristalsis sweep ovulated oocytes from the peritoneal cavity and facilitate ampullary fertilization.',
    attachments:
      'Draped along the superior free edge of the broad ligament and suspended by the vascular mesosalpinx.',
    innervation:
      'Mixed sympathetic (T10–L2) and pelvic parasympathetic plexus along tubal vessels.',
    bloodSupply:
      'Sub-tubal arterial arcade formed by anastomosing uterine and ovarian tubal branches.',
    commonPathology:
      'Ampullary ectopic pregnancy (>90% of ectopics), acute salpingitis / pelvic inflammatory disease (PID), hydrosalpinx, and Fitz-Hugh-Curtis perihepatitis.',
    highYieldFact:
      'Ampulla is the widest, most tortuous segment — normal site of fertilization AND most common site of ruptured ectopic pregnancy.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Fallopian_tube',
  },
  {
    id: 'left-ovary',
    meshNodeNames: ['left-ovary', 'right-ovary', 'Ovary.l', 'Ovary.r'],
    displayName: 'Ovary',
    latinName: 'Ovarium',
    group: 'Uterine Tubes & Ovaries',
    system: 'visceral',
    ontologyIds: ['UBERON:0000992', 'FMA:7214', 'FMA:7213'],
    uberonId: 'UBERON:0000992',
    fmaId: 'FMA:7209',
    description:
      'Paired almond-shaped female gonads positioned in the ovarian fossa near the internal/external iliac bifurcation, housing primordial-to-Graafian follicles.',
    mechanicalRole:
      'Primary gametogenic oocyte reservoir and pulsatile endocrine gonad synthesizing estradiol, progesterone, and inhibin.',
    attachments:
      'Suspended laterally by suspensory (infundibulopelvic) ligament, medially by ovarian ligament, and posteriorly to broad ligament by mesovarium.',
    innervation:
      'Ovarian autonomic plexus (T10–T11) descending inside the suspensory ligament alongside ovarian vessels.',
    bloodSupply:
      'Ovarian arteries direct from abdominal aorta (~L2) through suspensory ligament; left ovarian vein → left renal vein, right → IVC. Para-aortic lymph drainage.',
    commonPathology:
      'Ovarian torsion (infundibulopelvic pedicle twist cutting arterial/venous flow), PCOS follicular cysts, mature cystic teratoma, and epithelial carcinoma.',
    highYieldFact:
      'During oophorectomy, ligating the suspensory (infundibulopelvic) ligament controls the ovarian vessels — beware the underlying ureter crossing the iliac bifurcation!',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Ovary',
  },
  {
    id: 'broad-ligament',
    meshNodeNames: ['broad-ligament', 'mesosalpinx', 'mesovarium'],
    displayName: 'Broad ligament of uterus',
    latinName: 'Ligamentum latum uteri',
    group: 'Pelvic Ligaments',
    system: 'visceral',
    ontologyIds: ['UBERON:0012332', 'FMA:19810', 'FMA:19818'],
    uberonId: 'UBERON:0012332',
    fmaId: 'FMA:16503',
    description:
      'Double-layered tent-like peritoneal fold draping laterally from the uterus to the pelvic sidewalls, subdivided into mesometrium, mesosalpinx, and mesovarium.',
    mechanicalRole:
      'Peritoneal neurovascular conduit carrying the uterine/ovarian vessels, round ligament, ureter course, and autonomic nerves.',
    attachments:
      'Encloses uterine tube superiorly (mesosalpinx), ovary posteriorly (mesovarium), and parametrium inferiorly (mesometrium).',
    innervation:
      'Visceral autonomic afferents and localized somatic peritoneal sensitivity.',
    bloodSupply:
      'Traversing uterine, ovarian, and Sampson arterial arcades.',
    commonPathology:
      'Broad ligament leiomyoma, Gartner duct (mesonephric) cyst, and parametrial cervical carcinoma extension.',
    highYieldFact:
      'Contains the mesometrium (largest inferior sheet), mesosalpinx (tube), and mesovarium (ovary) — remember the ureter runs under its base.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Broad_ligament_of_the_uterus',
  },
  {
    id: 'round-ligaments',
    meshNodeNames: ['round-ligaments'],
    displayName: 'Round ligament of uterus',
    latinName: 'Ligamentum teres uteri',
    group: 'Pelvic Ligaments',
    system: 'visceral',
    ontologyIds: ['FMA:57790', 'FMA:57789'],
    uberonId: 'UBERON:0006825',
    fmaId: 'FMA:16516',
    description:
      'Paired fibromuscular cords arising from the uterine cornua anterior to the tubes, coursing through the deep inguinal ring and inguinal canal to the labia majora.',
    mechanicalRole:
      'Maintains physiologic uterine anteversion over the urinary bladder against retrodisplacement.',
    attachments:
      'Uterine cornu anterolaterally → deep inguinal ring → superficial inguinal ring → subcutaneous tissue of labium majus.',
    innervation:
      'Genital branch of genitofemoral nerve (L1–L2) and ilioinguinal fibers.',
    bloodSupply:
      'Artery of round ligament (Sampson artery) branching from inferior epigastric artery.',
    commonPathology:
      'Round ligament pain during 2nd-trimester gravid stretch, indirect inguinal hernia sac, and canal of Nuck hydrocele.',
    highYieldFact:
      'Embryological distal remnant of the female gubernaculum (proximal gubernaculum forms the ovarian ligament).',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Round_ligament_of_uterus',
  },
  {
    id: 'cardinal-ligaments',
    meshNodeNames: ['cardinal-ligaments'],
    displayName: 'Cardinal (Mackenrodt) ligaments',
    latinName: 'Ligamentum cardinale / transversum cervicis',
    group: 'Pelvic Ligaments',
    system: 'visceral',
    ontologyIds: ['FMA:77064'],
    uberonId: 'UBERON:0012333',
    fmaId: 'FMA:77064',
    description:
      'Dense condensed endopelvic fascial bands at the base of the broad ligament anchoring the supravaginal cervix and upper vagina horizontally to the lateral pelvic fascia.',
    mechanicalRole:
      'Principal passive apical suspensory ligament preventing downward uterine and vaginal vault prolapse.',
    attachments:
      'Cervix & lateral vaginal fornix → obturator internus pelvic sidewall fascia.',
    innervation:
      'Houses inferior hypogastric pelvic autonomic nerve trunks.',
    bloodSupply:
      'Contains the horizontal segment of the uterine artery and accompanying uterine venous plexus (and closely hugs the distal ureter).',
    commonPathology:
      'Loss of cardinal/uterosacral tone → apical uterine procidentia (pelvic organ prolapse); inadvertent ureteral clamping during cervical dissection.',
    highYieldFact:
      'The uterine artery travels directly within the superior border of the cardinal ligament right over the ureter.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Cardinal_ligament',
  },
  {
    id: 'uterosacral-ligaments',
    meshNodeNames: ['uterosacral-ligaments'],
    displayName: 'Uterosacral ligaments',
    latinName: 'Ligamentum rectouterinum',
    group: 'Pelvic Ligaments',
    system: 'visceral',
    ontologyIds: ['FMA:19120', 'FMA:19119'],
    fmaId: 'FMA:19119',
    description:
      'Paired posterior condensed fascial bands arching around the rectum from the posterolateral cervix back onto S2–S4 anterior sacral periosteum.',
    mechanicalRole:
      'Pulls the cervix posteriorly to balance the forward pull of the round ligaments, maintaining anteversion and apical elevation.',
    attachments:
      'Posterolateral supravaginal cervix → S2–S4 sacral fascia, bordering the rectouterine pouch of Douglas.',
    innervation:
      'Lee-Frankenhäuser uterovaginal autonomic nerve plexus.',
    bloodSupply:
      'Small branches from middle rectal and uterine arterial plexuses.',
    commonPathology:
      'Deep infiltrating endometriosis (classic painful palpable uterosacral nodularity on rectovaginal exam) and apical vault prolapse.',
    highYieldFact:
      'Palpable uterosacral nodularity + fixed retroverted uterus is a classic exam finding in pelvic endometriosis.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Uterosacral_ligament',
  },
  {
    id: 'suspensory-ligaments',
    meshNodeNames: ['suspensory-ligaments', 'ovarian-ligaments', 'Ovarian ligament.l', 'Ovarian ligament.r'],
    displayName: 'Suspensory & ovarian ligaments',
    latinName: 'Ligamentum suspensorium ovarii / ovarii proprium',
    group: 'Pelvic Ligaments',
    system: 'visceral',
    ontologyIds: ['FMA:19824', 'FMA:19823', 'FMA:55424', 'FMA:55423'],
    fmaId: 'FMA:19823',
    description:
      'Suspensory (infundibulopelvic) ligament conducts ovarian vessels from the posterior abdominal wall to the lateral ovary; proper ovarian ligament tethers the medial ovary to the uterus.',
    mechanicalRole:
      'Neurovascular pedicle and dual tether maintaining adnexal topography along the pelvic brim.',
    attachments:
      'Suspensory: posterior abdominal wall over psoas major/iliac vessels → lateral ovarian pole. Ovarian ligament: medial ovary → uterine cornu.',
    innervation:
      'Conducts ovarian autonomic plexus inside the suspensory ligament.',
    bloodSupply:
      'Suspensory ligament houses the ovarian artery & vein; ovarian ligament transmits the utero-ovarian arterial anastomosis.',
    commonPathology:
      'Adnexal torsion twisting the infundibulopelvic pedicle and surgical ureteral injury when clamping the IP ligament.',
    highYieldFact:
      'Board mnemonic: "Ovarian vessels travel in the Suspensory (IP) ligament; Uterine vessels travel in the Cardinal ligament."',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Suspensory_ligament_of_ovary',
  },
  {
    id: 'uterine-arteries',
    meshNodeNames: ['uterine-arteries', 'uterine-veins'],
    displayName: 'Uterine vessels (Arteries & Veins)',
    latinName: 'Arteria et vena uterina',
    group: 'Uterine Vasculature',
    system: 'cardiovascular',
    ontologyIds: ['FMA:18831', 'FMA:18830', 'FMA:18898', 'FMA:18897'],
    uberonId: 'UBERON:0001315',
    fmaId: 'FMA:18830',
    description:
      'Paired principal visceral branches of the anterior division of the internal iliac arteries and draining uterine venous plexuses.',
    mechanicalRole:
      'High-capacity adaptable uteroplacental arterial-venous circuit capable of >10× blood-flow expansion during pregnancy.',
    attachments:
      'Enters base of broad/cardinal ligament, crosses superiorly over distal ureter near lateral cervical fornix, then ascends tortuously along lateral uterus.',
    innervation:
      'Hypogastric sympathetic vasomotor plexus.',
    bloodSupply:
      'Originates from anterior division of internal iliac artery; drains via uterine venous plexus → internal iliac veins.',
    commonPathology:
      'Postpartum uterine hemorrhage (treated medically or by uterine artery embolization/ligation) and accidental ureteral ligation.',
    highYieldFact:
      'Water (ureter) runs UNDER the bridge (uterine artery) roughly 2 cm lateral to the uterine cervix.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Uterine_artery',
  },
  {
    id: 'bladder',
    meshNodeNames: ['bladder'],
    displayName: 'Female urinary bladder & trigone',
    latinName: 'Vesica urinaria (femina)',
    group: 'Adjacent Pelvic Viscera',
    system: 'visceral',
    ontologyIds: ['UBERON:0006082', 'UBERON:0001257', 'UBERON:0004230'],
    uberonId: 'UBERON:0001255',
    fmaId: 'FMA:15900',
    description:
      'Visible Human Female subperitoneal detrusor reservoir resting directly inferior to the anteverted uterine body and anterior to the lower uterine segment/vaginal wall.',
    mechanicalRole:
      'Compliant detrusor reservoir with smooth-walled trigone receiving bilateral ureteral jets and draining via a short (~4 cm) female urethra.',
    attachments:
      'Anchored anteriorly by pubovesical ligaments; superior dome covered by peritoneum forming the vesicouterine pouch.',
    innervation:
      'Parasympathetic pelvic splanchnic (S2–S4 M3 detrusor contraction) vs. sympathetic hypogastric (T11–L2 β3 relaxation & α1 internal sphincter).',
    bloodSupply:
      'Superior and inferior vesical / vaginal arteries from internal iliac anterior division.',
    commonPathology:
      'Cystocele (anterior vaginal wall prolapse), stress urinary incontinence (urethral hypermobility), and recurrent ascending UTI due to short 4 cm urethra.',
    highYieldFact:
      'Because there is no prostate inferior to the female bladder neck and the female urethra is only ~4 cm, ascending bacterial cystitis and stress incontinence are markedly more common.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Urinary_bladder',
  },
  {
    id: 'mammary-gland-left',
    meshNodeNames: ['Mammary gland.l', 'Mammary gland.r'],
    displayName: 'Mammary gland (Breast)',
    latinName: 'Glandula mammaria',
    group: 'Anterior Thoracic (Mammary)',
    system: 'visceral',
    ontologyIds: ['UBERON:0001911', 'FMA:9601'],
    uberonId: 'UBERON:0001911',
    fmaId: 'FMA:9601',
    description:
      'Modified apocrine tubuloalveolar glandular organ nestled in superficial pectoral fascia over the 2nd–6th ribs (pectoralis major & serratus anterior), extending superolaterally as the axillary tail of Spence.',
    mechanicalRole:
      'Prolactin-driven lactogenesis and oxytocin-mediated myoepithelial milk ejection across 15–20 radial lactiferous ducts suspended by Cooper ligaments.',
    attachments:
      'Separated from pectoralis major fascia by retromammary space; skin tethered to deep pectoral fascia by fibrous suspensory ligaments of Cooper.',
    innervation:
      'Anterior and lateral cutaneous branches of 2nd–6th intercostal nerves (T4 dermatome supplies the nipple-areolar complex).',
    bloodSupply:
      'Internal thoracic (mammary) perforators (~60%), lateral thoracic & thoracoacromial branches (axillary a.), and posterior intercostal branches.',
    commonPathology:
      'Invasive ductal carcinoma (peau d’orange dermal edema / Cooper ligament nipple retraction), fibroadenoma, mastitis, and axillary nodal metastasis.',
    highYieldFact:
      '>75% of mammary lymph drains laterally to pectoral (anterior) → central → apical axillary lymph nodes; medial quadrants drain to parasternal internal thoracic nodes.',
    wikipediaUrl: 'https://en.wikipedia.org/wiki/Mammary_gland',
  },
];

export const SEXUAL_DIMORPHISM_COMPARISONS: SexualDimorphismComparison[] = [
  {
    feature: 'Pelvic Inlet & Cavity',
    femaleAnatomy: 'Broad transversely oval (gynecoid) inlet with shallow pelvic basin (~10.5–11 cm AP).',
    maleAnatomy: 'Narrower heart-shaped (android) inlet with prominent sacral promontory overhang.',
    clinicalRelevance: 'Spacious gynecoid inlet lowers risk of cephalopelvic disproportion during vaginal delivery.',
  },
  {
    feature: 'Subpubic Angle (Pelvic Arch)',
    femaleAnatomy: 'Wide obtuse angle (> 85–100°), easily accommodating two–three fingers clinically.',
    maleAnatomy: 'Narrow acute angle (< 70°) formed by steeper ischiopubic rami.',
    clinicalRelevance: 'Classic forensic & obstetric landmark distinguishing female vs. male bony pelvis.',
  },
  {
    feature: 'Ischial Spines & Sacrum',
    femaleAnatomy: 'Short, everted ischial spines; wider, flatter, less-curved sacrum with mobile coccyx.',
    maleAnatomy: 'Prominent medially projecting ischial spines; longer, narrower, more anteriorly curved sacrum.',
    clinicalRelevance: 'Station 0 during labor is measured at the level of the maternal ischial spines.',
  },
  {
    feature: 'Femoral Q-Angle & Hip Axis',
    femaleAnatomy: 'Wider inter-acetabular span increases physiological quadriceps Q-angle (15–18°).',
    maleAnatomy: 'Narrower pelvic breadth yields straighter femoral mechanical axis (Q-angle 11–13°).',
    clinicalRelevance: 'Explains higher female incidence of patellofemoral pain syndrome and non-contact ACL tears.',
  },
  {
    feature: 'Thoracic Cage & Shoulder Girdle',
    femaleAnatomy: 'Slightly narrower biacromial breadth (~0.90×), gentler rib taper, superficial mammary glands (ribs 2–6).',
    maleAnatomy: 'Broader biacromial clavicular span and thicker pectoralis major/deltoid fascial insertion silhouette.',
    clinicalRelevance: 'Mammary gland lymphatic drainage into axillary & parasternal nodes mirrors ribs 2–6 pectoral topography.',
  },
];

export const FEMALE_MUSCLE_BIOMECHANICS_NOTES: Record<string, string> = {
  quads:
    'Female pelvic breadth increases the physiological quadriceps Q-angle (15–18° vs. 11–13° in males), elevating lateral patellar tracking vectors and non-contact ACL valgus stress — prioritize vastus medialis & hip-external-rotator alignment.',
  glutes:
    'Wider gynecoid iliac flare makes Gluteus Medius & Minimus critical single-leg pelvic stabilizers preventing dynamic knee valgus collapse and Trendelenburg pelvic drop.',
  adductors:
    'Adductors (gracilis, adductor longus/magnus) attach onto a broader inferior ischiopubic ramus, coordinating adduction torque with deep pelvic-floor levator ani fascia.',
  chest:
    'Overlain superficially by the mammary gland (2nd–6th ribs) and Cooper suspensory fascia; pectoral branches of the thoracoacromial artery supply both pectoralis major and deep mammary stroma.',
  abdominals:
    'Linea alba widening and hormone-mediated relaxin remodeling make Rectus Abdominis and Transversus Abdominis key in postpartum diastasis recti rehabilitation and intra-abdominal stability.',
  obliques:
    'External and internal obliques taper into a narrower female thoraco-pelvic waist ratio while stabilizing lumbar lordosis across a broader iliac crest.',
  hamstrings:
    'Balanced hamstring-to-quadriceps co-contraction shields the ACL against anterior tibial translation during landing deceleration.',
  'front-shoulders':
    'Narrower female biacromial clavicular span shifts glenohumeral moment arms; controlled scapulohumeral mechanics protect subacromial supraspinatus clearance.',
};

export interface MorphologyTransformSpec {
  scale: [number, number, number];
  offset: [number, number, number];
  rotZ?: number;
}

/**
 * Computes anatomically accurate Three.js morphological adjustments for Z-Anatomy meshes
 * when displaying the Female anatomical body variant while keeping male variant at identity (1,1,1).
 */
export function computeBodyMorphTransform(
  structureName: string,
  layerId: string,
  sexMode: BodySexMode
): MorphologyTransformSpec {
  if (sexMode !== 'female') {
    return { scale: [1, 1, 1], offset: [0, 0, 0], rotZ: 0 };
  }

  const name = (structureName || '').toLowerCase();

  // 1. Bony & Articular Pelvis — Gynecoid broader transverse inlet + wider subpubic arch
  if (
    /\b(hip bone|ilium|ischium|pubis|pubic|sacrum|coccyx|sacroiliac|obturator|interpubic)\b/i.test(
      name
    )
  ) {
    const isLeft = /\.l\b|\(left\)/i.test(name);
    const isRight = /\.r\b|\(right\)/i.test(name);
    const lateralNudge = isLeft ? 0.011 : isRight ? -0.011 : 0;
    return {
      scale: [1.11, 0.96, 1.04],
      offset: [lateralNudge, 0, 0.004],
      rotZ: isLeft ? -0.04 : isRight ? 0.04 : 0,
    };
  }

  // 2. Shoulder girdle & upper thorax — narrower biacromial breadth & softer upper-chest profile
  if (
    /\b(clavicle|scapula|acromion|deltoid|pectoralis major|pectoralis minor|trapezius|latissimus|serratus|rib|costal|sternum|manubrium)\b/i.test(
      name
    )
  ) {
    const isLeft = /\.l\b|\(left\)/i.test(name);
    const isRight = /\.r\b|\(right\)/i.test(name);
    const medialPull = /\b(clavicle|scapula|deltoid|humerus)\b/i.test(name)
      ? isLeft
        ? -0.012
        : isRight
          ? 0.012
          : 0
      : 0;
    return {
      scale: [0.92, 0.98, 0.95],
      offset: [medialPull, -0.012, 0],
      rotZ: 0,
    };
  }

  // 3. Gluteal & hip musculature — wider pelvic flare contour
  if (/\b(glute|tensor fasciae latae|piriformis|iliopsoas)\b/i.test(name)) {
    const isLeft = /\.l\b|\(left\)/i.test(name);
    const isRight = /\.r\b|\(right\)/i.test(name);
    return {
      scale: [1.07, 0.98, 1.06],
      offset: [isLeft ? 0.009 : isRight ? -0.009 : 0, 0, -0.005],
      rotZ: 0,
    };
  }

  // 4. Obliques & Abdominals — tapered thoraco-pelvic waist
  if (
    /\b(external abdominal oblique|internal abdominal oblique|rectus abdominis|transversus abdominis)\b/i.test(
      name
    )
  ) {
    return {
      scale: [0.92, 0.99, 0.96],
      offset: [0, 0, 0],
      rotZ: 0,
    };
  }

  // 5. Femur & thigh — physiological valgus Q-angle subtle convergent tilt
  if (/\b(femur|rectus femoris|vastus|biceps femoris|semitendinosus|semimembranosus|gracilis|adductor)\b/i.test(name)) {
    const isLeft = /\.l\b|\(left\)/i.test(name);
    const isRight = /\.r\b|\(right\)/i.test(name);
    return {
      scale: [0.98, 0.98, 0.99],
      offset: [isLeft ? 0.006 : isRight ? -0.006 : 0, 0, 0],
      rotZ: isLeft ? 0.025 : isRight ? -0.025 : 0,
    };
  }

  if (layerId === 'muscles' && /\b(biceps|triceps|brachioradialis|extensor|flexor)\b/i.test(name)) {
    return {
      scale: [0.93, 0.98, 0.93],
      offset: [0, 0, 0],
      rotZ: 0,
    };
  }

  return { scale: [1, 1, 1], offset: [0, 0, 0], rotZ: 0 };
}

/**
 * Calibrated anthropometric proportion factors for MuscularAtlas3D (SirwanAfifi / Z-Anatomy male.glb).
 */
export function computeMuscularAtlasSexScale(
  muscleId: string | undefined,
  side: 'left' | 'right' | 'midline' | undefined,
  sexMode: BodySexMode
): { scale: [number, number, number]; offset: [number, number, number] } {
  if (sexMode !== 'female') {
    return { scale: [1, 1, 1], offset: [0, 0, 0] };
  }

  const sign = side === 'left' ? 1 : side === 'right' ? -1 : 0;

  switch (muscleId) {
    case 'front-shoulders':
    case 'rear-shoulders':
      return { scale: [0.9, 0.96, 0.92], offset: [sign * -0.014, -0.01, 0] };
    case 'traps':
    case 'traps-middle':
    case 'lats':
      return { scale: [0.91, 0.98, 0.94], offset: [0, -0.008, 0] };
    case 'chest':
      return { scale: [0.92, 0.96, 0.94], offset: [0, -0.01, 0.002] };
    case 'biceps':
    case 'triceps':
    case 'forearms':
      return { scale: [0.91, 0.98, 0.91], offset: [sign * -0.012, -0.006, 0] };
    case 'abdominals':
    case 'obliques':
    case 'lowerback':
      return { scale: [0.9, 0.99, 0.95], offset: [0, 0, 0] };
    case 'glutes':
      return { scale: [1.08, 0.99, 1.07], offset: [sign * 0.012, 0, -0.006] };
    case 'quads':
    case 'hamstrings':
    case 'adductors':
      return { scale: [1.02, 0.98, 1.02], offset: [sign * 0.006, 0, 0] };
    case 'calves':
    case 'tibialis':
      return { scale: [0.95, 0.98, 0.95], offset: [0, 0, 0] };
    default:
      // Context skeleton / head / hands / feet
      return { scale: [0.95, 0.98, 0.96], offset: [0, 0, 0] };
  }
}

const SPEC_BY_NODE_LOWER = new Map<string, FemaleStructureSpec>();
for (const spec of FEMALE_HRA_STRUCTURES) {
  SPEC_BY_NODE_LOWER.set(spec.id.toLowerCase(), spec);
  SPEC_BY_NODE_LOWER.set(spec.displayName.toLowerCase(), spec);
  for (const node of spec.meshNodeNames) {
    SPEC_BY_NODE_LOWER.set(node.toLowerCase(), spec);
  }
}

export function lookupFemaleStructureSpec(rawName?: string): FemaleStructureSpec | null {
  if (!rawName) return null;
  const cleaned = rawName
    .trim()
    .replace(/_\d+$/, '')
    .replace(/^\((.+)\)$/, '$1');
  const bare = cleaned.replace(/\.(l|r)$/i, '').replace(/\s*\((left|right)\)$/i, '').trim();

  return (
    SPEC_BY_NODE_LOWER.get(rawName.toLowerCase()) ||
    SPEC_BY_NODE_LOWER.get(cleaned.toLowerCase()) ||
    SPEC_BY_NODE_LOWER.get(bare.toLowerCase()) ||
    null
  );
}

export const FEMALE_QUICK_FOCUS_LANDMARKS: {
  id: string;
  label: string;
  targetRawName: string;
  regionLabel: string;
}[] = [
  { id: 'uterus', label: 'Uterus (Corpus)', targetRawName: 'body', regionLabel: 'Pelvis' },
  { id: 'cervix', label: 'Cervix & Os', targetRawName: 'cervix', regionLabel: 'Pelvis' },
  { id: 'uterine-tubes', label: 'Fallopian Ampulla', targetRawName: 'ampulla', regionLabel: 'Adnexa' },
  { id: 'ovaries', label: 'Ovaries (L)', targetRawName: 'left-ovary', regionLabel: 'Adnexa' },
  { id: 'uterine-arteries', label: 'Uterine Arteries', targetRawName: 'uterine-arteries', regionLabel: 'Vascular' },
  { id: 'ligaments', label: 'Cardinal & Uterosacral', targetRawName: 'cardinal-ligaments', regionLabel: 'Support' },
  { id: 'mammary', label: 'Mammary Gland', targetRawName: 'Mammary gland.l', regionLabel: 'Thorax' },
  { id: 'bladder', label: 'Female Bladder', targetRawName: 'bladder', regionLabel: 'Urinary' },
];
