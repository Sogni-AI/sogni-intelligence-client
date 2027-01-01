/**
 * Video Generation Settings
 */

import { parseAspectRatio } from "./imageDimensions.js";

// ============================================================================
// Model IDs & Types
// ============================================================================

export type VideoModelId =
  | "wan22"
  | "ltx23"
  | "ltx25"
  | Ltx25ConcreteModelId
  | "minimax-h3-t2v"
  | "minimax-h3-i2v"
  | "minimax-h3-flf2v"
  | "minimax-h3-r2v"
  | "minimax-h3-t2v-turbo"
  | "minimax-h3-i2v-turbo"
  | "minimax-h3-flf2v-turbo"
  | "minimax-h3-r2v-turbo"
  | "minimax-h3-fasth3-t2v-turbo"
  | "minimax-h3-fasth3-i2v-turbo"
  | "minimax-h3-fasth3-flf2v-turbo"
  | "minimax-h3-fasth3-t2v-turbo-2stage"
  | "minimax-h3-fasth3-i2v-turbo-2stage"
  | "minimax-h3-fasth3-flf2v-turbo-2stage"
  | "minimax-h3-fasth3-ia2v-turbo"
  | "minimax-h3-fasth3-flfa2v-turbo"
  | "minimax-h3-fasth3-a2v-turbo"
  | "minimax-h3-fasth3-ia2v-turbo-2stage"
  | "minimax-h3-fasth3-flfa2v-turbo-2stage"
  | "minimax-h3-fasth3-a2v-turbo-2stage"
  | "minimax-h3-r2v-2stage"
  | "minimax-h3-r2v-balanced-2stage"
  | "minimax-h3-fasth3-r2v-turbo"
  | "minimax-h3-fasth3-r2v-turbo-2stage"
  | "seedance2"
  | "seedance2-mini"
  | "seedance2-mini-uncensored"
  | "seedance2-5"
  | "seedance2-5-flash"
  | "seedance2-5-flash-uncensored"
  | "seedance2-5-uncensored"
  | "seedance2-6"
  | "seedance2-6-flash"
  | "seedance2-6-flash-uncensored"
  | "seedance2-6-uncensored"
  | "happyhorse-1.1-t2v"
  | "happyhorse-1.1-i2v"
  | "happyhorse-1.1-r2v"
  | "wan3.0-video"
  | "wan3.0-spicy-video"
  | "pixverse-v7"
  | "happywan"
  | "happywan-prime"
  | "happywan-uncensored"
  | "happywan-prime-uncensored";
export type VideoQualityTier = "fast" | "hq" | "pro";
export type Ltx23Workflow = "t2v" | "i2v" | "a2v" | "ia2v";
export type Ltx25Workflow = "t2v" | "i2v" | "a2v" | "ia2v" | "v2v";
export type Ltx25ConcreteModelId =
  | "ltx25-22b-int8_t2v_distilled"
  | "ltx25-22b-int8_i2v_distilled"
  | "ltx25-22b-int8_a2v_distilled"
  | "ltx25-22b-int8_ia2v_distilled"
  | "ltx25-22b-int8_t2v_dev"
  | "ltx25-22b-int8_i2v_dev"
  | "ltx25-22b-int8_a2v_dev"
  | "ltx25-22b-int8_ia2v_dev"
  | "ltx25-22b-int8_v2v_distilled"
  | "ltx25-22b-int8_v2v_dev";

export interface VideoModelConfig {
  model: string;
  /** Output fps sent to the worker. For WAN this is the interpolated playback rate. */
  fps: number;
  /**
   * Native generation fps used for frame-count math. When omitted, falls back to `fps`.
   * WAN 2.2 generates at 16fps internally and the worker interpolates up to `fps`.
   */
  internalFps?: number;
  steps?: number;
  guidance?: number;
  dimensionDivisor: number;
  minDimension: number;
  maxDimension: number;
  sampler?: string;
  scheduler?: string;
  /** WAN-specific: shift parameter */
  shift?: number;
  /** LTX 2.3-specific: I2V conditioning strength */
  strength?: number;
  /** Fixed shorter-side resolution tiers (e.g. LTX 2.3 snaps to 1088 or 768) */
  resolutionTiers?: number[];
  /** Source image shorter-side threshold: below this -> use lower tier */
  resolutionThreshold?: number;
  /** First valid frame count on the model's sampling grid. */
  frameBase?: number;
  /** Distance between valid frame counts. */
  frameStep?: number;
  minFrames?: number;
  maxFrames?: number;
  /** Maximum width × height accepted by the model. */
  maxPixels?: number;
  /** Whether the model produces a native audio track. */
  nativeAudio?: boolean;
  /** Whether callers can request a returned video without an audio track. */
  supportsAudioToggle?: boolean;
  /** Whether the model accepts a separate negative prompt. */
  supportsNegativePrompt?: boolean;
  /** Whether the vendor can derive output shape from source media. */
  supportsAdaptiveRatio?: boolean;
  /**
   * Whether Sogni lets the vendor choose output duration dynamically.
   * @deprecated Wan 3 smartDuration was retired on 2026-08-29 (the server and SDK
   * reject it); no model sets this to true. Send an explicit duration instead.
   */
  supportsSmartDuration?: boolean;
  /** Whether the vendor exposes prompt expansion control. */
  supportsPromptExtend?: boolean;
  /** Whether the vendor exposes a visible watermark option. */
  supportsWatermark?: boolean;
  /** Whether a public document URL can be used as context. */
  supportsDocumentReference?: boolean;
  /** Whether a public webpage URL can be used as context. */
  supportsWebpageReference?: boolean;
}

export const LTX23_DISTILLED_MODEL_IDS: Record<Ltx23Workflow, string> = {
  t2v: "ltx23-22b-fp8_t2v_distilled",
  i2v: "ltx23-22b-fp8_i2v_distilled",
  a2v: "ltx23-22b-fp8_a2v_distilled",
  ia2v: "ltx23-22b-fp8_ia2v_distilled",
};

export const LTX23_DEV_MODEL_IDS: Record<Ltx23Workflow, string> = {
  t2v: "ltx23-22b-fp8_t2v_dev",
  i2v: "ltx23-22b-fp8_i2v_dev",
  a2v: "ltx23-22b-fp8_a2v_dev",
  ia2v: "ltx23-22b-fp8_ia2v_dev",
};

export function getLtx23WorkflowModelIdForQuality(
  workflow: Ltx23Workflow,
  qualityTier: VideoQualityTier | undefined = "fast",
): string {
  return qualityTier === "pro"
    ? LTX23_DEV_MODEL_IDS[workflow]
    : LTX23_DISTILLED_MODEL_IDS[workflow];
}

export function getLtx23ModelNameForQuality(
  workflowName: string,
  qualityTier: VideoQualityTier | undefined = "fast",
): string {
  return qualityTier === "pro"
    ? `LTX 2.3 22B ${workflowName} Dev`
    : `LTX 2.3 22B ${workflowName} Distilled`;
}

export function getLtx23StepsForQuality(
  qualityTier: VideoQualityTier | undefined = "fast",
): number {
  return qualityTier === "pro" ? 20 : 8;
}

export const LTX25_DISTILLED_WORKFLOW_MODELS: Record<Ltx25Workflow, Ltx25ConcreteModelId> = {
  t2v: "ltx25-22b-int8_t2v_distilled",
  i2v: "ltx25-22b-int8_i2v_distilled",
  a2v: "ltx25-22b-int8_a2v_distilled",
  ia2v: "ltx25-22b-int8_ia2v_distilled",
  v2v: "ltx25-22b-int8_v2v_distilled",
};

export const LTX25_DEV_WORKFLOW_MODELS: Record<Ltx25Workflow, Ltx25ConcreteModelId> = {
  t2v: "ltx25-22b-int8_t2v_dev",
  i2v: "ltx25-22b-int8_i2v_dev",
  a2v: "ltx25-22b-int8_a2v_dev",
  ia2v: "ltx25-22b-int8_ia2v_dev",
  v2v: "ltx25-22b-int8_v2v_dev",
};

export function getLtx25WorkflowModelIdForQuality(
  workflow: Ltx25Workflow,
  _qualityTier: VideoQualityTier | undefined = "fast",
): Ltx25ConcreteModelId {
  // LTX 2.5 Dev checkpoints remain registered for internal validation, but
  // upstream has not published a supported ComfyUI Dev recipe. Keep every
  // public quality selector on the release-validated Distilled workflow.
  return LTX25_DISTILLED_WORKFLOW_MODELS[workflow];
}

export function getLtx25ModelNameForQuality(
  workflowName: string,
  _qualityTier: VideoQualityTier | undefined = "fast",
): string {
  return `LTX 2.5 22B ${workflowName} Distilled`;
}

export function getLtx25StepsForQuality(
  _qualityTier: VideoQualityTier | undefined = "fast",
): number {
  return 8;
}

/**
 * Wan 2.2 renders at most 1,048,576 pixels per frame (1024x1024), with each
 * side between 480 and 1536. The network refuses any other size with error
 * 4101 rather than resizing it (sogni-socket 94a217e1, live 2026-09-25).
 */
export const WAN22_MAX_VIDEO_PIXELS = 1_048_576;
export const WAN22_MIN_VIDEO_SIDE = 480;
export const WAN22_MAX_VIDEO_SIDE = 1536;

/**
 * Why the network refuses a requested Wan 2.2 size, or null when it can render
 * it. The text matches the network's own 4101 message word for word, so a
 * caller that stops early says exactly what the network would. Use it on a size
 * someone asked for; a size the caller picks itself should come from
 * `calculateVideoDimensions`, which already stays inside these limits.
 */
export function getWan22VideoSizeRefusal(width: number, height: number): string | null {
  const fmt = (value: number) => value.toLocaleString("en-US");
  const w = Number(width) || 0;
  const h = Number(height) || 0;
  const valid =
    `Choose 1024×1024, 1280×720, 720×1280, or any other size of at most ${fmt(WAN22_MAX_VIDEO_PIXELS)} pixels, ` +
    `with each side between ${WAN22_MIN_VIDEO_SIDE} and ${WAN22_MAX_VIDEO_SIDE}.`;
  if (w && h && w * h > WAN22_MAX_VIDEO_PIXELS) {
    return (
      `Wan 2.2 cannot render this video size. ${w}×${h} is ${fmt(w * h)} pixels; ` +
      `Wan 2.2 renders at most ${fmt(WAN22_MAX_VIDEO_PIXELS)} pixels per frame (1024×1024). ${valid}`
    );
  }
  const outOfRange = ([["width", w], ["height", h]] as const).find(
    ([, side]) => side && (side < WAN22_MIN_VIDEO_SIDE || side > WAN22_MAX_VIDEO_SIDE),
  );
  if (outOfRange) {
    return (
      `Wan 2.2 cannot render this video size. A ${outOfRange[0]} of ${outOfRange[1]} is outside ` +
      `Wan 2.2's ${WAN22_MIN_VIDEO_SIDE}–${WAN22_MAX_VIDEO_SIDE} pixel range. ${valid}`
    );
  }
  return null;
}

