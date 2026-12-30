/**
 * Central model registry — maps tool names to their available generation
 * models. Used by chat UI menus, hosted-chat alternative-model surfacing, and
 * skill clients that need to enumerate switchable models for retry.
 *
 * Pure data + lookup helpers. When a handler adds/removes models, update
 * this registry to keep all three consumers in sync.
 */

import {
  minimaxH3KeyframeWorkflow,
  type MinimaxH3KeyframeWorkflow,
} from '../../media/minimaxH3Keyframes.js';

export interface ModelOption {
  key: string;
  displayName: string;
}

/** Model options for single-image style, restoration, and refinement tools (Krea 2 General Edit V2 default). */
const IMAGE_TRANSFORM_EDIT_MODELS: ModelOption[] = [
  { key: 'krea-general-edit-v2', displayName: 'Krea 2 General Edit V2' },
  { key: 'krea-identity-edit-v2', displayName: 'Krea 2 Identity Edit V2' },
  { key: 'flux-3-klein', displayName: 'FLUX 3 Image Klein' },
  { key: 'dark-beast-krea2-general-edit-v2', displayName: 'Dark Beast Krea 2 General Edit V2' },
  { key: 'dark-beast-krea2-identity-edit-v2', displayName: 'Dark Beast Krea 2 Identity Edit V2' },
  { key: 'krea-identity-edit', displayName: 'Krea 2 Identity Edit LoRA v1.2' },
  { key: 'dark-beast-krea2-identity-edit', displayName: 'Dark Beast Krea 2 Identity Edit' },
  { key: 'qwen-lightning', displayName: 'Qwen Image Edit 2511 Lightning' },
  { key: 'qwen', displayName: 'Qwen Image Edit 2511' },
];

/** Model options for camera-angle re-photography (change_angle): FLUX 3 Image Klein default. */
const CHANGE_ANGLE_MODELS: ModelOption[] = [
  { key: 'flux-3-klein', displayName: 'FLUX 3 Image Klein' },
  { key: 'krea-identity-edit-v2', displayName: 'Krea 2 Identity Edit V2' },
  { key: 'krea-general-edit-v2', displayName: 'Krea 2 General Edit V2' },
  { key: 'qwen-lightning', displayName: 'Qwen Image Edit 2511 Lightning' },
  { key: 'qwen', displayName: 'Qwen Image Edit 2511' },
];

