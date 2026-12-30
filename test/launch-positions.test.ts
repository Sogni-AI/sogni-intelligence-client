import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COST_APPROVAL_OVERRIDE_ALLOWLIST } from '../src/chatRun/costApproval.js';
import { getModelPromptGuide, MODEL_PROMPT_GUIDES } from '../src/prompt-guides/index.js';
import { IMAGE_MODEL_ALIASES, IMAGE_MODEL_DEFAULTS } from '../src/public-skill-runtime/index.js';
import { GENERATE_IMAGE_MODELS, MODELS_BY_TOOL, generateImageDefinition } from '../src/tools/index.js';

// Each list is its 4.39.0 order followed by the launch entries: a caller that stored a
// position, or reads the first entry as a default, gets the same item as before.
const GENERATE_IMAGE_KEYS_4_39 = [
  'gpt-image-2', 'gpt-image-2.5-sunburst', 'gpt-image-2.5-flare', 'gpt-image-2.6-sunburst', 'gpt-image-2.6-flare',
  'seedream-5-0-pro-uncensored', 'seedream-5-5-uncensored', 'seedream-5-5', 'seedream-5-0-pro',
  'z-turbo', 'z-image', 'krea-2-turbo', 'moss-image', 'moss-image-8step', 'flux-3-klein', 'dark-beast-krea2',
  'dark-beast-z-turbo', 'chroma-v46-flash', 'chroma1-hd', 'chroma-detail', 'flux-schnell', 'pony-v7',
  'qwen-2512', 'qwen-2512-lightning', 'albedo-xl', 'animagine-xl', 'one-obsession-v22', 'anima-pencil-xl',
  'art-universe-xl', 'hyphoria-real', 'analog-madness-xl', 'cyberrealistic-xl', 'real-dream-xl', 'faetastic-xl',
  'zavychroma-xl', 'pony-faetality', 'dreamshaper-xl',
];

test('generate_image keeps every 4.39.0 picker position and appends Ming and Steppe', () => {
  const expected = [...GENERATE_IMAGE_KEYS_4_39, 'ming-image-design', 'moss-steppe-2x'];
  const properties = generateImageDefinition.function.parameters!.properties as Record<string, { enum?: string[] }>;
  assert.deepEqual(GENERATE_IMAGE_MODELS.map((model) => model.key), expected);
  assert.deepEqual(MODELS_BY_TOOL.generate_image.map((model) => model.key), expected);
  assert.deepEqual(properties.model.enum, expected);
  // The literal tuple type keeps each 4.39.0 index too.
  const original: 'moss-image' = GENERATE_IMAGE_MODELS[12].key;
  const fifteenth: 'dark-beast-krea2' = GENERATE_IMAGE_MODELS[15].key;
  assert.deepEqual([original, fifteenth], ['moss-image', 'dark-beast-krea2']);
  assert.deepEqual(Object.keys(properties), [
    'prompt', 'model', 'width', 'height', 'numberOfVariations', 'negativePrompt', 'starting_image_strength',
    'sourceImageIndex', 'seed', 'guidance', 'mossRopeScaleX', 'mossRopeScaleY', 'loras', 'loraStrengths',
    'gptImageComplexity', 'gptImageFrameCount', 'gptImageFrameDurationMs', 'gptImageQuality', 'gptImageBackground',
    'gptImageOutputCompression', 'outputFormat', 'aspectRatio', 'transparentBackground',
  ]);
});

test('skill runtime defaults and aliases append the launch models after the 4.39.0 entries', () => {
  assert.deepEqual(Object.keys(IMAGE_MODEL_DEFAULTS), [
    'moss_image_sft_int8_convrot', 'moss_image_sft_dmd8_int8_convrot', 'krea2_identity_edit_v1_2',
    'dark_beast_krea2_identity_edit_v1_2', 'ming_image_02_design_int8_convrot', 'moss_image_sft_int8_convrot_steppe_2x',
    'krea2_identity_edit_v2', 'krea2_general_edit_v2', 'dark_beast_krea2_identity_edit_v2', 'dark_beast_krea2_general_edit_v2',
    'krea2_turbo_fp8_scaled',
  ]);
  assert.deepEqual(Object.keys(IMAGE_MODEL_ALIASES), [
    'moss-image', 'moss-image-sft', 'moss-image-8step', 'krea-identity-edit', 'krea-2-identity-edit',
    'krea2-identity-edit', 'krea2-identity-edit-v1-2', 'krea-2-identity-edit-v1-2', 'krea-2-identity-edit-lora',
    'krea-2-identity-edit-lora-v1-2', 'dark-beast-krea2-identity-edit', 'dark-beast-krea-2-identity-edit',
    'dark-beast-krea2-identity-edit-v1-2', 'dark-beast-krea-2-identity-edit-v1-2', 'dark-beast-krea-2-identity-edit-lora',
    'dark-beast-krea-2-identity-edit-lora-v1-2', 'ming-image-design', 'moss-steppe-2x',
    'krea-identity-edit-v2', 'krea-2-identity-edit-v2', 'krea2-identity-edit-v2',
    'krea-general-edit-v2', 'krea-2-general-edit-v2', 'krea2-general-edit-v2',
    'dark-beast-krea2-identity-edit-v2', 'dark-beast-krea-2-identity-edit-v2', 'dark-beast-krea-identity-edit-v2',
    'dark-beast-krea2-general-edit-v2', 'dark-beast-krea-2-general-edit-v2', 'dark-beast-krea-general-edit-v2',
  ]);
});

test('approval overrides and prompt guides append the launch entries after the 4.39.0 entries', () => {
  assert.deepEqual([...COST_APPROVAL_OVERRIDE_ALLOWLIST], [
    'qualityTier', 'quality_tier', 'safeContentFilter', 'safe_content_filter', 'prompt', 'prompts', 'transparentBackground',
  ]);
  assert.deepEqual(Object.keys(MODEL_PROMPT_GUIDES), [
    'seedance-2.0', 'seedance-2.5', 'seedance-2.5-flash', 'ltx-2.5', 'ltx-2.3', 'wan-2.2', 'wan-3', 'minimax-h3',
    'chroma', 'flux1-schnell', 'sdxl', 'sd15', 'pony', 'fast', 'sd3', 'krea2', 'moss-image', 'flux3-klein', 'qwen',
    'z-image', 'gpt-image', 'seedream', 'seedream-5-5', 'seedream-5-0-pro', 'seedream-5.5', 'ming-image-design', 'ming-image-design-layer', 'happywan', 'seedance-2.6', 'seedance-2.6-flash', 'seed-tts-3', 'seed-audio-1.5',
  ]);
  assert.deepEqual(getModelPromptGuide('moss-image')?.models, ['moss-image', 'moss-image-8step', 'moss-steppe-2x']);
});
