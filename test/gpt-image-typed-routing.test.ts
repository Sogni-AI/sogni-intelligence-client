import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  GPT_IMAGE_25_FLARE_MODEL_KEY,
  GPT_IMAGE_25_SUNBURST_MODEL_KEY,
  GPT_IMAGE_26_FLARE_MODEL_KEY,
  GPT_IMAGE_26_SUNBURST_MODEL_KEY,
  GPT_IMAGE_MODEL_KEY,
  defaultGptImageModelForRender,
  getGptImage2ModelOverride,
  resolveGptImageModelForCall,
} from '../src/media/gptImage.js';

const flare = GPT_IMAGE_25_FLARE_MODEL_KEY;
const sunburst = GPT_IMAGE_25_SUNBURST_MODEL_KEY;
const flare26 = GPT_IMAGE_26_FLARE_MODEL_KEY;
const sunburst26 = GPT_IMAGE_26_SUNBURST_MODEL_KEY;
const baseline = GPT_IMAGE_MODEL_KEY;

// resolveGptImageModelForCall reads typed signals only: the call's model, the
// planner's grounded image-model pick, the GPT Image 2 request and the planner's
// layout/text-precision judgment. It takes no text, so no wording can move a call.

test('a GPT model the planner grounded is used, whatever the call carries', () => {
  assert.equal(resolveGptImageModelForCall('generate_image', 'qwen-2512', { imageModelPreference: flare }), flare);
  assert.equal(resolveGptImageModelForCall('generate_image', baseline, { imageModelPreference: sunburst }), sunburst);
  assert.equal(resolveGptImageModelForCall('edit_image', sunburst, { imageModelPreference: flare }), flare);
  assert.equal(resolveGptImageModelForCall('edit_image', flare, { imageModelPreference: baseline }), baseline);
  assert.equal(resolveGptImageModelForCall('generate_image', undefined, { imageModelPreference: flare }), flare);
  assert.equal(resolveGptImageModelForCall('generate_image', sunburst, { imageModelPreference: sunburst }), null);
});

test('a GPT Image 2.6 call is never moved', () => {
  for (const model of ['gpt-image-2.6-flare', 'gpt-image-2.6-sunburst']) {
    assert.equal(resolveGptImageModelForCall('generate_image', model, { imageModelPreference: flare, layoutPrecisionRender: true }), null, model);
  }
});

test('GPT Image 2 is never a default: an unrequested GPT Image 2 call renders on GPT Image 2.6', () => {
  assert.equal(resolveGptImageModelForCall('generate_image', baseline, {}), flare26);
  assert.equal(resolveGptImageModelForCall('generate_image', 'gpt', {}), flare26);
  assert.equal(resolveGptImageModelForCall('edit_image', baseline, { layoutPrecisionRender: true }), sunburst26);
  assert.equal(resolveGptImageModelForCall('generate_image', baseline, { gptImage2Requested: true }), null);
});

test('a layout or text-precision render defaults to GPT Image 2.6 Sunburst unless a non-GPT model was named', () => {
  assert.equal(resolveGptImageModelForCall('generate_image', undefined, { layoutPrecisionRender: true }), sunburst26);
  assert.equal(resolveGptImageModelForCall('generate_image', 'flux-3-klein', { layoutPrecisionRender: true }), sunburst26);
  assert.equal(resolveGptImageModelForCall('generate_image', 'flux-3-klein', { imageModelPreference: 'flux-3-klein', layoutPrecisionRender: true }), null);
  assert.equal(resolveGptImageModelForCall('generate_image', undefined, { imageModelPreference: 'qwen', layoutPrecisionRender: true }), null);
});

test('without a layout judgment or a GPT pick, the call keeps its own model', () => {
  for (const model of [undefined, 'flux-3-klein', 'qwen-2512', 'krea-2-turbo']) {
    assert.equal(resolveGptImageModelForCall('generate_image', model, {}), null, String(model));
    assert.equal(resolveGptImageModelForCall('generate_image', model, { layoutPrecisionRender: false }), null, String(model));
  }
  assert.equal(resolveGptImageModelForCall('generate_video', undefined, { imageModelPreference: sunburst, layoutPrecisionRender: true }), null);
});

test('the render default picks 2.6 Sunburst for layout or text precision and 2.6 Flare otherwise', () => {
  assert.equal(defaultGptImageModelForRender(true), sunburst26);
  assert.equal(defaultGptImageModelForRender(false), flare26);
  assert.equal(defaultGptImageModelForRender(undefined), flare26);
});

test('the deprecated text-reading override defaults generic GPT and storyboards to 2.6', () => {
  assert.equal(getGptImage2ModelOverride('generate_image', 'qwen-2512', 'Make a cozy cabin image with ChatGPT'), flare26);
  assert.equal(
    getGptImage2ModelOverride('generate_image', undefined, 'Create a 6-panel storyboard sheet image with timing labels and foley notes'),
    sunburst26,
  );
});