/** Exact active selectors that may be named on generate_image calls. */
export const GENERATE_IMAGE_MODELS = [
  { key: 'gpt-image-2', displayName: 'GPT Image 2' },
  { key: 'gpt-image-2.5-sunburst', displayName: 'GPT Image 2.5 Sunburst' },
  { key: 'gpt-image-2.5-flare', displayName: 'GPT Image 2.5 Flare' },
  { key: 'gpt-image-2.6-sunburst', displayName: 'GPT Image 2.6 Sunburst' },
  { key: 'gpt-image-2.6-flare', displayName: 'GPT Image 2.6 Flare' },
  { key: 'seedream-5-0-pro-uncensored', displayName: 'Seedream 5.0 Pro Uncensored' },
  { key: 'seedream-5-5-uncensored', displayName: 'Seedream 5.5 Uncensored' },
  { key: 'seedream-5-5', displayName: 'Seedream 5.5 Standard' },
  { key: 'seedream-5-0-pro', displayName: 'Seedream 5.0 Pro' },
  { key: 'z-turbo', displayName: 'Z-Image Turbo' },
  { key: 'z-image', displayName: 'Z-Image' },
  { key: 'krea-2-turbo', displayName: 'Krea 2 Turbo' },
  { key: 'moss-image', displayName: 'MOSS-Image SFT' },
  { key: 'moss-image-8step', displayName: 'MOSS-Image 8-Step' },
  { key: 'flux-3-klein', displayName: 'FLUX 3 Image Klein' },
  { key: 'dark-beast-krea2', displayName: 'Dark Beast Krea 2' },
  { key: 'dark-beast-z-turbo', displayName: 'Dark Beast Z-Image Turbo' },
  { key: 'chroma-v46-flash', displayName: 'Chroma v.46 Flash' },
  { key: 'chroma1-hd', displayName: 'Chroma 1 HD' },
  { key: 'chroma-detail', displayName: 'Chroma Detail' },
  { key: 'flux-schnell', displayName: 'FLUX.1 Schnell' },
  { key: 'pony-v7', displayName: 'CyberRealistic Pony v7' },
  { key: 'qwen-2512', displayName: 'Qwen Image 2512' },
  { key: 'qwen-2512-lightning', displayName: 'Qwen Image 2512 Lightning' },
  { key: 'albedo-xl', displayName: 'AlbedoBase XL v3.1-Large' },
  { key: 'animagine-xl', displayName: 'Animagine XL 4.0' },
  { key: 'one-obsession-v22', displayName: 'One Obsession v2.2' },
  { key: 'anima-pencil-xl', displayName: 'Anima Pencil XL v5' },
  { key: 'art-universe-xl', displayName: 'Art Universe XL v6' },
  { key: 'hyphoria-real', displayName: 'Hyphoria Real [Illu] v0.5' },
  { key: 'analog-madness-xl', displayName: 'Analog Madness SDXL v2' },
  { key: 'cyberrealistic-xl', displayName: 'CyberRealistic XL v6' },
  { key: 'real-dream-xl', displayName: 'Real Dream XL-Pony-11' },
  { key: 'faetastic-xl', displayName: 'FaeTastic Details XL v24' },
  { key: 'zavychroma-xl', displayName: 'ZavyChromaXL v8' },
  { key: 'pony-faetality', displayName: 'Pony FaeTality v1.1' },
  { key: 'dreamshaper-xl', displayName: 'DreamShaper XL' },
  { key: 'ming-image-design', displayName: 'Ming Image 0.2 Design' },
  { key: 'moss-steppe-2x', displayName: 'MOSS-Image SFT with Steppe 2x' },
] as const satisfies readonly ModelOption[];

/**
 * Map of tool names to their available generation models. Tools not listed
 * here (or with only 1 model) won't show "Switch Model" in the menu.
 */
