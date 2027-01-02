import { PIXVERSE_DIMENSIONS, resolvePixverseVideoModelId } from './videoSettings.js';
import { collectErrorText } from './vendorModelPremium.js';

export const PIXVERSE_VIDEO_GUIDANCE = 'SFW only. Choose 3-60s in whole seconds (default 5), fixed 24 fps, 480p/720p/1080p/2K (default 720p). Native audio is on by default and free. Premium Spark covers output seconds plus the combined reference video duration rounded up. Use up to 20,000 prompt characters. MP4 only. No edit, extend, last-frame export, task type, LoRAs or negative prompt.';
export const PIXVERSE_FUSION_GUIDANCE = 'Use "pixverse-v7" for PixVerse V7 text-to-video or Fusion with up to 30 images, 5 videos and 5 audio clips (40 total, audio-only allowed). Each clip must be 3-30s, up to 30s combined per type. Give @Image1 , @Video1 and @Audio1 a role, with a space after each label. For one opening image use animate_photo.';
export const PIXVERSE_I2V_GUIDANCE = 'Use "pixverse-v7" for PixVerse V7 with one opening image only. No end frame or other references. Use generate_video for loose Fusion references, including audio alone.';

export function pixverseContentPolicyPayloadFromError(error: unknown, modelId?: string) {
  if (modelId && !resolvePixverseVideoModelId(modelId)) return null;
  const text = collectErrorText(error);
  if (!modelId && !/\bpixverse\b/i.test(text)) return null;
  const category = (error as { vendorFailureCategory?: string } | null)?.vendorFailureCategory;
  if (category !== 'content_policy' && !/content[_ ]policy|inappropriate content/i.test(text)) return null;
  return {
    error: 'pixverse_content_policy',
    message: 'PixVerse V7 refused the request under its content policy. Use safe-for-work prompts and references. There is no uncensored PixVerse variant.',
    retryPolicy: 'manual_user_confirmation',
    nextAction: 'wait_for_user',
  } as const;
}

/**
 * Shared by project submission and estimates, never by the hosted tool check: Chat and the API accept
 * and ignore some of these fields, and animate_photo takes several photos. It refuses only what Sogni's
 * servers refuse. They ignore a negative prompt, LoRAs and sampler settings, round a frame count to
 * whole seconds and map any size to the nearest tier, so those requests must keep working.
 */
export function pixverseArgumentError(args: Record<string, unknown>, tool?: 'animate_photo' | 'generate_video'): string | undefined {
  const unsupported = [
    'referenceImageEnd', 'endImageIndex', 'endImageIndices', 'referenceTaskType', 'seedanceTaskType',
    'referenceFileUrl', 'referenceLinkUrl',
  ].find(key => args[key] != null);
  if (unsupported) return `PixVerse V7 does not support ${unsupported}.`;
  if (args.outputFormat === 'mov' || args.returnLastFrame || (args.frameRole && args.frameRole !== 'start')) {
    return 'PixVerse V7 supports MP4 only, without end frames or last-frame export.';
  }
  if (args.tokenType === 'sogni') return 'PixVerse V7 requires Premium Spark.';
  if (args.fps !== undefined && args.fps !== 24) return 'PixVerse V7 is fixed at 24 fps.';
  const { duration } = args;
  if (duration !== undefined && (typeof duration !== 'number' || !Number.isInteger(duration) || duration < 3 || duration > 60)) {
    return 'PixVerse V7 requires 3-60 whole seconds.';
  }
  if (args.seed !== undefined && (typeof args.seed !== 'number' || !Number.isInteger(args.seed) || args.seed < 0 || args.seed > 2147483647)) {
    return 'PixVerse V7 requires an integer seed from 0 through 2147483647.';
  }
  if (typeof args.positivePrompt === 'string' && Array.from(args.positivePrompt).length > 20000) {
    return 'PixVerse V7 accepts at most 20,000 prompt characters.';
  }
  if (args.targetResolution !== undefined && ![480, 720, 1080, 1440].includes(args.targetResolution as number)) {
    return 'PixVerse V7 requires 480, 720, 1080 or 1440 (2K).';
  }
  if (args.ratio !== undefined && !Object.keys(PIXVERSE_DIMENSIONS[720]).includes(String(args.ratio))) {
    return 'PixVerse V7 requires a fixed supported ratio.';
  }
  const count = (kind: string) => {
    const key = 'reference' + kind;
    const refs = args[key + 'Indices'] ?? args[key + 'Urls'];
    const declared = args[key + 'Count'];
    const attached = (Array.isArray(refs) ? refs.length : 0) + (args[key] ? 1 : 0);
    return typeof declared === 'number' ? Math.max(declared, attached) : attached;
  };
  const images = count('Image'), videos = count('Video'), audio = count('Audio');
  if (images > 30 || videos > 5 || audio > 5) {
    return 'PixVerse V7 Fusion accepts up to 30 images, 5 videos and 5 audio clips (40 total).';
  }
  if (Array.isArray(args.sourceImageIndices) && args.sourceImageIndices.length > 1) {
    return 'PixVerse V7 accepts one opening image per clip.';
  }
  const opening = args.sourceImageIndex !== undefined || args.sourceImageIndices !== undefined;
  if ((args.referenceImage && (images > 1 || videos || audio)) ||
      ((tool === 'animate_photo' || opening) && (images || videos || audio))) {
    return 'PixVerse V7 cannot combine an opening image with Fusion references.';
  }
  if (tool === 'generate_video' && opening) return 'Use animate_photo for one PixVerse V7 opening image.';
}
