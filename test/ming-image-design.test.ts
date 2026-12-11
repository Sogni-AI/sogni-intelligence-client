import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateAndNormalizeHostedToolArguments, type HostedToolDefinition } from '../src/contracts/hostedToolValidation.js';
import { MING_IMAGE_KEY, MING_IMAGE_MODEL_ID, mingImageSizeForAspect } from '../src/media/index.js';
import { getBuiltinImageModelDefaults } from '../src/public-skill-runtime/index.js';
import { editImageDefinition, generateImageDefinition } from '../src/tools/index.js';
import { getMaxContextImages, supportsContextImages } from '../src/utils/helpers.js';

const sizeError = 'Ming Image 0.2 Design needs both sides aligned to 16, 512 to 1536 pixels each and at most 1,048,576 pixels.';
const imageError = 'Ming Image 0.2 Design generate_image takes text only; use edit_image with 1 reference image to edit.';
const opaqueEditError = 'Ming Image 0.2 Design edits are opaque; transparent background is text to image only';
const maxContextError = 'Ming Image 0.2 Design accepts at most 1 non-empty context image.';
const unsupportedEditError = 'Ming Image 0.2 Design does not support startingImage, controlNet, masks, or markup.';
const imageTools = [generateImageDefinition, editImageDefinition] as HostedToolDefinition[];

function validate(fields: Record<string, unknown>, model = MING_IMAGE_KEY, stripUnknownProperties = false) {
  return validateAndNormalizeHostedToolArguments(imageTools, 'generate_image',
    { model, prompt: 'A label', ...fields }, { stripUnknownProperties });
}

test('Ming runtime advertises the Socket canvas for both model names', () => {
  for (const model of [MING_IMAGE_KEY, MING_IMAGE_MODEL_ID]) {
    const defaults = getBuiltinImageModelDefaults(model);
    assert.ok(defaults);
    assert.deepEqual([defaults.minDimension, defaults.maxDimension, defaults.dimensionMultiple, defaults.maxPixels],
      [512, 1536, 16, 1_048_576]);
    assert.equal(getMaxContextImages(model), 1);
    assert.equal(supportsContextImages(model), true);
  }
});

test('Ming fits exact pixels to the nearest legal aspect and size in either orientation', () => {
  for (const [input, width, height] of [
    ['2048x512', 1536, 512], ['512x2048', 512, 1536], ['1001x999', 992, 992],
    ['2048x2048', 1024, 1024], ['1920x1080', 1280, 720], ['648x486', 704, 528],
    ['1536x672', 1536, 672], ['512x512', 512, 512], [undefined, 1024, 1024],
    ['16:9', 1280, 720], ['9:16', 720, 1280],
  ] as const) {
    assert.deepEqual(mingImageSizeForAspect(input), { width, height }, input);
    assert.deepEqual(validate({ width, height }).errors, []);
  }
});

test('Ming hosted validation rejects invalid explicit canvases with the SDK error', () => {
  for (const model of [MING_IMAGE_KEY, MING_IMAGE_MODEL_ID]) {
    for (const [width, height] of [[2048, 512], [1001, 999], [2048, 2048], [1024, 1040], [496, 512], [512, 0]]) {
      assert.deepEqual(validate({ width, height }, model).errors, [sizeError]);
    }
    for (const fields of [
      { width: 1024 }, { height: 1024 }, { aspectRatio: '2048×512' }, { aspectRatio: '0x512' },
      { aspectRatio: '1024.5x1000' }, { aspectRatio: '-512x512' },
    ]) {
      assert.deepEqual(validate(fields, model).errors, [sizeError]);
    }
    for (const fields of [{}, { width: 1024, height: 1024 }, { aspectRatio: '1536x672' }, { aspectRatio: '16:9' }]) {
      assert.deepEqual(validate(fields, model).errors, []);
    }
  }
  assert.deepEqual(validate({ width: 2048, height: 512 }, 'z-turbo').errors, []);
});