export const MODELS_BY_TOOL: Record<string, ModelOption[]> = {
  generate_image: [...GENERATE_IMAGE_MODELS],
  edit_image: [
    { key: 'gpt-image-2', displayName: 'GPT Image 2' },
    { key: 'gpt-image-2.5-sunburst', displayName: 'GPT Image 2.5 Sunburst' },
    { key: 'gpt-image-2.5-flare', displayName: 'GPT Image 2.5 Flare' },
  { key: 'gpt-image-2.6-sunburst', displayName: 'GPT Image 2.6 Sunburst' },
  { key: 'gpt-image-2.6-flare', displayName: 'GPT Image 2.6 Flare' },
    { key: 'seedream-5-0-pro-uncensored', displayName: 'Seedream 5.0 Pro Uncensored' },
    { key: 'seedream-5-5-uncensored', displayName: 'Seedream 5.5 Uncensored' },
    { key: 'seedream-5-5', displayName: 'Seedream 5.5 Standard' },
    { key: 'seedream-5-0-pro', displayName: 'Seedream 5.0 Pro' },
    { key: 'qwen-lightning', displayName: 'Qwen Image Edit Lightning' },
    { key: 'qwen', displayName: 'Qwen Image Edit 2511' },
    { key: 'krea-identity-edit', displayName: 'Krea 2 Identity Edit LoRA v1.2' },
    { key: 'dark-beast-krea2-identity-edit', displayName: 'Dark Beast Krea 2 Identity Edit' },
    { key: 'flux-3-klein', displayName: 'FLUX 3 Image Klein' },
    { key: 'krea-identity-edit-v2', displayName: 'Krea 2 Identity Edit V2' },
    { key: 'krea-general-edit-v2', displayName: 'Krea 2 General Edit V2' },
    { key: 'dark-beast-krea2-identity-edit-v2', displayName: 'Dark Beast Krea 2 Identity Edit V2' },
    { key: 'dark-beast-krea2-general-edit-v2', displayName: 'Dark Beast Krea 2 General Edit V2' },
  ],
  restore_photo: IMAGE_TRANSFORM_EDIT_MODELS,
  upscale_image: [
    { key: 'rtx-vsr', displayName: 'NVIDIA RTX Video Super Resolution' },
  ],
  // FlashVSR first: it stays the default for callers that do not name a model.
  upscale_video: [
    { key: 'flashvsr', displayName: 'FlashVSR v1.1' },
    { key: 'relayvsr', displayName: 'RelayVSR' },
  ],
  apply_style: IMAGE_TRANSFORM_EDIT_MODELS,
  refine_result: IMAGE_TRANSFORM_EDIT_MODELS,
  change_angle: CHANGE_ANGLE_MODELS,
  generate_video: [
    { key: 'ltx25', displayName: 'LTX 2.5 22B' },
    { key: 'ltx23', displayName: 'LTX 2.3 22B' },
    { key: 'wan22', displayName: 'WAN 2.2 14B' },
    { key: 'seedance2', displayName: 'Seedance 2.0' },
    { key: 'seedance2-mini', displayName: 'Seedance 2.0 Mini' },
    { key: 'seedance2-mini-uncensored', displayName: 'Seedance 2.0 Mini Uncensored' },
    { key: 'seedance2-5', displayName: 'Seedance 2.5' },
    { key: 'seedance2-5-flash', displayName: 'Seedance 2.5 Flash' },
    { key: 'seedance2-5-flash-uncensored', displayName: 'Seedance 2.5 Flash Uncensored' },
    { key: 'seedance2-5-uncensored', displayName: 'Seedance 2.5 Uncensored' },
    { key: 'seedance2-6', displayName: 'Seedance 2.6' },
    { key: 'seedance2-6-flash', displayName: 'Seedance 2.6 Flash' },
    { key: 'seedance2-6-flash-uncensored', displayName: 'Seedance 2.6 Flash Uncensored' },
    { key: 'seedance2-6-uncensored', displayName: 'Seedance 2.6 Uncensored' },
    { key: 'minimax-h3-t2v', displayName: 'MiniMax H3 (Text to Video)' },
    { key: 'minimax-h3-t2v-turbo', displayName: 'MiniMax H3 LightX2V Turbo (Text to Video)' },
    { key: 'minimax-h3-fasth3-t2v-turbo', displayName: 'MiniMax H3 FastH3 Turbo (Text to Video)' },
    { key: 'minimax-h3-fasth3-t2v-turbo-2stage', displayName: 'MiniMax H3 FastH3 Two-Stage (Text to Video)' },
    { key: 'minimax-h3-r2v', displayName: 'MiniMax H3 (Reference to Video)' },
    { key: 'minimax-h3-r2v-turbo', displayName: 'MiniMax H3 LightX2V Turbo (Reference to Video)' },
    { key: 'minimax-h3-r2v-2stage', displayName: 'MiniMax H3 Two-Stage (Reference to Video)' },
    { key: 'minimax-h3-r2v-balanced-2stage', displayName: 'MiniMax H3 Balanced Two-Stage (Reference to Video)' },
    { key: 'minimax-h3-fasth3-r2v-turbo', displayName: 'MiniMax H3 FastH3 (Reference to Video)' },
    { key: 'minimax-h3-fasth3-r2v-turbo-2stage', displayName: 'MiniMax H3 FastH3 Two-Stage (Reference to Video)' },
    { key: 'wan3.0-video', displayName: 'Wan 3' },
    { key: 'wan3.0-spicy-video', displayName: 'Wan 3.0 Enhanced' },
    { key: 'happywan', displayName: 'HappyWan' },
    { key: 'happywan-prime', displayName: 'HappyWan Prime' },
    { key: 'happywan-uncensored', displayName: 'HappyWan Uncensored' },
    { key: 'happywan-prime-uncensored', displayName: 'HappyWan Prime Uncensored' },
  ],
  animate_photo: [
    { key: 'ltx25', displayName: 'LTX 2.5 22B' },
    { key: 'ltx23', displayName: 'LTX 2.3 22B' },
    { key: 'wan22', displayName: 'WAN 2.2 14B' },
    { key: 'minimax-h3-i2v', displayName: 'MiniMax H3 (Image to Video)' },
    { key: 'minimax-h3-i2v-turbo', displayName: 'MiniMax H3 LightX2V Turbo (Image to Video)' },
    { key: 'minimax-h3-fasth3-i2v-turbo', displayName: 'MiniMax H3 FastH3 Turbo (Image to Video)' },
    { key: 'minimax-h3-fasth3-i2v-turbo-2stage', displayName: 'MiniMax H3 FastH3 Two-Stage (Image to Video)' },
    { key: 'minimax-h3-flf2v', displayName: 'MiniMax H3 (First + Last Frame)' },
    { key: 'minimax-h3-flf2v-turbo', displayName: 'MiniMax H3 LightX2V Turbo (First + Last Frame)' },
    { key: 'minimax-h3-fasth3-flf2v-turbo', displayName: 'MiniMax H3 FastH3 Turbo (First + Last Frame)' },
    { key: 'minimax-h3-fasth3-flf2v-turbo-2stage', displayName: 'MiniMax H3 FastH3 Two-Stage (First + Last Frame)' },
    { key: 'wan3.0-video', displayName: 'Wan 3' },
    { key: 'wan3.0-spicy-video', displayName: 'Wan 3.0 Enhanced' },
    { key: 'happywan', displayName: 'HappyWan' },
    { key: 'happywan-prime', displayName: 'HappyWan Prime' },
    { key: 'happywan-uncensored', displayName: 'HappyWan Uncensored' },
    { key: 'happywan-prime-uncensored', displayName: 'HappyWan Prime Uncensored' },
  ],
  sound_to_video: [
    { key: 'wan-s2v', displayName: 'WAN 2.2 S2V' },
    { key: 'seedance2', displayName: 'Seedance 2.0 Image+Audio' },
    { key: 'seedance2-mini', displayName: 'Seedance 2.0 Mini Image+Audio' },
    { key: 'seedance2-mini-uncensored', displayName: 'Seedance 2.0 Mini Uncensored Image+Audio' },
    { key: 'seedance2-5', displayName: 'Seedance 2.5 Image+Audio' },
    { key: 'seedance2-5-flash', displayName: 'Seedance 2.5 Flash Image+Audio' },
    { key: 'seedance2-5-flash-uncensored', displayName: 'Seedance 2.5 Flash Uncensored Image+Audio' },
    { key: 'seedance2-5-uncensored', displayName: 'Seedance 2.5 Uncensored Image+Audio' },
    { key: 'seedance2-6', displayName: 'Seedance 2.6 Image+Audio' },
    { key: 'seedance2-6-flash', displayName: 'Seedance 2.6 Flash Image+Audio' },
    { key: 'seedance2-6-flash-uncensored', displayName: 'Seedance 2.6 Flash Uncensored Image+Audio' },
    { key: 'seedance2-6-uncensored', displayName: 'Seedance 2.6 Uncensored Image+Audio' },
    { key: 'ltx25-ia2v', displayName: 'LTX 2.5 Image+Audio' },
    { key: 'ltx25-a2v', displayName: 'LTX 2.5 Audio Only' },
    { key: 'ltx23-ia2v', displayName: 'LTX 2.3 Image+Audio' },
    { key: 'ltx23-a2v', displayName: 'LTX 2.3 Audio Only' },
    { key: 'wan3.0-video', displayName: 'Wan 3 Image/Audio' },
    { key: 'wan3.0-spicy-video', displayName: 'Wan 3.0 Enhanced Image/Audio' },
    { key: 'happywan', displayName: 'HappyWan' },
    { key: 'happywan-prime', displayName: 'HappyWan Prime' },
    { key: 'happywan-uncensored', displayName: 'HappyWan Uncensored' },
    { key: 'happywan-prime-uncensored', displayName: 'HappyWan Prime Uncensored' },
    { key: 'minimax-h3-fasth3-ia2v-turbo', displayName: 'MiniMax H3 FastH3 Turbo (Image + Audio to Video)' },
    { key: 'minimax-h3-fasth3-ia2v-turbo-2stage', displayName: 'MiniMax H3 FastH3 Two-Stage (Image + Audio to Video)' },
    { key: 'minimax-h3-fasth3-flfa2v-turbo', displayName: 'MiniMax H3 FastH3 Turbo (First/Last Frame + Audio to Video)' },
    { key: 'minimax-h3-fasth3-flfa2v-turbo-2stage', displayName: 'MiniMax H3 FastH3 Two-Stage (First/Last Frame + Audio to Video)' },
    { key: 'minimax-h3-fasth3-a2v-turbo', displayName: 'MiniMax H3 FastH3 Turbo (Audio to Video)' },
    { key: 'minimax-h3-fasth3-a2v-turbo-2stage', displayName: 'MiniMax H3 FastH3 Two-Stage (Audio to Video)' },
  ],
  video_to_video: [
    { key: 'ltx25-v2v', displayName: 'LTX 2.5 V2V Control' },
    { key: 'ltx23-v2v', displayName: 'LTX 2.3 V2V Control' },
    { key: 'wan22-animate', displayName: 'WAN 2.2 Animate' },
    { key: 'seedance2', displayName: 'Seedance 2.0' },
    { key: 'seedance2-mini', displayName: 'Seedance 2.0 Mini' },
    { key: 'seedance2-mini-uncensored', displayName: 'Seedance 2.0 Mini Uncensored' },
    { key: 'seedance2-5', displayName: 'Seedance 2.5' },
    { key: 'seedance2-5-flash', displayName: 'Seedance 2.5 Flash' },
    { key: 'seedance2-5-flash-uncensored', displayName: 'Seedance 2.5 Flash Uncensored' },
    { key: 'seedance2-5-uncensored', displayName: 'Seedance 2.5 Uncensored' },
    { key: 'seedance2-6', displayName: 'Seedance 2.6' },
    { key: 'seedance2-6-flash', displayName: 'Seedance 2.6 Flash' },
    { key: 'seedance2-6-flash-uncensored', displayName: 'Seedance 2.6 Flash Uncensored' },
    { key: 'seedance2-6-uncensored', displayName: 'Seedance 2.6 Uncensored' },
    { key: 'minimax-h3-control', displayName: 'MiniMax H3 Control' },
    { key: 'happywan', displayName: 'HappyWan' },
    { key: 'happywan-prime', displayName: 'HappyWan Prime' },
    { key: 'happywan-uncensored', displayName: 'HappyWan Uncensored' },
    { key: 'happywan-prime-uncensored', displayName: 'HappyWan Prime Uncensored' },
  ],
  // MiniMax Music 3 first: it is the default music model.
  generate_music: [
    { key: 'music3', displayName: 'MiniMax Music 3' },
    { key: 'turbo', displayName: 'ACE-Step 1.5 Turbo' },
    { key: 'sft', displayName: 'ACE-Step 1.5 SFT' },
  ],
  // Three Qwen3-TTS checkpoints, picked by what the caller can supply rather
  // than by quality tier: a preset voice, a recording to clone, or a written
  // description of a speaker to invent.
  generate_speech: [
    { key: 'voice', displayName: 'Qwen3-TTS Studio Voices' },
    { key: 'clone', displayName: 'Qwen3-TTS Voice Clone' },
    { key: 'design', displayName: 'Qwen3-TTS Voice Design' },
    { key: 'seed-tts', displayName: 'Seed TTS 3.0' },
  ],
  decompose_image: [{ key: 'ming-image-design-layer', displayName: 'Ming Image 0.2 Design-Layer' }],
  segment_video: [{ key: 'sam3-video-segment', displayName: 'SAM 3.1 Video' }],
  generate_audio: [
    { key: 'seed-audio-1-5', displayName: 'Seed Audio 1.5' },
    { key: 'seed-audio-1-5-uncensored', displayName: 'Seed Audio 1.5 Uncensored' },
  ],
};

