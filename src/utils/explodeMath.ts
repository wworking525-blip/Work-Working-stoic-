export type ExplodeLayerKey =
  | 'muscles'
  | 'skeleton'
  | 'organs'
  | 'nervous'
  | 'circulatory'
  | 'lymphatic'
  | 'joints';

export interface ExplodeVectorResult {
  dx: number;
  dy: number;
  dz: number;
}

const ANATOMICAL_VERTICAL_MID = 0.74;

/**
 * Radial and depth separation multipliers ordered from superficial myofascial layers
 * down to the deep axial skeletal core so exploded dissection peels cleanly in 3D.
 */
export function getLayerExplodeMultiplier(layerId: ExplodeLayerKey): number {
  switch (layerId) {
    case 'muscles':
      return 1.55;
    case 'lymphatic':
      return 1.22;
    case 'organs':
      return 0.96;
    case 'circulatory':
      return 0.84;
    case 'nervous':
      return 0.78;
    case 'joints':
      return 0.56;
    case 'skeleton':
    default:
      return 0.42;
  }
}

/**
 * Computes a deterministic 3D explosion displacement vector [dx, dy, dz]
 * from a structure's actual world-space bounding-box center (cx, cy, cz).
 * Separates radial lateral limbs/ribs outward, gently elevates/lowers along the
 * cranio-caudal axis, and biases anterior viscera vs posterior axial spine.
 */
export function computeExplodeVector(
  cx: number,
  cy: number,
  cz: number,
  layerId: ExplodeLayerKey,
  meshName = ''
): ExplodeVectorResult {
  const mul = getLayerExplodeMultiplier(layerId);
  const lowerName = meshName.toLowerCase();

  let rx = cx;
  let rz = cz;
  const radialLen = Math.hypot(rx, rz);

  // Midline or origin-centered geometry falls back to anatomical laterality / AP cues
  if (radialLen < 0.04) {
    const isLeft =
      lowerName.includes('.l') ||
      lowerName.includes('_l') ||
      lowerName.includes('left');
    const isRight =
      lowerName.includes('.r') ||
      lowerName.includes('_r') ||
      lowerName.includes('right');
    const isPosterior =
      lowerName.includes('vertebra') ||
      lowerName.includes('spine') ||
      lowerName.includes('sacrum') ||
      lowerName.includes('coccyx') ||
      lowerName.includes('spinal') ||
      lowerName.includes('occipital');
    const isAnterior =
      lowerName.includes('sternum') ||
      lowerName.includes('heart') ||
      lowerName.includes('trachea') ||
      lowerName.includes('uterus') ||
      lowerName.includes('bladder') ||
      lowerName.includes('prostate') ||
      lowerName.includes('patella');

    if (isLeft && !isRight) {
      rx = 0.85;
    } else if (isRight && !isLeft) {
      rx = -0.85;
    } else {
      rx = 0;
    }

    if (isPosterior) {
      rz = -0.9;
    } else if (isAnterior || layerId === 'organs') {
      rz = 0.9;
    } else if (rx === 0) {
      rz = 0.75;
    } else {
      rz = 0.25;
    }
  } else if (layerId === 'organs' && Math.abs(rz) < 0.06) {
    // Gently pull thoracic/pelvic midline viscera forward out of the ribcage/pelvis
    rz = rz >= 0 ? 0.14 : -0.14;
  }

  const normLen = Math.hypot(rx, rz) || 1;
  const nx = rx / normLen;
  const nz = rz / normLen;

  // Mild cranio-caudal separation around thoracic/lumbar midpoint (y = 0.74m)
  const rawY = (cy - ANATOMICAL_VERTICAL_MID) * 0.26 * mul;
  const dy = Math.max(-0.36, Math.min(0.45, rawY));

  return {
    dx: nx * mul,
    dy,
    dz: nz * mul,
  };
}