export const VIDEO_MODEL_CONFIGS: Record<VideoModelId, VideoModelConfig> = {
  wan22: {
    model: "wan_v2.2-14b-fp8_i2v_lightx2v",
    fps: 32,
    internalFps: 16,
    steps: 6,
    guidance: 5.0,
    dimensionDivisor: 16,
    minDimension: WAN22_MIN_VIDEO_SIDE,
    maxDimension: WAN22_MAX_VIDEO_SIDE,
    maxPixels: WAN22_MAX_VIDEO_PIXELS,
    sampler: "euler",
    scheduler: "simple",
    shift: 8.0,
  },
  ltx23: {
    model: LTX23_DISTILLED_MODEL_IDS.i2v,
    fps: 24,
    steps: getLtx23StepsForQuality("fast"),
    guidance: 1.0,
    dimensionDivisor: 64,
    minDimension: 640,
    maxDimension: 3840,
    sampler: "euler",
    scheduler: "simple",
    strength: 0.9,
    resolutionTiers: [1088, 768],
    resolutionThreshold: 720,
  },
  ltx25: {
    model: LTX25_DISTILLED_WORKFLOW_MODELS.i2v,
    fps: 24,
    steps: getLtx25StepsForQuality("fast"),
    guidance: 1.0,
    dimensionDivisor: 64,
    minDimension: 640,
    maxDimension: 3840,
    sampler: "euler_ancestral",
    scheduler: "manual_sigmas",
    strength: 0.7,
    resolutionTiers: [1088, 768],
    resolutionThreshold: 720,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: true,
  },
  "ltx25-22b-int8_t2v_distilled": {
    model: LTX25_DISTILLED_WORKFLOW_MODELS.t2v,
    fps: 24,
    steps: 8,
    guidance: 1.0,
    dimensionDivisor: 64,
    minDimension: 640,
    maxDimension: 3840,
    sampler: "euler_ancestral",
    scheduler: "manual_sigmas",
    resolutionTiers: [1088, 768],
    resolutionThreshold: 720,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: true,
  },
  "ltx25-22b-int8_i2v_distilled": {
    model: LTX25_DISTILLED_WORKFLOW_MODELS.i2v,
    fps: 24,
    steps: 8,
    guidance: 1.0,
    dimensionDivisor: 64,
    minDimension: 640,
    maxDimension: 3840,
    sampler: "euler_ancestral",
    scheduler: "manual_sigmas",
    strength: 0.7,
    resolutionTiers: [1088, 768],
    resolutionThreshold: 720,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: true,
  },
  "ltx25-22b-int8_a2v_distilled": {
    model: LTX25_DISTILLED_WORKFLOW_MODELS.a2v,
    fps: 24,
    steps: 8,
    guidance: 1.0,
    dimensionDivisor: 64,
    minDimension: 640,
    maxDimension: 3840,
    sampler: "euler_ancestral",
    scheduler: "manual_sigmas",
    resolutionTiers: [1088, 768],
    resolutionThreshold: 720,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: true,
  },
  "ltx25-22b-int8_ia2v_distilled": {
    model: LTX25_DISTILLED_WORKFLOW_MODELS.ia2v,
    fps: 24,
    steps: 8,
    guidance: 1.0,
    dimensionDivisor: 64,
    minDimension: 640,
    maxDimension: 3840,
    sampler: "euler_ancestral",
    scheduler: "manual_sigmas",
    strength: 0.7,
    resolutionTiers: [1088, 768],
    resolutionThreshold: 720,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: true,
  },
  "ltx25-22b-int8_t2v_dev": {
    model: LTX25_DEV_WORKFLOW_MODELS.t2v,
    fps: 24,
    steps: 30,
    guidance: 3.0,
    dimensionDivisor: 64,
    minDimension: 640,
    maxDimension: 3840,
    sampler: "euler_ancestral",
    scheduler: "manual_sigmas",
    resolutionTiers: [1088, 768],
    resolutionThreshold: 720,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: true,
  },
  "ltx25-22b-int8_i2v_dev": {
    model: LTX25_DEV_WORKFLOW_MODELS.i2v,
    fps: 24,
    steps: 30,
    guidance: 3.0,
    dimensionDivisor: 64,
    minDimension: 640,
    maxDimension: 3840,
    sampler: "euler_ancestral",
    scheduler: "manual_sigmas",
    strength: 0.7,
    resolutionTiers: [1088, 768],
    resolutionThreshold: 720,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: true,
  },
  "ltx25-22b-int8_a2v_dev": {
    model: LTX25_DEV_WORKFLOW_MODELS.a2v,
    fps: 24,
    steps: 30,
    guidance: 3.0,
    dimensionDivisor: 64,
    minDimension: 640,
    maxDimension: 3840,
    sampler: "euler_ancestral",
    scheduler: "manual_sigmas",
    resolutionTiers: [1088, 768],
    resolutionThreshold: 720,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: true,
  },
  "ltx25-22b-int8_ia2v_dev": {
    model: LTX25_DEV_WORKFLOW_MODELS.ia2v,
    fps: 24,
    steps: 30,
    guidance: 3.0,
    dimensionDivisor: 64,
    minDimension: 640,
    maxDimension: 3840,
    sampler: "euler_ancestral",
    scheduler: "manual_sigmas",
    strength: 0.7,
    resolutionTiers: [1088, 768],
    resolutionThreshold: 720,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: true,
  },
  "ltx25-22b-int8_v2v_distilled": {
    model: LTX25_DISTILLED_WORKFLOW_MODELS.v2v,
    fps: 24,
    steps: 8,
    guidance: 1.0,
    dimensionDivisor: 64,
    minDimension: 640,
    maxDimension: 3840,
    sampler: "euler_ancestral",
    scheduler: "manual_sigmas",
    strength: 0.85,
    resolutionTiers: [1088, 768],
    resolutionThreshold: 720,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: true,
  },
  "ltx25-22b-int8_v2v_dev": {
    model: LTX25_DEV_WORKFLOW_MODELS.v2v,
    fps: 24,
    steps: 30,
    guidance: 3.0,
    dimensionDivisor: 64,
    minDimension: 640,
    maxDimension: 3840,
    sampler: "euler_ancestral",
    scheduler: "manual_sigmas",
    strength: 0.85,
    resolutionTiers: [1088, 768],
    resolutionThreshold: 720,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: true,
  },
  "minimax-h3-t2v": {
    model: "minimax-h3-fl2va-fp8_t2v",
    fps: 24,
    steps: 20,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "res_multistep",
    scheduler: "simple",
    resolutionTiers: [768],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  "minimax-h3-i2v": {
    model: "minimax-h3-fl2va-fp8_i2v",
    fps: 24,
    steps: 20,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "res_multistep",
    scheduler: "simple",
    resolutionTiers: [768],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  "minimax-h3-flf2v": {
    model: "minimax-h3-fl2va-fp8_flf2v",
    fps: 24,
    steps: 20,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "res_multistep",
    scheduler: "simple",
    resolutionTiers: [768],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  "minimax-h3-r2v": {
    model: "minimax-h3-ref2va-fp8_r2v",
    fps: 24,
    steps: 20,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "res_multistep",
    scheduler: "simple",
    resolutionTiers: [768],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  // MiniMax H3 Turbo uses LightX2V four-step LoRAs. The FL2VA worker graphs own
  // ER-SDE sampling, while Ref2VA Turbo follows its upstream Euler recipe.
  "minimax-h3-t2v-turbo": {
    model: "minimax-h3-fl2va-fp8_t2v_turbo",
    fps: 24,
    steps: 4,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    scheduler: "simple",
    resolutionTiers: [768],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  "minimax-h3-i2v-turbo": {
    model: "minimax-h3-fl2va-fp8_i2v_turbo",
    fps: 24,
    steps: 4,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    scheduler: "simple",
    resolutionTiers: [768],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  "minimax-h3-flf2v-turbo": {
    model: "minimax-h3-fl2va-fp8_flf2v_turbo",
    fps: 24,
    steps: 4,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    scheduler: "simple",
    resolutionTiers: [768],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  "minimax-h3-r2v-turbo": {
    model: "minimax-h3-ref2va-fp8_r2v_turbo",
    fps: 24,
    steps: 4,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "euler",
    scheduler: "simple",
    resolutionTiers: [544],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  // MiniMax H3 reference-to-video two-stage (Comfy worker 1.0.218+): the tier
  // renders its Ref2VA canvas, then the worker enlarges it 2x and refines it,
  // so the clip is delivered at twice the canvas with the same frames, audio
  // and references. Request shape, references and LoRAs match the one-stage
  // R2V selector of the same tier (Standard 20 steps res_multistep/simple,
  // Balanced 8 steps Euler/simple); only the canvas tiers differ, and
  // targetResolution names the delivered class (MINIMAX_H3_TWO_STAGE_RESOLUTIONS).
  "minimax-h3-r2v-2stage": {
    model: "minimax-h3-ref2va-fp8_r2v_2stage",
    fps: 24,
    steps: 20,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "res_multistep",
    scheduler: "simple",
    resolutionTiers: [768, 544, 384],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  "minimax-h3-r2v-balanced-2stage": {
    model: "minimax-h3-ref2va-fp8_r2v_balanced_2stage",
    fps: 24,
    steps: 8,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "euler",
    scheduler: "simple",
    resolutionTiers: [768, 544, 384],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  // FastH3 Reference (Comfy worker 1.0.240+): FastVideo's FastH3 Omni, the
  // FastH3 tier's own distilled Ref2VA checkpoint. It runs 8 steps Euler/simple
  // although its socket id ends in `_turbo`, with the same references, catalog
  // LoRAs (no Personal LoRAs) and canvas as the other R2V selectors. Its two-stage selector renders the
  // canvas and delivers twice it, like the Ref2VA two-stage selectors.
  "minimax-h3-fasth3-r2v-turbo": {
    model: "minimax-h3-fastvideo-omni-int8_r2v_turbo",
    fps: 24,
    steps: 8,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "euler",
    scheduler: "simple",
    resolutionTiers: [768],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  "minimax-h3-fasth3-r2v-turbo-2stage": {
    model: "minimax-h3-fastvideo-omni-int8_r2v_turbo_2stage",
    fps: 24,
    steps: 8,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "euler",
    scheduler: "simple",
    resolutionTiers: [768, 544, 384],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  // FastH3 is the FastVideo VSA four-step recipe. It is separate from the
  // existing LightX2V Turbo selectors and is qualified only with Euler/simple.
  "minimax-h3-fasth3-t2v-turbo": {
    model: "minimax-h3-fastvideo-int8_t2v_turbo",
    fps: 24,
    steps: 4,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "euler",
    scheduler: "simple",
    resolutionTiers: [768],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  "minimax-h3-fasth3-i2v-turbo": {
    model: "minimax-h3-fastvideo-int8_i2v_turbo",
    fps: 24,
    steps: 4,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "euler",
    scheduler: "simple",
    resolutionTiers: [768],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  "minimax-h3-fasth3-flf2v-turbo": {
    model: "minimax-h3-fastvideo-int8_flf2v_turbo",
    fps: 24,
    steps: 4,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "euler",
    scheduler: "simple",
    resolutionTiers: [768],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  // FastH3 two-stage renders the FastH3 canvas, then the worker enlarges it 2x
  // and refines it: the clip is delivered at exactly twice the canvas with the
  // same frames and audio. Request shape, sampling, and LoRAs match the base
  // FastH3 id; only the canvas tiers differ. targetResolution names the
  // delivered class (MINIMAX_H3_TWO_STAGE_RESOLUTIONS): 720 renders a 384 px
  // short edge, 1080 renders 544, and 1440 (2K, the default) renders 768.
  "minimax-h3-fasth3-t2v-turbo-2stage": {
    model: "minimax-h3-fastvideo-int8_t2v_turbo_2stage",
    fps: 24,
    steps: 4,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "euler",
    scheduler: "simple",
    resolutionTiers: [768, 544, 384],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  "minimax-h3-fasth3-i2v-turbo-2stage": {
    model: "minimax-h3-fastvideo-int8_i2v_turbo_2stage",
    fps: 24,
    steps: 4,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "euler",
    scheduler: "simple",
    resolutionTiers: [768, 544, 384],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  "minimax-h3-fasth3-flf2v-turbo-2stage": {
    model: "minimax-h3-fastvideo-int8_flf2v_turbo_2stage",
    fps: 24,
    steps: 4,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "euler",
    scheduler: "simple",
    resolutionTiers: [768, 544, 384],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsNegativePrompt: false,
  },
  // FastH3 audio guide (Comfy worker 1.0.217+): the FastH3 graph with the
  // uploaded audio pinned as a clean guide from frame 0 and muxed into the
  // output, so the returned clip always carries that audio (no audio toggle).
  // ia2v takes a first frame, flfa2v a first and a last frame, a2v audio only.
  // Sampling, grid and canvas match FastH3; LoRAs are not qualified on these
  // graphs. The two-stage forms follow the FastH3 two-stage canvas tiers.
  "minimax-h3-fasth3-ia2v-turbo": {
    model: "minimax-h3-fastvideo-int8_ia2v_turbo",
    fps: 24,
    steps: 4,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "euler",
    scheduler: "simple",
    resolutionTiers: [768],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: false,
    supportsNegativePrompt: false,
  },
  "minimax-h3-fasth3-flfa2v-turbo": {
    model: "minimax-h3-fastvideo-int8_flfa2v_turbo",
    fps: 24,
    steps: 4,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "euler",
    scheduler: "simple",
    resolutionTiers: [768],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: false,
    supportsNegativePrompt: false,
  },
  "minimax-h3-fasth3-a2v-turbo": {
    model: "minimax-h3-fastvideo-int8_a2v_turbo",
    fps: 24,
    steps: 4,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "euler",
    scheduler: "simple",
    resolutionTiers: [768],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: false,
    supportsNegativePrompt: false,
  },
  "minimax-h3-fasth3-ia2v-turbo-2stage": {
    model: "minimax-h3-fastvideo-int8_ia2v_turbo_2stage",
    fps: 24,
    steps: 4,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "euler",
    scheduler: "simple",
    resolutionTiers: [768, 544, 384],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: false,
    supportsNegativePrompt: false,
  },
  "minimax-h3-fasth3-flfa2v-turbo-2stage": {
    model: "minimax-h3-fastvideo-int8_flfa2v_turbo_2stage",
    fps: 24,
    steps: 4,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "euler",
    scheduler: "simple",
    resolutionTiers: [768, 544, 384],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: false,
    supportsNegativePrompt: false,
  },
  "minimax-h3-fasth3-a2v-turbo-2stage": {
    model: "minimax-h3-fastvideo-int8_a2v_turbo_2stage",
    fps: 24,
    steps: 4,
    guidance: 1,
    dimensionDivisor: 32,
    minDimension: 32,
    maxDimension: 1344,
    sampler: "euler",
    scheduler: "simple",
    resolutionTiers: [768, 544, 384],
    frameBase: 124,
    frameStep: 17,
    minFrames: 124,
    maxFrames: 362,
    maxPixels: 1_032_192,
    nativeAudio: true,
    supportsAudioToggle: false,
    supportsNegativePrompt: false,
  },
  // Seedance 2.0 routes through Sogni Socket's hosted model job path.
  // The socket re-derives ratio from width/height and duration from
  // frames/fps for vendor models, so we use permissive constraints here
  // (dimensionDivisor: 1, generous min/max). The mapped SDK model ID is
  // the canonical Seedance socket tier.
  seedance2: {
    model: "seedance-2-0",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 1,
    maxDimension: 99999,
  },
  "seedance2-mini": {
    model: "seedance-2-0-mini",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 1,
    maxDimension: 1280,
  },
  // Seedance 2.0 Mini Uncensored: the same model and limits as Seedance 2.0
  // Mini under its own canonical id. Never map it to "seedance-2-0-mini".
  "seedance2-mini-uncensored": {
    model: "seedance-2-0-mini-uncensored",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 1,
    maxDimension: 1280,
  },
  // Seedance 2.5 supports up to 4K (4398px ultrawide) and renders up to 30s
  // per call, so its frame ceiling is double the 2.0 family's.
  "seedance2-5": {
    model: "seedance-2-5",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 1,
    maxDimension: 4398,
    minFrames: 97,
    maxFrames: 721,
  },
  "seedance2-5-flash": {
    model: "seedance-2-5-flash",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 1,
    maxDimension: 1470,
    minFrames: 97,
    maxFrames: 721,
  },
  "seedance2-5-flash-uncensored": {
    model: "seedance-2-5-flash-uncensored",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 1,
    maxDimension: 1470,
    minFrames: 97,
    maxFrames: 721,
  },
  // Seedance 2.5 Uncensored: the same model and limits as Seedance 2.5 under
  // its own canonical id. Never map it to "seedance-2-5".
  "seedance2-5-uncensored": {
    model: "seedance-2-5-uncensored",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 1,
    maxDimension: 4398,
    minFrames: 97,
    maxFrames: 721,
  },
  // Seedance 2.6 supports 720p/1080p/4K (no 480p; 4398px ultrawide) and 4-30s.
  "seedance2-6": {
    model: "seedance-2-6",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 1,
    maxDimension: 4398,
    minFrames: 97,
    maxFrames: 721,
  },
  // Seedance 2.6 Flash supports 480p/720p/1080p (no 4K; 2206px ultrawide) and 4-30s.
  "seedance2-6-flash": {
    model: "seedance-2-6-flash",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 1,
    maxDimension: 2206,
    minFrames: 97,
    maxFrames: 721,
  },
  "seedance2-6-flash-uncensored": {
    model: "seedance-2-6-flash-uncensored",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 1,
    maxDimension: 2206,
    minFrames: 97,
    maxFrames: 721,
  },
  // Seedance 2.6 Uncensored: the same model and limits as Seedance 2.6 under
  // its own canonical id. Never map it to "seedance-2-6".
  "seedance2-6-uncensored": {
    model: "seedance-2-6-uncensored",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 1,
    maxDimension: 4398,
    minFrames: 97,
    maxFrames: 721,
  },
  // Alibaba HappyHorse 1.1 routes through Sogni Socket's vendor-job path to
  // Alibaba DashScope (Singapore). The socket re-derives ratio from
  // width/height and duration from frames/fps for vendor models, so we use
  // permissive constraints here. Unlike Seedance there is no mini tier —
  // each mode (t2v/i2v/r2v) is its own canonical model id. 1080P is the upper
  // bound, so maxDimension is capped at 1920.
  "happyhorse-1.1-t2v": {
    model: "happyhorse-1.1-t2v",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 1,
    maxDimension: 1920,
  },
  "happyhorse-1.1-i2v": {
    model: "happyhorse-1.1-i2v",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 1,
    maxDimension: 1920,
  },
  "happyhorse-1.1-r2v": {
    model: "happyhorse-1.1-r2v",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 1,
    maxDimension: 1920,
  },
  "wan3.0-video": {
    model: "wan3.0-video",
    fps: 30,
    dimensionDivisor: 1,
    minDimension: 480,
    maxDimension: 1920,
    frameBase: 1,
    frameStep: 1,
    minFrames: 61,
    maxFrames: 901,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsAdaptiveRatio: true,
    supportsSmartDuration: false,
    supportsPromptExtend: true,
    supportsWatermark: true,
    supportsDocumentReference: true,
    supportsWebpageReference: true,
  },
  "wan3.0-spicy-video": {
    model: "wan3.0-spicy-video",
    fps: 30,
    dimensionDivisor: 1,
    minDimension: 480,
    maxDimension: 1920,
    frameBase: 1,
    frameStep: 1,
    minFrames: 61,
    maxFrames: 901,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsAdaptiveRatio: true,
    supportsSmartDuration: false,
    supportsPromptExtend: true,
  },
  // Alibaba HappyWan & HappyWan Prime (2026-12): unified multimodal video
  // models at fixed 24 fps, 2-45s, 480p/720p/1080p, native audio toggle,
  // mp4/mov output, returnLastFrame, and reference/edit/extend modes.
  happywan: {
    model: "happywan",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 432,
    maxDimension: 2206,
    frameBase: 1,
    frameStep: 1,
    minFrames: 49,
    maxFrames: 1081,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsAdaptiveRatio: true,
    supportsSmartDuration: false,
    supportsPromptExtend: false,
    supportsWatermark: false,
    supportsDocumentReference: false,
    supportsWebpageReference: false,
  },
  "happywan-prime": {
    model: "happywan-prime",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 432,
    maxDimension: 2206,
    frameBase: 1,
    frameStep: 1,
    minFrames: 49,
    maxFrames: 1081,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsAdaptiveRatio: true,
    supportsSmartDuration: false,
    supportsPromptExtend: false,
    supportsWatermark: false,
    supportsDocumentReference: false,
    supportsWebpageReference: false,
  },
  "happywan-uncensored": {
    model: "happywan-uncensored",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 432,
    maxDimension: 2206,
    frameBase: 1,
    frameStep: 1,
    minFrames: 49,
    maxFrames: 1081,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsAdaptiveRatio: true,
    supportsSmartDuration: false,
    supportsPromptExtend: false,
    supportsWatermark: false,
    supportsDocumentReference: false,
    supportsWebpageReference: false,
  },
  "happywan-prime-uncensored": {
    model: "happywan-prime-uncensored",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 432,
    maxDimension: 2206,
    frameBase: 1,
    frameStep: 1,
    minFrames: 49,
    maxFrames: 1081,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsAdaptiveRatio: true,
    supportsSmartDuration: false,
    supportsPromptExtend: false,
    supportsWatermark: false,
    supportsDocumentReference: false,
    supportsWebpageReference: false,
  },
  "pixverse-v7": {
    model: "pixverse-v7",
    fps: 24,
    dimensionDivisor: 1,
    minDimension: 432,
    maxDimension: 2880,
    frameBase: 1,
    frameStep: 24,
    minFrames: 73,
    maxFrames: 1441,
    nativeAudio: true,
    supportsAudioToggle: true,
    supportsAdaptiveRatio: false,
    supportsSmartDuration: false,
    supportsPromptExtend: false,
    supportsWatermark: false,
    supportsDocumentReference: false,
    supportsWebpageReference: false,
  },
};

/**
 * MiniMax H3 two-stage: every spelling that names it. The FastH3 family alias
 * picks t2v/i2v/flf2v the same way `minimax-h3-fasth3-turbo` does; the six
 * FastH3 selectors (three video modes, three audio-guide modes) map to the six
 * FastH3 socket ids, the two reference-to-video selectors (Standard and
 * Balanced) map to the two Ref2VA `_2stage` socket ids, and the FastH3
 * Reference selector maps to its own `_2stage` socket id.
 */
export const MINIMAX_H3_TWO_STAGE_MODEL_IDS: readonly string[] = Object.freeze([
  "minimax-h3-fasth3-turbo-2stage",
  "minimax-h3-fasth3-t2v-turbo-2stage",
  "minimax-h3-fasth3-i2v-turbo-2stage",
  "minimax-h3-fasth3-flf2v-turbo-2stage",
  "minimax-h3-fasth3-ia2v-turbo-2stage",
  "minimax-h3-fasth3-flfa2v-turbo-2stage",
  "minimax-h3-fasth3-a2v-turbo-2stage",
  "minimax-h3-r2v-2stage",
  "minimax-h3-r2v-balanced-2stage",
  "minimax-h3-r2v-prism-2stage",
  "minimax-h3-r2v-singularity-v3-2stage",
  "minimax-h3-fasth3-r2v-turbo-2stage",
  "minimax-h3-fastvideo-int8_t2v_turbo_2stage",
  "minimax-h3-fastvideo-int8_i2v_turbo_2stage",
  "minimax-h3-fastvideo-int8_flf2v_turbo_2stage",
  "minimax-h3-fastvideo-int8_ia2v_turbo_2stage",
  "minimax-h3-fastvideo-int8_flfa2v_turbo_2stage",
  "minimax-h3-fastvideo-int8_a2v_turbo_2stage",
  "minimax-h3-ref2va-fp8_r2v_2stage",
  "minimax-h3-ref2va-fp8_r2v_balanced_2stage",
  "minimax-h3-prism-int8_r2v_2stage",
  "minimax-h3-singularity-v3-int8_r2v_2stage",
  "minimax-h3-fastvideo-omni-int8_r2v_turbo_2stage",
]);

/** The inputs a MiniMax H3 FastH3 audio-guide mode takes besides its audio. */
export type MinimaxH3AudioGuideMode = "ia2v" | "flfa2v" | "a2v";

/**
 * The MiniMax H3 FastH3 audio-guide sound_to_video selectors, each followed by
 * its two-stage form, mapped to their socket ids (Comfy worker 1.0.217+). The
 * uploaded audio drives the picture from frame 0 and is kept in the output.
 */
export const MINIMAX_H3_AUDIO_GUIDE_SOCKET_MODEL_IDS: Readonly<Record<string, string>> = Object.freeze({
  "minimax-h3-fasth3-ia2v-turbo": "minimax-h3-fastvideo-int8_ia2v_turbo",
  "minimax-h3-fasth3-ia2v-turbo-2stage": "minimax-h3-fastvideo-int8_ia2v_turbo_2stage",
  "minimax-h3-fasth3-flfa2v-turbo": "minimax-h3-fastvideo-int8_flfa2v_turbo",
  "minimax-h3-fasth3-flfa2v-turbo-2stage": "minimax-h3-fastvideo-int8_flfa2v_turbo_2stage",
  "minimax-h3-fasth3-a2v-turbo": "minimax-h3-fastvideo-int8_a2v_turbo",
  "minimax-h3-fasth3-a2v-turbo-2stage": "minimax-h3-fastvideo-int8_a2v_turbo_2stage",
});

/** Every spelling of a MiniMax H3 FastH3 audio-guide model: the selectors and the socket ids. */
export const MINIMAX_H3_AUDIO_GUIDE_MODEL_IDS: readonly string[] = Object.freeze([
  ...Object.keys(MINIMAX_H3_AUDIO_GUIDE_SOCKET_MODEL_IDS),
  ...Object.values(MINIMAX_H3_AUDIO_GUIDE_SOCKET_MODEL_IDS),
]);

/** A two-stage clip is delivered at exactly this multiple of its canvas. */
export const MINIMAX_H3_TWO_STAGE_DELIVERED_SCALE = 2 as const;

/** One MiniMax H3 two-stage delivered-resolution class. */
export interface MinimaxH3TwoStageResolution {
  /** The `targetResolution` that names this class: the delivered short-edge class. */
  readonly targetResolution: 720 | 1080 | 1440;
  /** Short edge of the canvas FastH3 renders (the width/height sent to the socket). */
  readonly canvasShortEdge: 384 | 544 | 768;
  /** Short edge of the delivered clip: twice the canvas. */
  readonly deliveredShortEdge: 768 | 1088 | 1536;
}

/**
 * The MiniMax H3 two-stage size table, the only place these sizes live. For a
 * two-stage selector `targetResolution` names the delivered class, and the
 * canvas keeps the requested aspect on the 32 px grid (1344x768 renders
 * 672x384, 960x544, or 1344x768 and is delivered at 1344x768, 1920x1088, or
 * 2688x1536). Omitted, 1536, and "2K" mean 1440.
 */
export const MINIMAX_H3_TWO_STAGE_RESOLUTIONS: readonly MinimaxH3TwoStageResolution[] = Object.freeze([
  Object.freeze({ targetResolution: 720, canvasShortEdge: 384, deliveredShortEdge: 768 }),
  Object.freeze({ targetResolution: 1080, canvasShortEdge: 544, deliveredShortEdge: 1088 }),
  Object.freeze({ targetResolution: 1440, canvasShortEdge: 768, deliveredShortEdge: 1536 }),
] as const);

/** The delivered class an omitted two-stage `targetResolution` gets: 2K. */
export const MINIMAX_H3_TWO_STAGE_DEFAULT_TARGET_RESOLUTION = 1440 as const;

function normalizeMinimaxH3TwoStageTargetResolution(targetResolution: number | string): number {
  if (typeof targetResolution === "number") {
    return targetResolution === 1536 ? 1440 : targetResolution;
  }
  const spelled = targetResolution.trim().toLowerCase().replace(/p$/, "");
  if (spelled === "2k" || spelled === "1536") return 1440;
  return /^\d+$/.test(spelled) ? Number(spelled) : Number.NaN;
}

/**
 * The canvas short edge FastH3 renders for a two-stage `targetResolution`:
 * 720 -> 384, 1080 -> 544, 1440 / 1536 / "2K" / omitted -> 768 (a "p" suffix
 * is accepted). Any other value throws: the delivered class is ambiguous (768
 * could mean either the delivered size of 720 or the 2K canvas), so it is never
 * guessed.
 */
export function minimaxH3TwoStageCanvasShortEdge(
  targetResolution?: number | string | null,
): MinimaxH3TwoStageResolution["canvasShortEdge"] {
  const requested = targetResolution === undefined || targetResolution === null
    ? MINIMAX_H3_TWO_STAGE_DEFAULT_TARGET_RESOLUTION
    : normalizeMinimaxH3TwoStageTargetResolution(targetResolution);
  const row = MINIMAX_H3_TWO_STAGE_RESOLUTIONS.find(entry => entry.targetResolution === requested);
  if (!row) {
    throw new Error(
      `MiniMax H3 two-stage targetResolution must be 720, 1080, or 1440 (2K; also 1536 or "2K"), or omitted for 2K; received ${String(targetResolution)}`,
    );
  }
  return row.canvasShortEdge;
}

function normalizeMinimaxH3ModelSpelling(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_.]+/g, "-").replace(/-+/g, "-");
}

const NORMALIZED_MINIMAX_H3_TWO_STAGE_MODEL_IDS: ReadonlySet<string> = new Set(
  MINIMAX_H3_TWO_STAGE_MODEL_IDS.map(normalizeMinimaxH3ModelSpelling),
);

const MINIMAX_H3_AUDIO_GUIDE_MODE_PATTERN =
  /^minimax-h3-(?:fasth3|fastvideo-int8)-(ia2v|flfa2v|a2v)-turbo(?:-2stage)?$/;

/**
 * The audio-guide mode of a MiniMax H3 FastH3 audio selector or socket id (any
 * `_`/`-` spelling, two-stage included), or null for every other model.
 */
export function minimaxH3AudioGuideMode(modelId: string | null | undefined): MinimaxH3AudioGuideMode | null {
  if (typeof modelId !== "string") return null;
  const match = MINIMAX_H3_AUDIO_GUIDE_MODE_PATTERN.exec(normalizeMinimaxH3ModelSpelling(modelId));
  return match ? (match[1] as MinimaxH3AudioGuideMode) : null;
}

/** True for a MiniMax H3 FastH3 audio-guide selector or socket id, two-stage included. */
export function isMinimaxH3AudioGuideModelId(modelId: string | null | undefined): boolean {
  return minimaxH3AudioGuideMode(modelId) !== null;
}

/**
 * Why a MiniMax H3 FastH3 audio-guide request cannot run with the frames it
 * names, or null when they fit its mode: ia2v needs a first frame and no last
 * frame, flfa2v needs both, a2v takes no image. The socket refuses the same
 * mismatches; callers use this to refuse before a paid request is built.
 */
export function minimaxH3AudioGuideFrameInputError(
  modelId: string,
  frames: { hasFirstFrame: boolean; hasLastFrame: boolean },
): string | null {
  const mode = minimaxH3AudioGuideMode(modelId);
  if (!mode) return null;
  if (mode === "flfa2v") {
    if (!frames.hasFirstFrame || !frames.hasLastFrame) {
      return `${modelId} (MiniMax H3 first/last frame + audio) needs a first frame (sourceImageIndex) and a last frame (endImageIndex).`;
    }
    return null;
  }
  if (mode === "ia2v") {
    if (!frames.hasFirstFrame) {
      return `${modelId} (MiniMax H3 image + audio) needs a first-frame image (sourceImageIndex).`;
    }
    if (frames.hasLastFrame) {
      return `${modelId} (MiniMax H3 image + audio) takes no last frame; use minimax-h3-fasth3-flfa2v-turbo for first and last frames.`;
    }
    return null;
  }
  if (frames.hasFirstFrame || frames.hasLastFrame) {
    return `${modelId} (MiniMax H3 audio only) takes no image; use minimax-h3-fasth3-ia2v-turbo for a first frame or minimax-h3-fasth3-flfa2v-turbo for first and last frames.`;
  }
  return null;
}

/** True for a two-stage FastH3 or Ref2VA selector, family alias, or socket id (any `_`/`-` spelling). */
export function isMinimaxH3TwoStageModelId(modelId: string | null | undefined): boolean {
  return typeof modelId === "string"
    && NORMALIZED_MINIMAX_H3_TWO_STAGE_MODEL_IDS.has(normalizeMinimaxH3ModelSpelling(modelId));
}

/**
 * MiniMax H3 Prism: an optional reference-to-video model for mature themes
 * (Comfy worker id `minimax-h3-prism-int8_r2v`, tool selector
 * `minimax-h3-r2v-prism`). It runs Balanced R2V's graph with a fixed recipe in
 * the worker (8 Euler steps), takes Balanced R2V's optional two-stage sizes,
 * references and keyframes, and is served only with the Sensitive Content
 * Filter off. The host can choose it for eligible reference video when the
 * user delegates the model choice to that host.
 */
export const MINIMAX_H3_PRISM_MODEL_ID = "minimax-h3-prism-int8_r2v";
export const MINIMAX_H3_PRISM_SELECTOR = "minimax-h3-r2v-prism";
export const MINIMAX_H3_PRISM_TWO_STAGE_MODEL_ID = "minimax-h3-prism-int8_r2v_2stage";
export const MINIMAX_H3_PRISM_TWO_STAGE_SELECTOR = "minimax-h3-r2v-prism-2stage";

const NORMALIZED_MINIMAX_H3_PRISM_MODEL_IDS: ReadonlySet<string> = new Set(
  [MINIMAX_H3_PRISM_MODEL_ID, MINIMAX_H3_PRISM_SELECTOR, MINIMAX_H3_PRISM_TWO_STAGE_MODEL_ID, MINIMAX_H3_PRISM_TWO_STAGE_SELECTOR].map(normalizeMinimaxH3ModelSpelling),
);

/** True for the MiniMax H3 Prism selector or socket id (any `_`/`-` spelling). */
export function isMinimaxH3PrismModelId(modelId: string | null | undefined): boolean {
  return typeof modelId === "string"
    && NORMALIZED_MINIMAX_H3_PRISM_MODEL_IDS.has(normalizeMinimaxH3ModelSpelling(modelId));
}

/**
 * MiniMax H3 Singularity V3: an optional reference-to-video model for mature
 * themes (Comfy worker id `minimax-h3-singularity-v3-int8_r2v`, tool selector
 * `minimax-h3-r2v-singularity-v3`). Like Prism (V2), it runs Balanced R2V's
 * graph with a fixed recipe in the worker (8 Euler steps), takes Balanced
 * R2V's optional two-stage sizes, references and keyframes, and is served only
 * with the Sensitive Content Filter off.
 */
export const MINIMAX_H3_SINGULARITY_V3_MODEL_ID = "minimax-h3-singularity-v3-int8_r2v";
export const MINIMAX_H3_SINGULARITY_V3_SELECTOR = "minimax-h3-r2v-singularity-v3";
export const MINIMAX_H3_SINGULARITY_V3_TWO_STAGE_MODEL_ID = "minimax-h3-singularity-v3-int8_r2v_2stage";
export const MINIMAX_H3_SINGULARITY_V3_TWO_STAGE_SELECTOR = "minimax-h3-r2v-singularity-v3-2stage";

const NORMALIZED_MINIMAX_H3_SINGULARITY_V3_MODEL_IDS: ReadonlySet<string> = new Set(
  [
    MINIMAX_H3_SINGULARITY_V3_MODEL_ID,
    MINIMAX_H3_SINGULARITY_V3_SELECTOR,
    MINIMAX_H3_SINGULARITY_V3_TWO_STAGE_MODEL_ID,
    MINIMAX_H3_SINGULARITY_V3_TWO_STAGE_SELECTOR,
  ].map(normalizeMinimaxH3ModelSpelling),
);

/** True for the MiniMax H3 Singularity V3 selector or socket id (any `_`/`-` spelling). */
export function isMinimaxH3SingularityV3ModelId(modelId: string | null | undefined): boolean {
  return typeof modelId === "string"
    && NORMALIZED_MINIMAX_H3_SINGULARITY_V3_MODEL_IDS.has(normalizeMinimaxH3ModelSpelling(modelId));
}

/** True for any filter-off-only MiniMax H3 reference-to-video model (Prism V2 or Singularity V3). */
export function isMinimaxH3FilterOffModelId(modelId: string | null | undefined): boolean {
  return isMinimaxH3PrismModelId(modelId) || isMinimaxH3SingularityV3ModelId(modelId);
}

/** MiniMax H3 Control: guided video-to-video restyle & masked inpaint (canny, depth, pose, hed, mlsd, inpaint). */
export const MINIMAX_H3_CONTROL_MODEL_ID = "minimax-h3-ref2va-fp8_v2v_controlnet" as const;
export const MINIMAX_H3_CONTROL_SELECTOR = "minimax-h3-control" as const;
export const MINIMAX_H3_CONTROL_MODES = ["canny", "depth", "pose", "hed", "mlsd", "inpaint"] as const;
export const MINIMAX_H3_CONTROL_STEPS = 40;
export const MINIMAX_H3_CONTROL_GUIDANCE = 1;
export const MINIMAX_H3_CONTROL_FPS = 24;

export function isMinimaxH3ControlModelId(modelId: string | null | undefined): boolean {
  if (typeof modelId !== "string") return false;
  const n = normalizeMinimaxH3ModelSpelling(modelId);
  return n === normalizeMinimaxH3ModelSpelling(MINIMAX_H3_CONTROL_MODEL_ID)
    || n === normalizeMinimaxH3ModelSpelling(MINIMAX_H3_CONTROL_SELECTOR);
}

/** SAM 3.1 Video: lossless frame-aligned binary mask tracking across a source video. */
export const SAM3_VIDEO_SEGMENT_MODEL_ID = "sam3_video_segment_fp16" as const;
export const SAM3_VIDEO_SEGMENT_SELECTOR = "sam3-video-segment" as const;

export function isSam3VideoSegmentModelId(modelId: string | null | undefined): boolean {
  return modelId === SAM3_VIDEO_SEGMENT_MODEL_ID || modelId === SAM3_VIDEO_SEGMENT_SELECTOR;
}

/**
 * The size a two-stage clip is delivered at for a given canvas: exactly twice
 * the width and height (1344x768 -> 2688x1536, 960x544 -> 1920x1088,
 * 672x384 -> 1344x768).
 */
export function minimaxH3TwoStageDeliveredSize(
  width: number,
  height: number,
): { width: number; height: number } {
  if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
    throw new Error(`MiniMax H3 two-stage canvas must be positive integer pixels; received ${width}x${height}`);
  }
  return {
    width: width * MINIMAX_H3_TWO_STAGE_DELIVERED_SCALE,
    height: height * MINIMAX_H3_TWO_STAGE_DELIVERED_SCALE,
  };
}

// Wan 3 unified multimodal capability contract (provider APIs, 2026-08).
export const WAN3_VIDEO_MODEL_ID = "wan3.0-video" as const;
export const WAN3_ENHANCED_VIDEO_MODEL_ID = "wan3.0-spicy-video" as const;
export type Wan3Resolution = "480P" | "720P" | "1080P";
export const WAN3_SUPPORTED_RATIOS: readonly string[] = Object.freeze([
  "adaptive", "16:9", "4:3", "1:1", "3:4", "9:16",
]);
export const WAN3_RESOLUTIONS: readonly Wan3Resolution[] = Object.freeze([
  "480P", "720P", "1080P",
]);
export const WAN3_REFERENCE_LIMITS = Object.freeze({
  firstFrames: 1,
  lastFrames: 1,
  images: 10,
  videos: 5,
  audios: 5,
  files: 1,
  links: 1,
});

export const PIXVERSE_VIDEO_MODEL_ID = 'pixverse-v7';
export const PIXVERSE_MODEL_IDS: readonly string[] = Object.freeze([
  PIXVERSE_VIDEO_MODEL_ID, 'pixverse', 'pixverse-7', 'pixverse7', 'pixversev7', 'pixverse-video',
]);

export function resolvePixverseVideoModelId(value: string | null | undefined): typeof PIXVERSE_VIDEO_MODEL_ID | null {
  return value && PIXVERSE_MODEL_IDS.includes(value.trim().toLowerCase().replace(/[\s_.]+/g, "-"))
    ? PIXVERSE_VIDEO_MODEL_ID : null;
}

// ============================================================================
// HappyWan & HappyWan Prime capability contract (canonical source of truth)
// ============================================================================
export const HAPPYWAN_VIDEO_MODEL_ID = "happywan" as const;
export const HAPPYWAN_PRIME_VIDEO_MODEL_ID = "happywan-prime" as const;
export const HAPPYWAN_UNCENSORED_VIDEO_MODEL_ID = "happywan-uncensored" as const;
export const HAPPYWAN_PRIME_UNCENSORED_VIDEO_MODEL_ID = "happywan-prime-uncensored" as const;
export type HappywanModelId =
  | typeof HAPPYWAN_VIDEO_MODEL_ID
  | typeof HAPPYWAN_PRIME_VIDEO_MODEL_ID
  | typeof HAPPYWAN_UNCENSORED_VIDEO_MODEL_ID
  | typeof HAPPYWAN_PRIME_UNCENSORED_VIDEO_MODEL_ID;
export type HappywanResolution = "480p" | "720p" | "1080p";
export type HappywanAspectRatio = "adaptive" | "21:9" | "16:9" | "4:3" | "1:1" | "3:4" | "9:16";
export type HappywanFixedAspectRatio = Exclude<HappywanAspectRatio, "adaptive">;
export type HappywanOutputFormat = "mp4" | "mov";
export type HappywanReferenceTaskType = "reference" | "edit" | "extend";

export const HAPPYWAN_MODEL_IDS: readonly HappywanModelId[] = Object.freeze([
  HAPPYWAN_VIDEO_MODEL_ID,
  HAPPYWAN_PRIME_VIDEO_MODEL_ID,
  HAPPYWAN_UNCENSORED_VIDEO_MODEL_ID,
  HAPPYWAN_PRIME_UNCENSORED_VIDEO_MODEL_ID,
]);

export const HAPPYWAN_RESOLUTIONS: readonly HappywanResolution[] = Object.freeze([
  "480p",
  "720p",
  "1080p",
]);

export const HAPPYWAN_SUPPORTED_RATIOS: readonly HappywanAspectRatio[] = Object.freeze([
  "adaptive",
  "21:9",
  "16:9",
  "4:3",
  "1:1",
  "3:4",
  "9:16",
]);

export const HAPPYWAN_OUTPUT_FORMATS: readonly HappywanOutputFormat[] = Object.freeze([
  "mp4",
  "mov",
]);

export const HAPPYWAN_REFERENCE_TASK_TYPES: readonly HappywanReferenceTaskType[] = Object.freeze([
  "reference",
  "edit",
  "extend",
]);

export const HAPPYWAN_REFERENCE_LIMITS = Object.freeze({
  firstFrames: 1,
  lastFrames: 1,
  images: 50,
  videos: 10,
  audios: 10,
  files: 0,
  links: 0,
  totalAssets: 70,
});

export interface HappywanDimensions {
  readonly width: number;
  readonly height: number;
}

/** Exact Alibaba constant-area pixel dimensions for HappyWan / HappyWan Prime. */
export const HAPPYWAN_DIMENSIONS: Readonly<
  Record<HappywanResolution, Readonly<Record<HappywanFixedAspectRatio, HappywanDimensions>>>
> = Object.freeze({
  "480p": Object.freeze({
    "16:9": Object.freeze({ width: 854, height: 480 }),
    "4:3": Object.freeze({ width: 752, height: 560 }),
    "1:1": Object.freeze({ width: 640, height: 640 }),
    "3:4": Object.freeze({ width: 560, height: 752 }),
    "9:16": Object.freeze({ width: 480, height: 854 }),
    "21:9": Object.freeze({ width: 992, height: 432 }),
  }),
  "720p": Object.freeze({
    "16:9": Object.freeze({ width: 1280, height: 720 }),
    "4:3": Object.freeze({ width: 1112, height: 834 }),
    "1:1": Object.freeze({ width: 960, height: 960 }),
    "3:4": Object.freeze({ width: 834, height: 1112 }),
    "9:16": Object.freeze({ width: 720, height: 1280 }),
    "21:9": Object.freeze({ width: 1470, height: 630 }),
  }),
  "1080p": Object.freeze({
    "16:9": Object.freeze({ width: 1920, height: 1080 }),
    "4:3": Object.freeze({ width: 1664, height: 1248 }),
    "1:1": Object.freeze({ width: 1440, height: 1440 }),
    "3:4": Object.freeze({ width: 1248, height: 1664 }),
    "9:16": Object.freeze({ width: 1080, height: 1920 }),
    "21:9": Object.freeze({ width: 2206, height: 946 }),
  }),
});

/** Area midpoint thresholds matching Alibaba constant-area resolution tiers. */
export const HAPPYWAN_RESOLUTION_AREA_THRESHOLDS = Object.freeze({
  max480pPixels: 675_072,
  max720pPixels: 1_500_504,
});

/** Derive the HappyWan resolution tier from requested pixel dimensions. */
export function resolveHappywanResolution(
  width?: number | null,
  height?: number | null,
): HappywanResolution {
  if (
    typeof width !== "number" ||
    typeof height !== "number" ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return "1080p";
  }
  const pixels = width * height;
  if (pixels < HAPPYWAN_RESOLUTION_AREA_THRESHOLDS.max480pPixels) return "480p";
  if (pixels < HAPPYWAN_RESOLUTION_AREA_THRESHOLDS.max720pPixels) return "720p";
  return "1080p";
}

export interface HappywanModelSettings {
  readonly model: HappywanModelId;
  readonly displayName:
    | "HappyWan"
    | "HappyWan Prime"
    | "HappyWan Uncensored"
    | "HappyWan Prime Uncensored";
  readonly tier: "standard" | "prime";
  readonly uncensored?: boolean;
  readonly fps: 24;
  readonly minDuration: 2;
  readonly maxDuration: 45;
  readonly defaultDuration: 5;
  readonly maxPromptCharacters: 25_000;
  readonly resolutions: readonly HappywanResolution[];
  readonly supportedRatios: readonly HappywanAspectRatio[];
  readonly outputFormats: readonly HappywanOutputFormat[];
  readonly referenceTaskTypes: readonly HappywanReferenceTaskType[];
  readonly nativeAudio: true;
  readonly supportsAudioToggle: true;
  readonly supportsReturnLastFrame: true;
  readonly maxReferenceImages: 50;
  readonly maxReferenceVideos: 10;
  readonly maxReferenceAudios: 10;
  readonly maxReferenceFiles: 0;
  readonly maxReferenceLinks: 0;
  readonly maxTotalReferences: 70;
  readonly premium: true;
}

export const HAPPYWAN_VIDEO_MODELS: Readonly<Record<HappywanModelId, HappywanModelSettings>> =
  Object.freeze({
    happywan: Object.freeze({
      model: HAPPYWAN_VIDEO_MODEL_ID,
      displayName: "HappyWan",
      tier: "standard",
      fps: 24,
      minDuration: 2,
      maxDuration: 45,
      defaultDuration: 5,
      maxPromptCharacters: 25_000,
      resolutions: HAPPYWAN_RESOLUTIONS,
      supportedRatios: HAPPYWAN_SUPPORTED_RATIOS,
      outputFormats: HAPPYWAN_OUTPUT_FORMATS,
      referenceTaskTypes: HAPPYWAN_REFERENCE_TASK_TYPES,
      nativeAudio: true,
      supportsAudioToggle: true,
      supportsReturnLastFrame: true,
      maxReferenceImages: 50,
      maxReferenceVideos: 10,
      maxReferenceAudios: 10,
      maxReferenceFiles: 0,
      maxReferenceLinks: 0,
      maxTotalReferences: 70,
      premium: true,
    }),
    "happywan-prime": Object.freeze({
      model: HAPPYWAN_PRIME_VIDEO_MODEL_ID,
      displayName: "HappyWan Prime",
      tier: "prime",
      fps: 24,
      minDuration: 2,
      maxDuration: 45,
      defaultDuration: 5,
      maxPromptCharacters: 25_000,
      resolutions: HAPPYWAN_RESOLUTIONS,
      supportedRatios: HAPPYWAN_SUPPORTED_RATIOS,
      outputFormats: HAPPYWAN_OUTPUT_FORMATS,
      referenceTaskTypes: HAPPYWAN_REFERENCE_TASK_TYPES,
      nativeAudio: true,
      supportsAudioToggle: true,
      supportsReturnLastFrame: true,
      maxReferenceImages: 50,
      maxReferenceVideos: 10,
      maxReferenceAudios: 10,
      maxReferenceFiles: 0,
      maxReferenceLinks: 0,
      maxTotalReferences: 70,
      premium: true,
    }),
    "happywan-uncensored": Object.freeze({
      model: HAPPYWAN_UNCENSORED_VIDEO_MODEL_ID,
      displayName: "HappyWan Uncensored",
      tier: "standard",
      uncensored: true,
      fps: 24,
      minDuration: 2,
      maxDuration: 45,
      defaultDuration: 5,
      maxPromptCharacters: 25_000,
      resolutions: HAPPYWAN_RESOLUTIONS,
      supportedRatios: HAPPYWAN_SUPPORTED_RATIOS,
      outputFormats: HAPPYWAN_OUTPUT_FORMATS,
      referenceTaskTypes: HAPPYWAN_REFERENCE_TASK_TYPES,
      nativeAudio: true,
      supportsAudioToggle: true,
      supportsReturnLastFrame: true,
      maxReferenceImages: 50,
      maxReferenceVideos: 10,
      maxReferenceAudios: 10,
      maxReferenceFiles: 0,
      maxReferenceLinks: 0,
      maxTotalReferences: 70,
      premium: true,
    }),
    "happywan-prime-uncensored": Object.freeze({
      model: HAPPYWAN_PRIME_UNCENSORED_VIDEO_MODEL_ID,
      displayName: "HappyWan Prime Uncensored",
      tier: "prime",
      uncensored: true,
      fps: 24,
      minDuration: 2,
      maxDuration: 45,
      defaultDuration: 5,
      maxPromptCharacters: 25_000,
      resolutions: HAPPYWAN_RESOLUTIONS,
      supportedRatios: HAPPYWAN_SUPPORTED_RATIOS,
      outputFormats: HAPPYWAN_OUTPUT_FORMATS,
      referenceTaskTypes: HAPPYWAN_REFERENCE_TASK_TYPES,
      nativeAudio: true,
      supportsAudioToggle: true,
      supportsReturnLastFrame: true,
      maxReferenceImages: 50,
      maxReferenceVideos: 10,
      maxReferenceAudios: 10,
      maxReferenceFiles: 0,
      maxReferenceLinks: 0,
      maxTotalReferences: 70,
      premium: true,
    }),
  });

const HAPPYWAN_MODEL_ALIASES: Readonly<Record<string, HappywanModelId>> = Object.freeze({
  happywan: HAPPYWAN_VIDEO_MODEL_ID,
  "happy-wan": HAPPYWAN_VIDEO_MODEL_ID,
  "happywan-1-0": HAPPYWAN_VIDEO_MODEL_ID,
  "happywan-video": HAPPYWAN_VIDEO_MODEL_ID,
  "happywan-standard": HAPPYWAN_VIDEO_MODEL_ID,
  "happywan-prime": HAPPYWAN_PRIME_VIDEO_MODEL_ID,
  "happy-wan-prime": HAPPYWAN_PRIME_VIDEO_MODEL_ID,
  "happywan-fast": HAPPYWAN_PRIME_VIDEO_MODEL_ID,
  "happywan-1-0-prime": HAPPYWAN_PRIME_VIDEO_MODEL_ID,
  "happywan-uncensored": HAPPYWAN_UNCENSORED_VIDEO_MODEL_ID,
  "happy-wan-uncensored": HAPPYWAN_UNCENSORED_VIDEO_MODEL_ID,
  "happywan-1-0-uncensored": HAPPYWAN_UNCENSORED_VIDEO_MODEL_ID,
  "happywan-spicy": HAPPYWAN_UNCENSORED_VIDEO_MODEL_ID,
  "happywan-video-uncensored": HAPPYWAN_UNCENSORED_VIDEO_MODEL_ID,
  "happywan-standard-uncensored": HAPPYWAN_UNCENSORED_VIDEO_MODEL_ID,
  "happywan-prime-uncensored": HAPPYWAN_PRIME_UNCENSORED_VIDEO_MODEL_ID,
  "happy-wan-prime-uncensored": HAPPYWAN_PRIME_UNCENSORED_VIDEO_MODEL_ID,
  "happywan-fast-uncensored": HAPPYWAN_PRIME_UNCENSORED_VIDEO_MODEL_ID,
  "happywan-turbo-uncensored": HAPPYWAN_PRIME_UNCENSORED_VIDEO_MODEL_ID,
  "happywan-1-0-prime-uncensored": HAPPYWAN_PRIME_UNCENSORED_VIDEO_MODEL_ID,
  "happywan-prime-spicy": HAPPYWAN_PRIME_UNCENSORED_VIDEO_MODEL_ID,
});

export function resolveHappywanVideoModelId(
  modelId: string | null | undefined,
): HappywanModelId | null {
  if (typeof modelId !== "string" || !modelId.trim()) return null;
  const normalized = modelId.trim().toLowerCase().replace(/[\s_.]+/g, "-").replace(/-+/g, "-");
  return HAPPYWAN_MODEL_ALIASES[normalized] ?? null;
}

export function isHappywanVideoModelId(modelId: string | null | undefined): boolean {
  return resolveHappywanVideoModelId(modelId) !== null;
}

export function isHappywanUncensoredVideoModelId(modelId: string | null | undefined): boolean {
  const resolved = resolveHappywanVideoModelId(modelId);
  return (
    resolved === HAPPYWAN_UNCENSORED_VIDEO_MODEL_ID ||
    resolved === HAPPYWAN_PRIME_UNCENSORED_VIDEO_MODEL_ID
  );
}

export function getHappywanModelSettings(
  modelId: string | null | undefined,
): HappywanModelSettings | null {
  const resolved = resolveHappywanVideoModelId(modelId);
  return resolved ? HAPPYWAN_VIDEO_MODELS[resolved] : null;
}

// ============================================================================
// HappyHorse 1.1 capability contract (canonical source of truth)
// ============================================================================
//
// Downstream consumers (creative-agent, sogni-chat, the CLI skill) read this to
// gate duration/resolution/ratio/reference inputs before dispatch. It captures
// the per-mode capabilities that VideoModelConfig (a worker-dimension shape)
// cannot express. Mirrors the role of the Seedance reference-limit catalog.

export type HappyHorseMode = "t2v" | "i2v" | "r2v";
export type HappyHorseResolution = "720P" | "1080P";

export interface HappyHorseModelSettings {
  /** Canonical vendor model id (matches the socket tier and Alibaba `model`). */
  readonly model: string;
  readonly mode: HappyHorseMode;
  /** HappyHorse always renders at 24 fps. */
  readonly fps: 24;
  /** Inclusive duration bounds in whole seconds. */
  readonly minDuration: 3;
  readonly maxDuration: 15;
  /** Resolutions sent in the request as the strings "720P"/"1080P". */
  readonly resolutions: readonly HappyHorseResolution[];
  /**
   * HappyHorse renders a native synchronized audio track; it is always on and
   * is NOT user-toggleable (no `generateAudio`/`audio` parameter is sent).
   */
  readonly nativeAudio: true;
  readonly supportedRatios: readonly string[];
  /** Max image references for this mode (i2v: first_frame, r2v: reference_image). */
  readonly maxReferenceImages: number;
  /** HappyHorse does not accept reference videos. */
  readonly maxReferenceVideos: 0;
  /** HappyHorse does not accept reference audios (audio is native). */
  readonly maxReferenceAudios: 0;
  /** Third-party vendor model — requires Premium Spark. */
  readonly premium: true;
}

/** Aspect ratios accepted by HappyHorse 1.1 (verified against the live API). */
export const HAPPYHORSE_SUPPORTED_RATIOS: readonly string[] = Object.freeze([
  "16:9",
  "9:16",
  "1:1",
  "4:3",
  "3:4",
  "4:5",
  "5:4",
  "9:21",
  "21:9",
]);

export const HAPPYHORSE_RESOLUTIONS: readonly HappyHorseResolution[] = Object.freeze([
  "720P",
  "1080P",
]);

export const HAPPYHORSE_VIDEO_MODELS: Readonly<Record<string, HappyHorseModelSettings>> =
  Object.freeze({
    "happyhorse-1.1-t2v": Object.freeze({
      model: "happyhorse-1.1-t2v",
      mode: "t2v",
      fps: 24,
      minDuration: 3,
      maxDuration: 15,
      resolutions: HAPPYHORSE_RESOLUTIONS,
      nativeAudio: true,
      supportedRatios: HAPPYHORSE_SUPPORTED_RATIOS,
      maxReferenceImages: 0,
      maxReferenceVideos: 0,
      maxReferenceAudios: 0,
      premium: true,
    }),
    "happyhorse-1.1-i2v": Object.freeze({
      model: "happyhorse-1.1-i2v",
      mode: "i2v",
      fps: 24,
      minDuration: 3,
      maxDuration: 15,
      resolutions: HAPPYHORSE_RESOLUTIONS,
      nativeAudio: true,
      supportedRatios: HAPPYHORSE_SUPPORTED_RATIOS,
      maxReferenceImages: 1,
      maxReferenceVideos: 0,
      maxReferenceAudios: 0,
      premium: true,
    }),
    "happyhorse-1.1-r2v": Object.freeze({
      model: "happyhorse-1.1-r2v",
      mode: "r2v",
      fps: 24,
      minDuration: 3,
      maxDuration: 15,
      resolutions: HAPPYHORSE_RESOLUTIONS,
      nativeAudio: true,
      supportedRatios: HAPPYHORSE_SUPPORTED_RATIOS,
      maxReferenceImages: 9,
      maxReferenceVideos: 0,
      maxReferenceAudios: 0,
      premium: true,
    }),
  });

/** All three HappyHorse 1.1 model ids, in t2v/i2v/r2v order. */
export const HAPPYHORSE_MODEL_IDS: readonly string[] = Object.freeze([
  "happyhorse-1.1-t2v",
  "happyhorse-1.1-i2v",
  "happyhorse-1.1-r2v",
]);

export function getHappyHorseModelSettings(
  modelId: string | null | undefined,
): HappyHorseModelSettings | null {
  if (!modelId) return null;
  return HAPPYHORSE_VIDEO_MODELS[modelId] ?? null;
}

/** Switch this to change the default video model everywhere */
export const DEFAULT_VIDEO_MODEL: VideoModelId = "ltx25";

// legacy alias: Seedance 2.0 Fast was retired 2026-08; Mini replaced it
function resolveLegacyVideoModelId(modelId: string): VideoModelId {
  const pixverse = resolvePixverseVideoModelId(modelId);
  if (pixverse) return pixverse;
  return modelId === "seedance2-fast" ? "seedance2-mini" : (modelId as VideoModelId);
}

// ============================================================================
// Derived Convenience Exports (use default model)
// ============================================================================

export function getVideoModelConfig(
  modelId: VideoModelId = DEFAULT_VIDEO_MODEL,
  qualityTier: VideoQualityTier | undefined = "fast",
): VideoModelConfig {
  const config = VIDEO_MODEL_CONFIGS[resolveLegacyVideoModelId(modelId)];
  if (modelId === "ltx25") {
    return {
      ...config,
      model: getLtx25WorkflowModelIdForQuality("i2v", qualityTier),
      steps: getLtx25StepsForQuality(qualityTier),
      guidance: 1.0,
    };
  }
  if (modelId !== "ltx23") return config;
  return {
    ...config,
    model: getLtx23WorkflowModelIdForQuality("i2v", qualityTier),
    steps: getLtx23StepsForQuality(qualityTier),
  };
}

/** Backward-compatible VIDEO_CONFIG using the default model */
export const VIDEO_CONFIG = {
  get defaultFps() {
    return getVideoModelConfig().fps;
  },
  get defaultDuration() {
    return 5;
  },
  get dimensionDivisor() {
    return getVideoModelConfig().dimensionDivisor;
  },
  get minDimension() {
    return getVideoModelConfig().minDimension;
  },
  get maxDimension() {
    return getVideoModelConfig().maxDimension;
  },
  get defaultFrames() {
    return calculateVideoFrames(5);
  },
};

export const VIDEO_QUALITY_PRESETS = {
  fast: {
    get model() {
      return getVideoModelConfig().model;
    },
    get steps() {
      return getVideoModelConfig().steps;
    },
    label: "Fast",
    description: "Quick generation (~15-30s)",
  },
} as const;

export type VideoQualityPreset = keyof typeof VIDEO_QUALITY_PRESETS;

// ============================================================================
// Dimension & Frame Calculations
// ============================================================================

// Exact PixVerse canvases. The short edge alone does not identify a tier.
export const PIXVERSE_DIMENSIONS = {
  480: { "21:9": [992, 432], "16:9": [854, 480], "3:2": [768, 512], "4:3": [752, 560], "1:1": [640, 640], "3:4": [560, 752], "2:3": [512, 768], "9:16": [480, 854] },
  720: { "21:9": [1470, 630], "16:9": [1280, 720], "3:2": [1200, 800], "4:3": [1112, 834], "1:1": [960, 960], "3:4": [834, 1112], "2:3": [800, 1200], "9:16": [720, 1280] },
  1080: { "21:9": [2240, 960], "16:9": [1920, 1080], "3:2": [1800, 1200], "4:3": [1664, 1248], "1:1": [1440, 1440], "3:4": [1248, 1664], "2:3": [1200, 1800], "9:16": [1080, 1920] },
  1440: { "21:9": [2940, 1260], "16:9": [2560, 1440], "3:2": [2400, 1600], "4:3": [2240, 1680], "1:1": [1920, 1920], "3:4": [1680, 2240], "2:3": [1600, 2400], "9:16": [1440, 2560] },
} as const;

export function pixverseCanvas(width: number, height: number, resolution?: number, ratio?: string) {
  const tiers = resolution === undefined ? Object.values(PIXVERSE_DIMENSIONS)
    : [PIXVERSE_DIMENSIONS[resolution as keyof typeof PIXVERSE_DIMENSIONS]];
  for (const tier of tiers) {
    if (!tier) throw new Error("PixVerse V7 resolution must be 480, 720, 1080 or 1440 (2K).");
    for (const [key, [w, h]] of Object.entries(tier)) {
      if ((!ratio || ratio === key) && width === w && height === h) return { width, height, ratio: key };
    }
  }
  throw new Error("PixVerse V7 requires an exact supported width, height, ratio and resolution combination.");
}

/**
 * The canvas to send for a video request. `targetResolution` is the short-side
 * target, except on the MiniMax H3 two-stage selectors, where it names the
 * delivered class and becomes the canvas through
 * `minimaxH3TwoStageCanvasShortEdge` (an unsupported class throws).
 */
export function calculateVideoDimensions(
  imageWidth: number,
  imageHeight: number,
  targetResolution?: number,
  modelId: VideoModelId = DEFAULT_VIDEO_MODEL,
  aspectRatio?: string,
): { width: number; height: number } {
  if (isMinimaxH3TwoStageModelId(modelId)) {
    targetResolution = minimaxH3TwoStageCanvasShortEdge(targetResolution);
  }
  const config = VIDEO_MODEL_CONFIGS[resolveLegacyVideoModelId(modelId)];
  const divisor = config.dimensionDivisor;
  const minDim = config.minDimension;
  const maxDim = config.maxDimension;

  // Aspect ratio override -- compute effective source dimensions from the target ratio
  const parsed = parseAspectRatio(aspectRatio);
  let effectiveW = imageWidth;
  let effectiveH = imageHeight;

  if (parsed?.type === "exact") {
    effectiveW = parsed.width;
    effectiveH = parsed.height;
  } else if (parsed?.type === "ratio") {
    // Preserve approximate pixel area while adopting the new ratio
    const srcArea = imageWidth * imageHeight;
    const ratio = parsed.ratioW / parsed.ratioH;
    effectiveW = Math.sqrt(srcArea * ratio);
    effectiveH = srcArea / effectiveW;
  }

  if (resolvePixverseVideoModelId(modelId)) {
    if (parsed?.type === "exact") {
      pixverseCanvas(effectiveW, effectiveH, targetResolution);
      return { width: effectiveW, height: effectiveH };
    }
    const tier = PIXVERSE_DIMENSIONS[(targetResolution ?? 720) as keyof typeof PIXVERSE_DIMENSIONS];
    if (!tier) throw new Error("PixVerse V7 resolution must be 480, 720, 1080 or 1440 (2K).");
    if (aspectRatio && !Object.prototype.hasOwnProperty.call(tier, aspectRatio)) throw new Error("Unsupported PixVerse V7 ratio.");
    const distance = (ratio: string) => {
      const [w, h] = ratio.split(":").map(Number);
      return Math.abs(Math.log((effectiveW / effectiveH) / (w / h)));
    };
    const key = aspectRatio ?? Object.keys(tier).reduce((a, b) => distance(a) < distance(b) ? a : b);
    const [width, height] = tier[key as keyof typeof tier];
    return { width, height };
  }

  // HappyWan / HappyWan Prime use Alibaba's constant-area pixel buckets per
  // resolution tier (480p/720p/1080p) and fixed ratio so square/4:3/21:9
  // requests do not downgrade across area thresholds (e.g. 1:1 1080p -> 1440x1440).
  if (parsed?.type !== "exact" && isHappywanVideoModelId(modelId)) {
    const tier: HappywanResolution = targetResolution !== undefined
      ? (targetResolution >= 1080 ? "1080p" : targetResolution >= 720 ? "720p" : "480p")
      : resolveHappywanResolution(effectiveW, effectiveH);
    const fixedRatios: readonly HappywanFixedAspectRatio[] = [
      "21:9", "16:9", "4:3", "1:1", "3:4", "9:16",
    ];
    const requestedAspect = effectiveW > 0 && effectiveH > 0 ? effectiveW / effectiveH : 16 / 9;
    let nearestRatio: HappywanFixedAspectRatio = "16:9";
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const candidate of fixedRatios) {
      const [rw, rh] = candidate.split(":").map(Number);
      const distance = Math.abs(Math.log(requestedAspect / (rw / rh)));
      if (distance < bestDistance) {
        bestDistance = distance;
        nearestRatio = candidate;
      }
    }
    const bucket = HAPPYWAN_DIMENSIONS[tier][nearestRatio];
    return { width: bucket.width, height: bucket.height };
  }

  // Resolution tier logic: snap shorter side to a fixed tier (e.g. LTX 2.3:
  // 1088/768, MiniMax H3: 768, H3 two-stage: 768/544/384). Explicit supported tiers use this same
  // path so their canonical landscape/portrait dimensions remain exact.
  const roundedTarget = targetResolution === undefined
    ? undefined
    : Math.round(targetResolution / divisor) * divisor;
  if (
    parsed?.type !== "exact" &&
    config.resolutionTiers &&
    config.resolutionTiers.length > 0 &&
    (roundedTarget === undefined || config.resolutionTiers.includes(roundedTarget))
  ) {
    const srcShorter = Math.min(effectiveW, effectiveH);
    const threshold =
      config.resolutionThreshold ??
      config.resolutionTiers[config.resolutionTiers.length - 1];
    // Pick tier: use highest tier unless source is below threshold
    const tier = roundedTarget ?? (
      srcShorter < threshold
        ? config.resolutionTiers[config.resolutionTiers.length - 1]
        : config.resolutionTiers[0]
    );

    let w: number, h: number;
    if (effectiveW <= effectiveH) {
      w = tier;
      h = Math.round((effectiveH * tier) / effectiveW / divisor) * divisor;
    } else {
      h = tier;
      w = Math.round((effectiveW * tier) / effectiveH / divisor) * divisor;
    }

    // Clamp longer side to maxDimension
    w = Math.min(maxDim, w);
    h = Math.min(maxDim, h);

    return constrainVideoDimensions(w, h, config);
  }

  // General logic for models without resolution tiers (WAN 2.2)
  let w = effectiveW;
  let h = effectiveH;

  // If a target resolution is specified, set the shorter side to it
  if (targetResolution !== undefined) {
    const roundedTarget = Math.round(targetResolution / divisor) * divisor;
    if (w <= h) {
      h = Math.round((h * roundedTarget) / w / divisor) * divisor;
      w = roundedTarget;
    } else {
      w = Math.round((w * roundedTarget) / h / divisor) * divisor;
      h = roundedTarget;
    }
  }

  // Scale down proportionally if the larger dimension exceeds max
  const larger = Math.max(w, h);
  if (larger > maxDim) {
    const scale = maxDim / larger;
    w *= scale;
    h *= scale;
  }

  // Scale up proportionally if the smaller dimension is below min
  const smaller = Math.min(w, h);
  if (smaller < minDim) {
    const scale = minDim / smaller;
    w *= scale;
    h *= scale;
  }

  // Round to nearest divisor
  w = Math.round(w / divisor) * divisor;
  h = Math.round(h / divisor) * divisor;

  // Final clamp
  w = Math.max(minDim, Math.min(maxDim, w));
  h = Math.max(minDim, Math.min(maxDim, h));

  return constrainVideoDimensions(w, h, config);
}

function constrainVideoDimensions(
  width: number,
  height: number,
  config: VideoModelConfig,
): { width: number; height: number } {
  const divisor = config.dimensionDivisor;
  const minDim = config.minDimension;
  const maxDim = config.maxDimension;
  let w = Math.max(minDim, Math.min(maxDim, Math.round(width / divisor) * divisor));
  let h = Math.max(minDim, Math.min(maxDim, Math.round(height / divisor) * divisor));

  if (config.maxPixels && w * h > config.maxPixels) {
    const scale = Math.sqrt(config.maxPixels / (w * h));
    w = Math.max(minDim, Math.floor((w * scale) / divisor) * divisor);
    h = Math.max(minDim, Math.floor((h * scale) / divisor) * divisor);

    // Floating-point rounding at the boundary can still leave a grid point one
    // step over budget. Reduce the axis that removes the most pixels first.
    while (w * h > config.maxPixels && (w > minDim || h > minDim)) {
      if ((h >= w && h > minDim) || w <= minDim) h -= divisor;
      else w -= divisor;
    }
  }

  return { width: w, height: h };
}

export function calculateVideoFrames(
  duration: number = 5,
  modelId: VideoModelId = DEFAULT_VIDEO_MODEL,
  qualityTier: VideoQualityTier | undefined = "fast",
): number {
  if (resolvePixverseVideoModelId(modelId) && (!Number.isInteger(duration) || duration < 3 || duration > 60)) {
    throw new Error("PixVerse V7 requires 3-60 whole seconds.");
  }
  const config = getVideoModelConfig(modelId, qualityTier);
  // Use the native generation fps for frame counts. For WAN, output `fps` is
  // the interpolated playback rate while `internalFps` (16) is what the model
  // actually generates — counting frames against the output fps would double
  // the request beyond the worker's frame budget.
  const generationFps = config.internalFps ?? config.fps;
  const frameBase = config.frameBase ?? 1;
  const frameStep = config.frameStep ?? 8;
  const rawFrames = generationFps * duration + (frameBase === 1 ? 1 : 0);
  const snapped = frameBase + Math.round((rawFrames - frameBase) / frameStep) * frameStep;
  const capped = Math.min(config.maxFrames ?? snapped, snapped);
  return Math.max(config.minFrames ?? capped, capped);
}
