import { parseAspectRatio } from './imageDimensions.js';

export const MING_IMAGE_MODEL_ID = 'ming_image_02_design_int8_convrot';
export const MING_IMAGE_KEY = 'ming-image-design';

export function isMingImageModel(model: unknown): boolean {
  return model === MING_IMAGE_KEY || model === MING_IMAGE_MODEL_ID;
}

/** The fixed sampling recipe; sogni-client refuses any other value at project creation. */
export const MING_IMAGE_RECIPE = {
  steps: 12,
  guidance: 1,
  sampler: 'euler',
  scheduler: 'simple',
} as const;

export const MING_IMAGE_SIZE_LIMITS = {
  minDimension: 512,
  maxDimension: 1536,
  dimensionMultiple: 16,
  maxPixels: 1_048_576,
} as const;

function isMingImageSide(side: unknown): side is number {
  const { minDimension, maxDimension, dimensionMultiple } = MING_IMAGE_SIZE_LIMITS;
  return typeof side === 'number' && side >= minDimension && side <= maxDimension && side % dimensionMultiple === 0;
}

export function isMingImageSize(width: unknown, height: unknown): boolean {
  return isMingImageSide(width) && isMingImageSide(height) && width * height <= MING_IMAGE_SIZE_LIMITS.maxPixels;
}

// Socket's SIZE_PRESETS_Z_IMAGE_1024. Keep 2K off until the 1.0.297 gate passes.
const landscapePresets = [[1024, 1024], [1152, 896], [1152, 864], [1248, 832], [1280, 720], [1344, 576]] as const;

// For exact pixels, minimize the difference in long-side/short-side ratios first.
// Among equally close ratios, use the smallest Euclidean distance in requested pixels.
// Iterating shorter edges first breaks any remaining tie, including in portrait.
function nearestMingImageSize(width: number, height: number): { width: number; height: number } {
  if (isMingImageSize(width, height)) return { width, height };
  const { minDimension, maxDimension, dimensionMultiple, maxPixels } = MING_IMAGE_SIZE_LIMITS;
  const targetLong = Math.max(width, height);
  const targetShort = Math.min(width, height);
  const targetRatio = Math.min(targetLong / targetShort, maxDimension / minDimension);
  let best = { width: 1024, height: 1024 };
  let bestRatioError = Infinity;
  let bestDistance = Infinity;
  for (let short = minDimension; short * short <= maxPixels; short += dimensionMultiple) {
    const maxLong = Math.min(maxDimension, maxPixels / short);
    for (let long = short; long <= maxLong; long += dimensionMultiple) {
      const ratioError = Math.abs(long / short - targetRatio);
      const distance = Math.hypot(long - targetLong, short - targetShort);
      if (ratioError < bestRatioError || (ratioError === bestRatioError && distance < bestDistance)) {
        bestRatioError = ratioError;
        bestDistance = distance;
        best = width >= height ? { width: long, height: short } : { width: short, height: long };
      }
    }
  }
  return best;
}

export function mingImageSizeForAspect(aspectRatio?: string): { width: number; height: number } {
  const aspect = parseAspectRatio(aspectRatio);
  if (aspect?.type === 'exact') return nearestMingImageSize(aspect.width, aspect.height);
  const ratio = aspect?.type === 'ratio' ? aspect.ratioW / aspect.ratioH : 1;
  const landscapeRatio = Math.max(ratio, 1 / ratio);
  const [long, short] = landscapePresets.reduce((best, size) =>
    Math.abs(size[0] / size[1] - landscapeRatio) < Math.abs(best[0] / best[1] - landscapeRatio) ? size : best);
  return ratio >= 1 ? { width: long, height: short } : { width: short, height: long };
}

/** Apply a per-request change made on the approval card. */
export function applyMingBackgroundOverride(args: Record<string, unknown>, enabled: boolean): void {
  if (!enabled) {
    delete args.transparentBackground;
    return;
  }
  args.transparentBackground = true;
  const format = args.outputFormat ?? args.output_format;
  args.outputFormat = format === 'webp' ? 'webp' : 'png';
  delete args.output_format;
}