test('Ming rejects image inputs before schema cleanup can discard them', () => {
  const inputs = [
    { sourceImageIndex: 0 }, { sourceImageIndex: -1 }, { starting_image_strength: 0.75 },
    { startingImage: 'source.png' }, { sourceImageIndices: [0] }, { referenceImageIndices: [-1] },
    { reference_image_url: 'ref.png' }, { source_image_url: 'source.png' }, { reference_image_urls: ['ref.png'] },
    { referenceImages: ['ref.png'] }, { contextImages: ['context.png'] }, { controlNet: { image: 'control.png' } },
    { referenceImageIndex: 0 }, { referenceImageUrls: ['ref.png'] }, { contextImageIndices: [0] },
    { contextImageUrls: ['context.png'] }, { mask_image_url: 'mask.png' },
  ];
  for (const strip of [true, false]) {
    for (const fields of inputs) {
      assert.deepEqual(validate(fields, MING_IMAGE_MODEL_ID, strip).errors, [imageError], JSON.stringify(fields));
    }
    assert.deepEqual(validate({ contextImages: [], referenceImageIndices: [] }, MING_IMAGE_KEY, strip).errors, []);
    // edit_image allows 1 reference image, rejects 2+, rejects transparentBackground, and rejects masks/startingImage.
    assert.deepEqual(
      validateAndNormalizeHostedToolArguments(imageTools, 'edit_image',
        { model: MING_IMAGE_KEY, prompt: 'A label', sourceImageIndex: 0 }, { stripUnknownProperties: strip }).errors,
      [],
    );
    assert.deepEqual(
      validateAndNormalizeHostedToolArguments(imageTools, 'edit_image',
        { model: MING_IMAGE_MODEL_ID, prompt: 'A label', sourceImageIndex: 0, referenceImageIndices: [1] },
        { stripUnknownProperties: strip }).errors,
      [maxContextError],
    );
    assert.deepEqual(
      validateAndNormalizeHostedToolArguments(imageTools, 'edit_image',
        { model: MING_IMAGE_KEY, prompt: 'A label', sourceImageIndex: 0, transparentBackground: true },
        { stripUnknownProperties: strip }).errors,
      [opaqueEditError],
    );
    assert.deepEqual(
      validateAndNormalizeHostedToolArguments(imageTools, 'edit_image',
        { model: MING_IMAGE_KEY, prompt: 'A label', sourceImageIndex: 0, mask_image_url: 'mask.png' },
        { stripUnknownProperties: strip }).errors,
      [unsupportedEditError],
    );
  }
  assert.deepEqual(validate({ sourceImageIndex: 0 }, 'z-turbo').errors, []);
});

test('Ming hosted validation enforces the SDK creation recipe even for fields stripped by the schema', () => {
  const noLoraOrNegative = 'Ming Image 0.2 Design does not support negative prompts or LoRAs.';
  const cases: Array<[Record<string, unknown>, string]> = [
    [{ guidance: 4 }, 'Ming Image 0.2 Design uses fixed guidance of 1.'],
    [{ steps: 11 }, 'Ming Image 0.2 Design uses exactly 12 steps.'],
    [{ negativePrompt: 'blue' }, noLoraOrNegative],
    [{ negativePrompt: ' ' }, noLoraOrNegative],
    [{ loras: ['adapter'] }, noLoraOrNegative],
    [{ loraStrengths: [0] }, noLoraOrNegative],
    [{ sampler: 'heun' }, 'Ming Image 0.2 Design requires the euler sampler.'],
    [{ scheduler: 'normal' }, 'Ming Image 0.2 Design requires the simple scheduler.'],
  ];
  const recipe = { steps: 12, guidance: 1, sampler: 'euler', scheduler: 'simple', negativePrompt: '' };
  for (const strip of [true, false]) {
    for (const [fields, message] of cases) {
      const schemaErrors = 'loraStrengths' in fields ? ['Argument "loraStrengths" requires "loras"'] : [];
      for (const model of [MING_IMAGE_KEY, MING_IMAGE_MODEL_ID]) {
        const result = validate(fields, model, strip);
        assert.equal(result.ok, false);
        assert.deepEqual(result.errors, [message, ...schemaErrors]);
      }
      assert.deepEqual(validate(fields, 'z-turbo', strip).errors, schemaErrors);
    }
    const valid = validate(recipe, MING_IMAGE_KEY, strip);
    assert.equal(valid.ok, true);
    assert.deepEqual(valid.cleaned, { model: MING_IMAGE_KEY, prompt: 'A label',
      ...(strip ? { guidance: 1, negativePrompt: '' } : recipe) });
  }
});
