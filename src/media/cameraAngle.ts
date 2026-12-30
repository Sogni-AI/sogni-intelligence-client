export const CAMERA_ANGLE_LORA = {
  id: 'multiple_angles',
  defaultStrength: 0.9,
} as const;

export const AZIMUTHS = [
  { key: 'front', label: 'Front', prompt: 'front view', angle: 0 },
  { key: 'front-right', label: 'Front Right', prompt: 'front-right quarter view', angle: 45 },
  { key: 'right', label: 'Right', prompt: 'right side view', angle: 90 },
  { key: 'back-right', label: 'Back Right', prompt: 'back-right quarter view', angle: 135 },
  { key: 'back', label: 'Back', prompt: 'back view', angle: 180 },
  { key: 'back-left', label: 'Back Left', prompt: 'back-left quarter view', angle: 225 },
  { key: 'left', label: 'Left', prompt: 'left side view', angle: 270 },
  { key: 'front-left', label: 'Front Left', prompt: 'front-left quarter view', angle: 315 },
] as const;

export const ELEVATIONS = [
  { key: 'low-angle', label: 'Low Angle', prompt: 'low-angle shot', angle: -30 },
  { key: 'eye-level', label: 'Eye Level', prompt: 'eye-level shot', angle: 0 },
  { key: 'elevated', label: 'Elevated', prompt: 'elevated shot', angle: 30 },
  { key: 'high-angle', label: 'High Angle', prompt: 'high-angle shot', angle: 60 },
] as const;

export const DISTANCES = [
  { key: 'close-up', label: 'Close-up', prompt: 'close-up', scale: 0.6 },
  { key: 'medium', label: 'Medium', prompt: 'medium shot', scale: 1.0 },
  { key: 'wide', label: 'Wide', prompt: 'wide shot', scale: 1.8 },
] as const;

export type AzimuthKey = (typeof AZIMUTHS)[number]['key'];
export type ElevationKey = (typeof ELEVATIONS)[number]['key'];
export type DistanceKey = (typeof DISTANCES)[number]['key'];

export interface CameraAngleData {
  azimuth: AzimuthKey;
  elevation: ElevationKey;
  distance: DistanceKey;
}

export function getAzimuthConfig(key: AzimuthKey) {
  return AZIMUTHS.find((a) => a.key === key) || AZIMUTHS[0];
}

export function getElevationConfig(key: ElevationKey) {
  return ELEVATIONS.find((e) => e.key === key) || ELEVATIONS[1];
}

export function getDistanceConfig(key: DistanceKey) {
  return DISTANCES.find((d) => d.key === key) || DISTANCES[1];
}

export function buildCameraAnglePrompt(
  azimuth: AzimuthKey,
  elevation: ElevationKey,
  distance: DistanceKey,
): string {
  const azimuthConfig = getAzimuthConfig(azimuth);
  const elevationConfig = getElevationConfig(elevation);
  const distanceConfig = getDistanceConfig(distance);

  return `<sks> ${azimuthConfig.prompt} ${elevationConfig.prompt} ${distanceConfig.prompt}`;
}

const NATURAL_AZIMUTH_DESCRIPTIONS: Readonly<Record<AzimuthKey, string>> = {
  front: 'a direct front-facing view (0 degrees)',
  'front-right': 'a front-right three-quarter view (45 degrees to the right)',
  right: 'a true 90-degree right side profile view',
  'back-right': 'a rear right three-quarter view (135 degrees behind to the right)',
  back: 'a direct 180-degree rear view from directly behind, facing completely away from the camera',
  'back-left': 'a rear left three-quarter view (135 degrees behind to the left)',
  left: 'a true 90-degree left side profile view',
  'front-left': 'a front-left three-quarter view (45 degrees to the left)',
};

const NATURAL_ELEVATION_DESCRIPTIONS: Readonly<Record<ElevationKey, string>> = {
  'low-angle': 'low-angle shot looking upward from below',
  'eye-level': 'eye-level shot',
  elevated: 'slightly elevated angle looking gently downward',
  'high-angle': 'high-angle shot looking down from above',
};

const NATURAL_DISTANCE_DESCRIPTIONS: Readonly<Record<DistanceKey, string>> = {
  'close-up': 'close-up framing',
  medium: 'medium shot framing',
  wide: 'wide shot framing showing more of the surrounding scene',
};

/**
 * Natural-language camera-angle edit prompt for FLUX 3 Image Klein and Krea 2
 * Edit V2 (models that do not use Qwen's `<sks>` Multiple Angles LoRA).
 * Accepts either structured `(azimuth, elevation, distance)` keys or a
 * `change_angle` description string (e.g. `"left side view eye-level shot medium shot"`).
 */
export function buildNaturalCameraAnglePrompt(
  azimuthOrDescription: AzimuthKey | string,
  elevation?: ElevationKey,
  distance?: DistanceKey,
): string {
  const raw = azimuthOrDescription.trim();
  if (elevation !== undefined || distance !== undefined) {
    const azKey = (AZIMUTHS.find((a) => a.key === raw)?.key ?? 'front') as AzimuthKey;
    const elKey = elevation ?? 'eye-level';
    const distKey = distance ?? 'medium';
    return `A natural photograph of the exact same subject from the first image seen from ${NATURAL_AZIMUTH_DESCRIPTIONS[azKey]}, ${NATURAL_ELEVATION_DESCRIPTIONS[elKey]}, ${NATURAL_DISTANCE_DESCRIPTIONS[distKey]}. Preserve the subject's exact identity, hair, clothing, background, lighting, and natural photographic texture.`;
  }

  const normalized = raw.replace(/^<sks>\s*/i, '').trim();
  const lower = normalized.toLowerCase();
  const matchedAz = [...AZIMUTHS]
    .sort((a, b) => b.prompt.length - a.prompt.length)
    .find((a) => lower.includes(a.prompt) || lower === a.key);
  const matchedEl = [...ELEVATIONS]
    .sort((a, b) => b.prompt.length - a.prompt.length)
    .find((e) => lower.includes(e.prompt) || lower.includes(e.key));
  const matchedDist = [...DISTANCES]
    .sort((a, b) => b.prompt.length - a.prompt.length)
    .find((d) => lower.includes(d.prompt) || lower.includes(d.key));

  if (matchedAz || matchedEl || matchedDist) {
    const parts: string[] = [];
    if (matchedAz) parts.push(NATURAL_AZIMUTH_DESCRIPTIONS[matchedAz.key]);
    if (matchedEl) parts.push(NATURAL_ELEVATION_DESCRIPTIONS[matchedEl.key]);
    if (matchedDist) parts.push(NATURAL_DISTANCE_DESCRIPTIONS[matchedDist.key]);
    return `A natural photograph of the exact same subject from the first image seen from ${parts.join(', ')}. Preserve the subject's exact identity, hair, clothing, background, lighting, and natural photographic texture.`;
  }

  return `A natural photograph of the exact same subject from the first image re-photographed from a new camera angle: ${normalized}. Preserve the subject's exact identity, hair, clothing, background, lighting, and natural photographic texture.`;
}
