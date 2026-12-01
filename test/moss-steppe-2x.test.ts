import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GENERATE_IMAGE_MODELS } from '../src/tools/shared/modelRegistry.js';
import { definition as generateImage } from '../src/tools/definitions/generate-image/definition.js';
import { resolveImagePromptAuthoringProfile } from '../src/contracts/imagePrompt.js';
import { IMAGE_MODEL_ALIASES, IMAGE_MODEL_DEFAULTS } from '../src/public-skill-runtime/index.js';

// MOSS-Image SFT with one Steppe 2x latent upscale (Socket model
// moss_image_sft_int8_convrot_steppe_2x): an opt-in selector, chosen only when
// the user asks for Steppe; width and height are the delivered size.
const KEY = 'moss-steppe-2x';
const MODEL_ID = 'moss_image_sft_int8_convrot_steppe_2x';

test('generate_image offers the Steppe selector right after the MOSS presets', () => {
  const keys = GENERATE_IMAGE_MODELS.map((model) => model.key);
  assert.deepEqual(keys.slice(keys.indexOf('moss-image'), keys.indexOf('moss-image') + 3), ['moss-image', 'moss-image-8step', KEY]);
  const model = (generateImage.function.parameters as { properties: { model: { enum: string[]; description: string } } }).properties.model;
  assert.ok(model.enum.includes(KEY));
  assert.match(model.description, /Steppe 2x requested, use "moss-steppe-2x" and set both output dimensions to 1024 or both to 2048/);
  // MOSS without Steppe still names the existing presets.
  assert.match(model.description, /Set "moss-image" when the user requests MOSS-Image or MOSS-Image SFT\./);
});

test('the Steppe selector and its model id share the MOSS-Image SFT generation prompt contract', () => {
  for (const name of [KEY, MODEL_ID]) {
    const profile = resolveImagePromptAuthoringProfile(name, 'generate');
    assert.equal(profile?.id, 'moss-image-sft-generate');
    assert.equal(profile?.promptingType, 'moss-image');
    assert.equal(profile?.operation, 'generate');
    // Text-to-image only, like MOSS-Image SFT.
    assert.equal(resolveImagePromptAuthoringProfile(name, 'edit'), null);
  }
  assert.equal(resolveImagePromptAuthoringProfile('moss-image', 'generate')?.modelTitle, 'MOSS-Image SFT');
  assert.equal(resolveImagePromptAuthoringProfile('moss-image-8step', 'generate')?.modelTitle, 'MOSS-Image 8-Step');
});

test('the skill runtime maps the selector to the Steppe model with the SFT recipe at its delivered sizes', () => {
  assert.equal(IMAGE_MODEL_ALIASES[KEY], MODEL_ID);
  assert.equal(IMAGE_MODEL_ALIASES['moss-image'], 'moss_image_sft_int8_convrot');
  const defaults = IMAGE_MODEL_DEFAULTS[MODEL_ID];
  assert.equal(defaults.family, 'moss-image');
  assert.equal(defaults.steps, IMAGE_MODEL_DEFAULTS.moss_image_sft_int8_convrot.steps);
  assert.equal(defaults.guidance, IMAGE_MODEL_DEFAULTS.moss_image_sft_int8_convrot.guidance);
  const edges = [];
  for (let edge = defaults.minDimension; edge <= defaults.maxDimension; edge += defaults.dimensionMultiple) edges.push(edge);
  assert.deepEqual(edges, [1024, 2048]);
});