/** Tools that select models via a "quality" arg instead of "model"/"videoModel". */
const QUALITY_ARG_TOOLS = [
  'restore_photo',
  'apply_style',
  'refine_result',
  'change_angle',
];

const VIDEO_MODEL_ARG_TOOLS = ['generate_video', 'animate_photo', 'sound_to_video', 'video_to_video'];

/**
 * Get the model arg key name used by a given tool.
 * - Video tools use "videoModel"
 * - Quality-tier tools use "quality"
 * - All others use "model"
 */
export function getModelArgKey(toolName: string): string {
  if (QUALITY_ARG_TOOLS.includes(toolName)) return 'quality';
  return VIDEO_MODEL_ARG_TOOLS.includes(toolName) ? 'videoModel' : 'model';
}

/** Check if a tool uses quality-tier model selection. */
export function isQualityTierTool(toolName: string): boolean {
  return QUALITY_ARG_TOOLS.includes(toolName);
}

/** Get all available models for a tool. Returns empty array if tool has no model options. */
export function getModelOptions(toolName: string): ModelOption[] {
  return MODELS_BY_TOOL[toolName] ?? [];
}

/**
 * The MiniMax H3 workflows whose selectors take `keyframes` on each video tool:
 * animate_photo's image-to-video and first/last-frame selectors (any
 * frameRole), sound_to_video's FastH3 audio selectors, and generate_video's
 * reference-to-video selectors. Text-to-video never takes them.
 */