test('GPT named without a version follows the render: 2.6 Sunburst for a layout render, 2.6 Flare otherwise', () => {
  // Hosts ground a bare "GPT" or "ChatGPT" to 2.6 Flare and also mark it as unversioned.
  const generic = { imageModelPreference: flare26, gptImageRequested: true };
  for (const tool of ['generate_image', 'edit_image']) {
    assert.equal(resolveGptImageModelForCall(tool, undefined, { ...generic, layoutPrecisionRender: true }), sunburst26, tool);
    assert.equal(resolveGptImageModelForCall(tool, 'qwen-2512', { ...generic, layoutPrecisionRender: true }), sunburst26, tool);
    assert.equal(resolveGptImageModelForCall(tool, undefined, generic), flare26, tool);
    assert.equal(resolveGptImageModelForCall(tool, 'qwen-2512', generic), flare26, tool);
  }
  // A call already on a GPT Image 2.5 or 2.6 variant keeps it.
  assert.equal(resolveGptImageModelForCall('generate_image', sunburst, generic), null);
  assert.equal(resolveGptImageModelForCall('generate_image', flare, { ...generic, layoutPrecisionRender: true }), null);
  assert.equal(resolveGptImageModelForCall('generate_image', sunburst26, generic), null);
  assert.equal(resolveGptImageModelForCall('generate_image', flare26, { ...generic, layoutPrecisionRender: true }), null);
  // An unrequested GPT Image 2 call still moves to the render default.
  assert.equal(resolveGptImageModelForCall('generate_image', baseline, { ...generic, layoutPrecisionRender: true }), sunburst26);
});

test('typed edge cases', () => {
  // A named GPT Image 2 with no GPT call, on a layout render.
  assert.equal(resolveGptImageModelForCall('generate_image', undefined, { imageModelPreference: baseline, gptImage2Requested: true, layoutPrecisionRender: true }), baseline);
  // An alias of GPT Image 2 the user asked for is normalised to its key.
  assert.equal(resolveGptImageModelForCall('generate_image', 'GPT_Image_2', { gptImage2Requested: true }), baseline);
  // A non-GPT pick on a GPT call keeps GPT here: hosts apply the pick first.
  assert.equal(resolveGptImageModelForCall('generate_image', flare, { imageModelPreference: 'qwen' }), null);
  // No pick: null and empty both mean none.
  assert.equal(resolveGptImageModelForCall('generate_image', undefined, { imageModelPreference: null, layoutPrecisionRender: true }), sunburst26);
  assert.equal(resolveGptImageModelForCall('generate_image', undefined, { imageModelPreference: '', layoutPrecisionRender: true }), sunburst26);
});

// Parity: given the typed equivalents of what the old function read from the text,
// both give the same model. The texts name models or describe the render; the typed
// signals are what the planner and its grounding record for them.
test('the typed resolver matches the text-reading override on the typed equivalents', () => {
  const storyboard = 'Create a 6-panel storyboard sheet image with timing labels and foley notes';
  const rows: Array<[string, unknown, string, Parameters<typeof resolveGptImageModelForCall>[2]]> = [
    ['generate_image', undefined, storyboard, { layoutPrecisionRender: true }],
    ['generate_image', 'qwen-2512', storyboard, { layoutPrecisionRender: true }],
    ['generate_image', undefined, 'Make a cozy cabin image', {}],
    ['generate_image', 'qwen-2512', 'Make a cozy cabin image with ChatGPT', { imageModelPreference: flare, gptImageRequested: true }],
    ['generate_image', undefined, `${storyboard} with ChatGPT`, { imageModelPreference: flare, gptImageRequested: true, layoutPrecisionRender: true }],
    ['generate_image', sunburst, 'Make it with ChatGPT', { imageModelPreference: flare, gptImageRequested: true }],
    ['generate_image', baseline, 'Make a cozy cabin image', {}],
    ['generate_image', baseline, 'Make a cozy cabin image', { gptImage2Requested: true }],
    ['edit_image', baseline, storyboard, { layoutPrecisionRender: true }],
    ['generate_image', 'qwen-2512', 'Make a cozy cabin image with GPT Image 2', { imageModelPreference: baseline, gptImage2Requested: true }],
    ['generate_image', baseline, 'Create an image with GPT Image 2.5 Sunburst', { imageModelPreference: sunburst }],
    ['edit_image', sunburst, 'Edit with GPT Image 2.5 Flare', { imageModelPreference: flare }],
    ['edit_image', flare, 'Edit with GPT Image 2.0', { imageModelPreference: baseline, gptImage2Requested: true }],
    ['generate_image', 'krea-2-turbo', 'Create a cat with Krea 2 Turbo', { imageModelPreference: 'krea-identity-edit' }],
    ['generate_video', undefined, 'Use GPT Image 2.5 Sunburst', { imageModelPreference: sunburst }],
  ];
  for (const [tool, model, text, signals] of rows) {
    assert.equal(
      resolveGptImageModelForCall(tool, model, signals),
      getGptImage2ModelOverride(tool, model, text, { gptImage2Requested: signals?.gptImage2Requested }),
      `${tool} / ${String(model)} / ${text}`,
    );
  }
});
