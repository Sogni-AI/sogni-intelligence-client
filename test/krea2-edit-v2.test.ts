import assert from 'node:assert/strict';
import test from 'node:test';
import { SogniClientWrapper } from '../src/client/SogniClientWrapper.js';
import { getMaxContextImages, supportsContextImages } from '../src/utils/helpers.js';
import { resolveRegisteredImageReferenceModelId } from '../src/utils/imageReferenceModelIds.js';
import {
  DEFAULT_IDENTITY_EDIT_MODEL,
  IMAGE_EDIT_MODEL_PREFERENCES,
  buildImageEditExecutionControls,
  isKreaIdentityEditModel,
  normalizeImageEditModelPreference,
  resolveImageEditModelForProfile,
} from '../src/media/imageEditRouting.js';
import {
  IMAGE_MODEL_ALIASES,
  IMAGE_MODEL_DEFAULTS,
  formatModelRef as runtimeFormatModelRef,
  getModelDefaults,
  resolveImageModelAlias,
} from '../src/public-skill-runtime/index.js';
import {
  formatModelRef as assetFormatModelRef,
  getModelRefFormatResolution,
} from '../src/skills/asset_reference_management/modelRefRegistry.js';
import { MODELS_BY_TOOL } from '../src/tools/shared/modelRegistry.js';
import { definition as editImageDefinition } from '../src/tools/definitions/edit-image/definition.js';
import { definition as generateImageDefinition } from '../src/tools/definitions/generate-image/definition.js';
import { KREA2_LORA_MODEL_IDS_SENTENCE } from '../src/tools/shared/loraGuidance.js';
import { PROMPTING_GUIDES, resolveImagePromptAuthoringProfile } from '../src/contracts/imagePrompt.js';
import { PROMPT_CONTRACTS } from '../src/contracts/data/promptContracts.js';
import { getModelPromptGuide } from '../src/prompt-guides/index.js';

const V2_CANONICAL_IDS = [
  'krea2_identity_edit_v2',
  'krea2_general_edit_v2',
  'dark_beast_krea2_identity_edit_v2',
  'dark_beast_krea2_general_edit_v2',
] as const;

const V2_SELECTORS = [
  'krea-identity-edit-v2',
  'krea-general-edit-v2',
  'dark-beast-krea2-identity-edit-v2',
  'dark-beast-krea2-general-edit-v2',
] as const;

test('getMaxContextImages and supportsContextImages return 2 / true for all 4 V2 models', () => {
  for (const id of [...V2_CANONICAL_IDS, 'krea2_identity_edit_v1_2', 'dark_beast_krea2_identity_edit_v1_2']) {
    assert.equal(getMaxContextImages(id), 2, `${id} max context images`);
    assert.equal(supportsContextImages(id), true, `${id} supportsContextImages`);
  }
});

test('SogniClientWrapper.getRecommendedSettings returns steps=8 guidance=1 for all 4 V2 models without altering v1.2', () => {
  const wrapper = new SogniClientWrapper({ username: 'test', password: 'test' });
  const getRecommended = (wrapper as unknown as {
    getRecommendedSettings: (modelId: string) => { steps?: number; guidance?: number } | undefined;
  }).getRecommendedSettings.bind(wrapper);

  for (const id of V2_CANONICAL_IDS) {
    assert.deepEqual(getRecommended(id), { steps: 8, guidance: 1 }, id);
  }
  // Legacy v1.2 keeps its existing fallback behavior untouched
  assert.deepEqual(getRecommended('krea2_identity_edit_v1_2'), { steps: 20, guidance: 7.5 });
});