const MINIMAX_H3_KEYFRAME_WORKFLOWS_BY_TOOL: Readonly<Record<string, readonly MinimaxH3KeyframeWorkflow[]>> = {
  animate_photo: ['i2v', 'flf2v'],
  sound_to_video: ['ia2v', 'flfa2v', 'a2v'],
  generate_video: ['r2v'],
};

/**
 * Whether `videoModel` on `toolName` can pin MiniMax H3 intermediate
 * `keyframes`. Decided by the selector's H3 workflow, so every tier and
 * two-stage form of a keyframe-capable workflow qualifies, including tiers a
 * host adds to its own copy of the tool (the Balanced selectors). An omitted
 * videoModel means the tool's default, which never takes keyframes.
 */
export function supportsMinimaxH3Keyframes(toolName: string, videoModel: unknown): boolean {
  const workflows = MINIMAX_H3_KEYFRAME_WORKFLOWS_BY_TOOL[toolName];
  if (!workflows || typeof videoModel !== 'string') return false;
  const workflow = minimaxH3KeyframeWorkflow(videoModel);
  return workflow !== null && workflows.includes(workflow);
}

/**
 * The videoModel selectors that take `keyframes` on each tool, in registry
 * order: 8 on animate_photo, 6 on sound_to_video and 6 on generate_video.
 */
export const MINIMAX_H3_KEYFRAME_SELECTORS_BY_TOOL: Readonly<Record<string, readonly string[]>> = Object.freeze(
  Object.fromEntries(
    Object.keys(MINIMAX_H3_KEYFRAME_WORKFLOWS_BY_TOOL).map(toolName => [
      toolName,
      Object.freeze(
        (MODELS_BY_TOOL[toolName] ?? [])
          .map(option => option.key)
          .filter(key => supportsMinimaxH3Keyframes(toolName, key)),
      ),
    ]),
  ),
);

/** The videoModel selectors that take `keyframes` on `toolName`; empty for any other tool. */
export function getMinimaxH3KeyframeSelectors(toolName: string): readonly string[] {
  return MINIMAX_H3_KEYFRAME_SELECTORS_BY_TOOL[toolName] ?? [];
}

/** Get alternative models (excludes the currently used model). */
export function getAlternativeModels(
  toolName: string,
  currentModelKey?: string,
): ModelOption[] {
  const all = getModelOptions(toolName);
  if (!currentModelKey) return all;
  return all.filter((m) => m.key !== currentModelKey);
}
