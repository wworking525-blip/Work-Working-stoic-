import type { AnatomicalLayerKey } from '../components/AnatomyCanvas3D';

export type PhysioSystemFilter = 'all' | 'bones' | 'muscles' | 'joints' | 'nerves';

export type PhysioRegionId =
  | 'all'
  | 'cervical_spine'
  | 'shoulder'
  | 'elbow_wrist'
  | 'hip_pelvis'
  | 'knee'
  | 'ankle_foot';

export interface PhysioRegionDef {
  id: PhysioRegionId;
  label: string;
  shortLabel: string;
  /** Approximate vertical body height band in meters (Y=0 feet, Y≈1.75 top of head) */
  yRange: [number, number];
  /** Camera look-at target (x, y, z) and distance in meters */
  cameraTarget: [number, number, number];
  cameraDist: number;
  keywords: string[];
}

export const PHYSIO_SYSTEM_FILTERS: {
  id: PhysioSystemFilter;
  label: string;
  layers: AnatomicalLayerKey[];
}[] = [
  { id: 'all', label: 'All MSK', layers: ['skeleton', 'muscles', 'joints', 'nervous'] },
  { id: 'bones', label: 'Bones', layers: ['skeleton'] },
  { id: 'muscles', label: 'Muscles', layers: ['muscles'] },
  { id: 'joints', label: 'Joints & Ligaments', layers: ['joints'] },
  { id: 'nerves', label: 'Nerves', layers: ['nervous'] },
];

export const PHYSIO_REGIONS: PhysioRegionDef[] = [
  {
    id: 'all',
    label: 'Full Body',
    shortLabel: 'Full Body',
    yRange: [-0.2, 2.2],
    cameraTarget: [0, 0.95, 0],
    cameraDist: 2.45,
    keywords: [],
  },
  {
    id: 'cervical_spine',
    label: 'Cervical / Spine',
    shortLabel: 'Spine',
    yRange: [0.92, 1.62],
    cameraTarget: [0, 1.32, 0],
    cameraDist: 1.05,
    keywords: [
      'cervic', 'vertebra', 'spine', 'spinal', 'thoracic', 'lumbar', 'sacrum', 'coccyx',
      'atlas', 'axis', 'erector', 'multifidus', 'scalene', 'sternocleidomastoid', 'trapezius',
      'intervertebral', 'disc', 'ligamentum flavum', 'nuchal', 'splenius', 'iliocostalis',
      'longissimus', 'brachial plexus', 'cauda equina', 'neck', 'back', 'c1', 'c2', 'c3',
      'c4', 'c5', 'c6', 'c7', 'l1', 'l2', 'l3', 'l4', 'l5',
    ],
  },
  {
    id: 'shoulder',
    label: 'Shoulder',
    shortLabel: 'Shoulder',
    yRange: [1.18, 1.54],
    cameraTarget: [0.18, 1.36, 0],
    cameraDist: 0.95,
    keywords: [
      'shoulder', 'scapula', 'clavicle', 'acromi', 'glenoid', 'glenohumeral', 'coracoid',
      'deltoid', 'supraspinatus', 'infraspinatus', 'subscapularis', 'teres', 'rotator',
      'serratus', 'pectoralis', 'latissimus', 'rhomboid', 'levator scapulae', 'humerus',
      'axillary nerve', 'suprascapular', 'subacromial', 'coracoclavicular', 'bicipital',
    ],
  },
  {
    id: 'elbow_wrist',
    label: 'Elbow / Wrist',
    shortLabel: 'Elbow/Wrist',
    yRange: [0.72, 1.24],
    cameraTarget: [0.28, 1.02, 0],
    cameraDist: 0.92,
    keywords: [
      'elbow', 'forearm', 'wrist', 'hand', 'carpal', 'metacarp', 'phalang', 'radius', 'ulna',
      'radial', 'ulnar', 'median nerve', 'biceps brachii', 'triceps', 'brachialis',
      'brachioradialis', 'pronator', 'supinator', 'flexor carpi', 'extensor carpi',
      'olecranon', 'epicondyl', 'pollicis', 'thenar', 'hypothenar', 'lumbrical', 'interosse',
      'pisiform', 'scaphoid', 'lunate', 'triquetrum', 'capitate', 'hamate', 'trapez',
      'palmaris', 'anconeus', 'cubital', 'annular ligament', 'musculocutaneous',
    ],
  },
  {
    id: 'hip_pelvis',
    label: 'Hip / Pelvis',
    shortLabel: 'Hip/Pelvis',
    yRange: [0.68, 1.08],
    cameraTarget: [0, 0.88, 0],
    cameraDist: 1.0,
    keywords: [
      'hip', 'pelvi', 'ilium', 'iliac', 'ischium', 'ischial', 'pubis', 'pubic', 'acetabul',
      'sacroiliac', 'sacrum', 'glute', 'piriformis', 'psoas', 'iliopsoas', 'obturator',
      'gemell', 'quadratus femoris', 'tensor fasciae', 'pectineus', 'adductor', 'gracilis',
      'sartorius', 'sciatic', 'trochanter', 'inguinal', 'sacrotuberous', 'sacrospinous',
      'femoral neck', 'femoral head', 'hip joint', 'iliofemoral', 'coxae',
    ],
  },
  {
    id: 'knee',
    label: 'Knee',
    shortLabel: 'Knee',
    yRange: [0.34, 0.78],
    cameraTarget: [0, 0.52, 0],
    cameraDist: 0.95,
    keywords: [
      'knee', 'femur', 'patell', 'menisc', 'cruciate', 'acl', 'pcl', 'mcl', 'lcl',
      'collateral', 'quadriceps', 'rectus femoris', 'vastus', 'hamstring', 'biceps femoris',
      'semitendinosus', 'semimembranosus', 'poplite', 'iliotibial', 'pes anserin',
      'tibiofemoral', 'condyle', 'genicular', 'fibular head', 'femoral nerve', 'thigh',
    ],
  },
  {
    id: 'ankle_foot',
    label: 'Ankle / Foot',
    shortLabel: 'Ankle/Foot',
    yRange: [-0.05, 0.44],
    cameraTarget: [0, 0.18, 0],
    cameraDist: 0.88,
    keywords: [
      'ankle', 'foot', 'tibia', 'fibula', 'calcane', 'talus', 'talar', 'talofibular', 'atfl',
      'malleol', 'tarsal', 'metatars', 'navicular', 'cuboid', 'cuneiform', 'plantar',
      'achilles', 'gastrocnem', 'soleus', 'triceps surae', 'fibularis', 'perone',
      'tibialis', 'hallucis', 'digitorum', 'deltoid ligament', 'syndesm', 'subtalar',
      'sural', 'shin', 'calf', 'toe',
    ],
  },
];