test('imageEditRouting defaults identity edits to krea-identity-edit-v2 and preserves explicit V2 & legacy preferences', () => {
  assert.equal(DEFAULT_IDENTITY_EDIT_MODEL, 'krea-identity-edit-v2');
  for (const sel of V2_SELECTORS) {
    assert.ok(IMAGE_EDIT_MODEL_PREFERENCES.includes(sel), `missing preference ${sel}`);
    assert.equal(normalizeImageEditModelPreference(sel), sel);
  }
  assert.equal(
    normalizeImageEditModelPreference('dark-beast-krea-identity-edit-v2'),
    'dark-beast-krea2-identity-edit-v2',
  );
  assert.equal(
    normalizeImageEditModelPreference('dark-beast-krea-general-edit-v2'),
    'dark-beast-krea2-general-edit-v2',
  );

  // Identity-sensitive edits default to krea-identity-edit-v2
  assert.equal(
    resolveImageEditModelForProfile({
      imageEditProfile: 'identity_sensitive_portrait',
      fallbackModel: 'qwen',
    }),
    'krea-identity-edit-v2',
  );

  // Explicit general-edit V2 and Dark Beast V2 preferences are never overwritten
  for (const [input, expected] of [
    ['krea-general-edit-v2', 'krea-general-edit-v2'],
    ['dark-beast-krea2-general-edit-v2', 'dark-beast-krea2-general-edit-v2'],
    ['dark-beast-krea-general-edit-v2', 'dark-beast-krea2-general-edit-v2'],
    ['dark-beast-krea2-identity-edit-v2', 'dark-beast-krea2-identity-edit-v2'],
    ['dark-beast-krea-identity-edit-v2', 'dark-beast-krea2-identity-edit-v2'],
    ['krea-identity-edit', 'krea-identity-edit'],
    ['dark-beast-krea2-identity-edit', 'dark-beast-krea2-identity-edit'],
  ] as const) {
    assert.equal(
      resolveImageEditModelForProfile({
        imageEditProfile: 'identity_sensitive_portrait',
        explicitModelPreference: input,
        fallbackModel: 'qwen',
      }),
      expected,
      `explicit ${input} must not be overwritten`,
    );
  }

  // Worker-owned execution controls apply to all 4 V2 IDs and selectors
  for (const id of [...V2_CANONICAL_IDS, ...V2_SELECTORS, 'dark-beast-krea-identity-edit-v2', 'dark-beast-krea-general-edit-v2']) {
    assert.equal(isKreaIdentityEditModel(id), true, `isKreaIdentityEditModel(${id})`);
    assert.deepEqual(
      buildImageEditExecutionControls(id, { steps: 8, guidance: 1, sampler: 'euler', scheduler: 'simple' }),
      {},
      `implicit defaults stripped for ${id}`,
    );
  }
});

test('public-skill-runtime exposes V2 defaults, aliases, legacy v1.2 preservation, and context_image_0 refs', () => {
  for (const id of V2_CANONICAL_IDS) {
    const defaults = IMAGE_MODEL_DEFAULTS[id];
    assert.ok(defaults, `missing IMAGE_MODEL_DEFAULTS[${id}]`);
    assert.equal(defaults.steps, 8);
    assert.equal(defaults.guidance, 1.0);
    assert.equal(defaults.sampler, 'euler');
    assert.equal(defaults.scheduler, 'simple');
    assert.equal(defaults.minDimension, 512);
    assert.equal(defaults.maxDimension, 2048);
    assert.equal(defaults.dimensionMultiple, 16);
    assert.equal(getModelDefaults(id)?.steps, 8);
    assert.equal(runtimeFormatModelRef(id, 1, 'image'), 'context_image_0');
    assert.equal(runtimeFormatModelRef(id, 2, 'image'), 'context_image_1');
  }

  // Legacy v1.2 preserved at steps=10
  assert.equal(IMAGE_MODEL_DEFAULTS.krea2_identity_edit_v1_2.steps, 10);
  assert.equal(IMAGE_MODEL_DEFAULTS.dark_beast_krea2_identity_edit_v1_2.steps, 10);
  assert.equal(IMAGE_MODEL_ALIASES['krea-identity-edit'], 'krea2_identity_edit_v1_2');
  assert.equal(IMAGE_MODEL_ALIASES['dark-beast-krea2-identity-edit'], 'dark_beast_krea2_identity_edit_v1_2');

  const aliasCases: Array<[string, string]> = [
    ['krea-identity-edit-v2', 'krea2_identity_edit_v2'],
    ['krea-2-identity-edit-v2', 'krea2_identity_edit_v2'],
    ['krea-general-edit-v2', 'krea2_general_edit_v2'],
    ['dark-beast-krea2-identity-edit-v2', 'dark_beast_krea2_identity_edit_v2'],
    ['dark-beast-krea-identity-edit-v2', 'dark_beast_krea2_identity_edit_v2'],
    ['dark-beast-krea2-general-edit-v2', 'dark_beast_krea2_general_edit_v2'],
    ['dark-beast-krea-general-edit-v2', 'dark_beast_krea2_general_edit_v2'],
  ];
  for (const [alias, canonical] of aliasCases) {
    assert.equal(resolveImageModelAlias(alias), canonical, `resolveImageModelAlias(${alias})`);
    assert.equal(runtimeFormatModelRef(alias, 1, 'image'), 'context_image_0', `formatModelRef(${alias})`);
  }
});

