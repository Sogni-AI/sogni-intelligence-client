import { parseAspectRatio } from './imageDimensions.js';

export const MING_IMAGE_MODEL_ID = 'ming_image_02_design_int8_convrot';
export const MING_IMAGE_KEY = 'ming-image-design';

export function isMingImageModel(model: unknown): boolean {
  return model === MING_IMAGE_KEY || model === MING_IMAGE_MODEL_ID;
}

// Socket's SIZE_PRESETS_Z_IMAGE_1024. Keep 2K off until the 1.0.297 gate passes.
const landscapePresets = [[1024, 1024], [1152, 896], [1152, 864], [1248, 832], [1280, 720], [1344, 576]] as const;

export function mingImageSizeForAspect(aspectRatio?: string): { width: number; height: number } {
  const aspect = parseAspectRatio(aspectRatio);
  if (aspect?.type === 'exact') return { width: aspect.width, height: aspect.height };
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
  if (['jpg', 'jpeg'].includes(String(args.outputFormat ?? args.output_format))) {
    args.outputFormat = 'png';
    delete args.output_format;
  }
}