export function getPhysioRegionDef(regionId: PhysioRegionId): PhysioRegionDef {
  return PHYSIO_REGIONS.find((r) => r.id === regionId) || PHYSIO_REGIONS[0];
}

export function doesMeshMatchPhysioRegion(
  rawName: string,
  cleanedName: string,
  regionId: PhysioRegionId,
  centerY?: number,
  centerAbsX?: number
): boolean {
  if (regionId === 'all') return true;
  const def = getPhysioRegionDef(regionId);
  const haystack = `${rawName} ${cleanedName}`.toLowerCase();

  for (const kw of def.keywords) {
    if (haystack.includes(kw)) return true;
  }

  // Geometric fallback when TA2/mesh naming doesn't match explicit keywords
  if (typeof centerY === 'number' && Number.isFinite(centerY)) {
    const [minY, maxY] = def.yRange;
    if (centerY >= minY && centerY <= maxY) {
      if (regionId === 'cervical_spine') {
        return typeof centerAbsX === 'number' ? centerAbsX < 0.16 : true;
      }
      if (regionId === 'shoulder') {
        return typeof centerAbsX === 'number' ? centerAbsX >= 0.08 && centerAbsX <= 0.34 : true;
      }
      if (regionId === 'elbow_wrist') {
        return typeof centerAbsX === 'number' ? centerAbsX >= 0.18 : true;
      }
      return true;
    }
  }

  return false;
}

export function mapSystemFilterToLayerSet(filter: PhysioSystemFilter): Record<AnatomicalLayerKey, boolean> {
  if (filter === 'bones') {
    return { skin: false, muscles: false, skeleton: true, organs: false, nervous: false, circulatory: false, lymphatic: false, joints: false };
  }
  if (filter === 'muscles') {
    return { skin: false, muscles: true, skeleton: false, organs: false, nervous: false, circulatory: false, lymphatic: false, joints: false };
  }
  if (filter === 'joints') {
    return { skin: false, muscles: false, skeleton: true, organs: false, nervous: false, circulatory: false, lymphatic: false, joints: true };
  }
  if (filter === 'nerves') {
    return { skin: false, muscles: false, skeleton: false, organs: false, nervous: true, circulatory: false, lymphatic: false, joints: false };
  }
  return { skin: false, muscles: true, skeleton: true, organs: false, nervous: true, circulatory: false, lymphatic: false, joints: true };
}