test('imageReferenceModelIds and asset_reference_management recognize all 4 V2 IDs and emit context_image_0', () => {
  for (const id of [
    ...V2_CANONICAL_IDS,
    ...V2_SELECTORS,
    'dark-beast-krea-identity-edit-v2',
    'dark-beast-krea-general-edit-v2',
  ]) {
    assert.equal(resolveRegisteredImageReferenceModelId(id), 'krea-identity-edit', id);
    const res = getModelRefFormatResolution(id);
    assert.equal(res.fell_back, false, `${id} should not fall back`);
    assert.equal(assetFormatModelRef(id, 1, 'image'), 'context_image_0', id);
    assert.equal(assetFormatModelRef(id, 2, 'image'), 'context_image_1', id);
  }
  assert.equal(getModelRefFormatResolution('krea2_identity_edit_v2').model_id, 'krea-identity-edit-v2');
  assert.equal(getModelRefFormatResolution('krea2_general_edit_v2').model_id, 'krea-general-edit-v2');
});

test('modelRegistry, tool definitions, loraGuidance, prompt contracts, and prompt guides expose all 4 V2 models', () => {
  const editModelKeys = MODELS_BY_TOOL.edit_image.map(m => m.key);
  const editEnum = (editImageDefinition.function.parameters.properties as Record<string, { enum?: string[]; description?: string }>).model.enum ?? [];
  const editLorasDesc = String((editImageDefinition.function.parameters.properties as Record<string, { description?: string }>).loras.description);
  const genLorasDesc = String((generateImageDefinition.function.parameters.properties as Record<string, { description?: string }>).loras.description);

  for (const sel of V2_SELECTORS) {
    assert.ok(editModelKeys.includes(sel), `MODELS_BY_TOOL.edit_image missing ${sel}`);
    assert.ok(editEnum.includes(sel), `edit_image enum missing ${sel}`);
    assert.ok(editLorasDesc.includes(sel), `edit_image loras description missing ${sel}`);
  }
  for (const id of V2_CANONICAL_IDS) {
    assert.ok(KREA2_LORA_MODEL_IDS_SENTENCE.includes(id), `KREA2_LORA_MODEL_IDS_SENTENCE missing ${id}`);
    assert.ok(genLorasDesc.includes(id), `generate_image loras description missing ${id}`);
  }

  for (const id of [...V2_CANONICAL_IDS, ...V2_SELECTORS, 'dark-beast-krea-identity-edit-v2', 'dark-beast-krea-general-edit-v2']) {
    const profile = resolveImagePromptAuthoringProfile(id, 'edit');
    assert.ok(profile, `resolveImagePromptAuthoringProfile(${id})`);
    assert.equal(profile.promptingType, 'krea2-edit');
    assert.equal(profile.maxReferenceImages, 2);
    const guide = getModelPromptGuide(id, 'edit');
    assert.ok(guide, `getModelPromptGuide(${id})`);
    assert.equal(guide.family, 'krea2');
    assert.equal(guide.mode, 'edit');
  }

  assert.ok(PROMPTING_GUIDES['krea2-edit'].includes('refBoost=2'));
  assert.ok(PROMPTING_GUIDES['krea2-edit'].includes('refBoost=4'));
  assert.ok(PROMPTING_GUIDES['krea2-edit'].includes('8 steps'));
  const editContract = PROMPT_CONTRACTS.find(c => c.toolName === 'edit_image');
  assert.ok(editContract?.baseDescription.includes('krea-identity-edit-v2'));
  assert.ok(editContract?.baseDescription.includes('krea-general-edit-v2'));
});
