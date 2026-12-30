import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  defaultGptImageModelForText, GPT_IMAGE_DEFAULT_MODEL_KEY, GPT_IMAGE_DETAIL_DEFAULT_MODEL_KEY,
  getGptImage2ModelOverride, getGptImageCapabilities, isGptImageModel,
  normalizeGptImageModelAlias, normalizeGptImageQuality,
  textRequestedGptImage25Variant, textRequestedGptImage26Variant,
  textRequestsGptImage2ImageModel, textRequestsGptImage2Version,
} from '../src/media/gptImage.js';
import { resolveImageEditModelForProfile } from '../src/media/imageEditRouting.js';
import { applyGenerationJobOverridesToArgs } from '../src/media/generationJob.js';
import { resolveImagePromptAuthoringProfile } from '../src/contracts/imagePrompt.js';
import { resolveRegisteredImageReferenceModelId } from '../src/utils/imageReferenceModelIds.js';
import { getModelOptions } from '../src/tools/shared/modelRegistry.js';
import { definition as generate } from '../src/tools/definitions/generate-image/definition.js';
import { definition as edit } from '../src/tools/definitions/edit-image/definition.js';
import {
  buildStoryboardProject,
  buildStoryboardVideoHostedToolSequenceInput,
  compileForModel,
  storyboardAdapterRegistry,
} from '../src/public-skill-runtime/index.js';

const sunburst = 'gpt-image-2.5-sunburst';
const flare = 'gpt-image-2.5-flare';
const sunburst26 = 'gpt-image-2.6-sunburst';
const flare26 = 'gpt-image-2.6-flare';
const baseline = 'gpt-image-2';

test('exact GPT variants survive aliases, model preferences, prompt profiles and storyboards', () => {
  const script = [
    '| Beat | Time | Purpose | Visual/Action | Camera/Motion | Dialogue/VO | Audio/SFX | Transition |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    '| 01 | 0s-2s | Setup | Ivory mug on a wooden table. | Static close-up. | [no dialogue] | Silence. | Cut. |',
    '| 02 | 2s-4s | Product | Artist holds the mug. | Medium portrait. | [no dialogue] | Silence. | End. |',
  ].join('\n');
  const storyboard = buildStoryboardProject({
    prompt: script,
    userIntentText: 'Create exactly two storyboard panels for a ceramic mug commercial.',
    approvedScriptContext: script,
    frameCount: 2,
    promptAuthorship: 'assistant',
  });
  for (const model of [baseline, sunburst, flare, sunburst26, flare26] as const) {
    assert.equal(normalizeGptImageModelAlias(model.toUpperCase()), model);
    // GPT Image 2 is never a default: unless the user asked for it, a call
    // carrying it renders on GPT Image 2.6 Flare.
    assert.equal(
      getGptImage2ModelOverride('edit_image', model, 'Edit the portrait'),
      model === baseline ? flare26 : null,
    );
    assert.equal(getGptImage2ModelOverride('edit_image', model, 'Edit the portrait', { gptImage2Requested: true }), null);
    assert.equal(resolveImageEditModelForProfile({ imageEditProfile: 'identity_sensitive_portrait', explicitModelPreference: model }), model);
    assert.equal(resolveRegisteredImageReferenceModelId(model), 'gpt-image-2');
    assert.equal(resolveImagePromptAuthoringProfile(model, 'edit')?.id, `${model}-edit`);
    assert.equal(storyboardAdapterRegistry.getAdapter(model)?.modelId, model);
    assert.equal(compileForModel(model, storyboard, { stage: 'storyboard_image' }).args.model, model);
    assert.equal(compileForModel(model, storyboard, { stage: 'keyframe' }).args.model, model);
    for (const tool of ['generate_image', 'edit_image']) {
      assert.ok(getModelOptions(tool).some(option => option.key === model));
    }
  }
  assert.equal(normalizeGptImageModelAlias('Sunburst'), sunburst26);
  assert.equal(normalizeGptImageModelAlias('Flare'), flare26);
  assert.equal(normalizeGptImageModelAlias('GPT Image 2.6 Flare'), flare26);
  assert.equal(normalizeGptImageModelAlias('GPT Image 2.6'), flare26);
  assert.equal(normalizeGptImageModelAlias('GPT Image 2.5 Flare'), flare);
  assert.equal(normalizeGptImageModelAlias('GPT Image 2.5'), flare);
  // A GPT name without a version is the GPT Image 2.6 default, never 2.0 or 2.5.
  assert.equal(normalizeGptImageModelAlias('OpenAI'), flare26);
  assert.equal(normalizeGptImageModelAlias('GPT Image 2.0'), baseline);
  assert.equal(storyboardAdapterRegistry.getAdapter('gpt_image_2.5_sunburst')?.modelId, sunburst);
  assert.equal(storyboardAdapterRegistry.getAdapter('gpt_image_2.6_sunburst')?.modelId, sunburst26);
  assert.equal(isGptImageModel('gpt-image-3'), false);
});

test('GPT Image 2 and 2.5 are never defaults: generic GPT requests and complex renders land on 2.6', () => {
  for (const alias of ['gpt', 'GPT Image', 'ChatGPT', 'chatgpt-image', 'OpenAI', 'open-ai-image']) {
    assert.equal(normalizeGptImageModelAlias(alias), flare26, alias);
  }
  for (const alias of ['gpt-image-2', 'GPT Image 2', 'gpt2', 'GPT-2', 'gpt-image-2.0']) {
    assert.equal(normalizeGptImageModelAlias(alias), baseline, alias);
  }
  for (const request of [
    'Generate the image with GPT Image 2.',
    'Use GPT-2 for this poster image',
    'make it with gpt-image-2',
    'Edit with GPT Image 2.0, please.',
  ]) {
    assert.equal(textRequestsGptImage2Version(request), true, request);
  }
  for (const request of [
    'Use GPT Image 2.5 for this poster image',
    'Make a poster with ChatGPT',
    "Don't use GPT Image 2 for this one.",
    'Create a poster image',
  ]) {
    assert.equal(textRequestsGptImage2Version(request), false, request);
  }
  // A generic GPT request renders on 2.6 Flare; a complex render, storyboard or
  // sheet renders on 2.6 Sunburst.
  assert.equal(getGptImage2ModelOverride('generate_image', 'qwen-2512', 'Make a cozy cabin image with ChatGPT'), flare26);
  assert.equal(
    getGptImage2ModelOverride('generate_image', undefined, 'Create a 6-panel storyboard sheet image with timing labels and foley notes'),
    sunburst26,
  );
  assert.equal(getGptImage2ModelOverride('generate_image', 'gpt', 'Make a cozy cabin image'), flare26);
  // A GPT Image 2 call the user did not ask for moves to 2.6.
  assert.equal(getGptImage2ModelOverride('generate_image', baseline, 'Make a cozy cabin image'), flare26);
  assert.equal(
    getGptImage2ModelOverride('edit_image', baseline, 'Create a 6-panel storyboard sheet image with timing labels and foley notes'),
    sunburst26,
  );
  assert.equal(getGptImage2ModelOverride('generate_image', baseline, 'Make a cozy cabin image', { gptImage2Requested: true }), null);
  assert.equal(getGptImage2ModelOverride('generate_image', 'qwen-2512', 'Make a cozy cabin image with GPT Image 2'), baseline);
  assert.equal(defaultGptImageModelForText('Make a cozy cabin image'), flare26);
  assert.equal(defaultGptImageModelForText(undefined), flare26);
  assert.equal(GPT_IMAGE_DEFAULT_MODEL_KEY, flare26);
  assert.equal(GPT_IMAGE_DETAIL_DEFAULT_MODEL_KEY, sunburst26);
});

test('requested variants override stale selections while existing defaults stay intact', () => {
  assert.equal(getGptImage2ModelOverride('generate_image', baseline, 'Create an image with GPT Image 2.5 Sunburst'), sunburst);
  assert.equal(getGptImage2ModelOverride('edit_image', sunburst, 'Edit with GPT Image 2.5 Flare'), flare);
  assert.equal(getGptImage2ModelOverride('edit_image', flare, 'Edit with GPT Image 2.0'), baseline);
  assert.equal(getGptImage2ModelOverride('generate_image', undefined, 'Create with GPT Image 2.5'), flare);
  assert.equal(getGptImage2ModelOverride('generate_image', baseline, 'Render it with GPT Image 2.5 (Sunburst)'), sunburst);
  assert.equal(getGptImage2ModelOverride('generate_image', sunburst, 'Use the Sunburst variant of GPT Image 2.5'), null);
  assert.equal(getGptImage2ModelOverride('generate_video', undefined, 'Use GPT Image 2.5 Sunburst'), null);
  assert.equal(getGptImage2ModelOverride('generate_image', 'krea-2-turbo', 'Create a cat with Krea 2 Turbo'), null);
  assert.equal(getGptImage2ModelOverride('generate_image', 'krea-2-turbo', 'Create a sunset portrait with flare'), null);
  // Explicit switches off 2.6 Flare (to 2.6 Sunburst, 2.5, or 2.0) are honored.
  assert.equal(getGptImage2ModelOverride('generate_image', flare26, 'Switch to GPT Image 2.6 Sunburst'), sunburst26);
  assert.equal(getGptImage2ModelOverride('generate_image', flare26, 'Use Sunburst model instead'), sunburst26);
  assert.equal(getGptImage2ModelOverride('generate_image', flare26, 'Use GPT Image 2.5 instead'), flare);
  assert.equal(getGptImage2ModelOverride('generate_image', flare26, 'Use GPT Image 2.5 Sunburst'), sunburst);
  assert.equal(getGptImage2ModelOverride('generate_image', flare26, 'Use GPT Image 2.0'), baseline);
  // Unversioned prose does not downgrade an active 2.6 selection.
  assert.equal(getGptImage2ModelOverride('generate_image', sunburst26, 'Make a cozy cabin image'), null);
});

test('abbreviated GPT 2.5 names keep their version and variant', () => {
  for (const [name, model] of [
    ['GPT 2.5 Sunburst', sunburst],
    ['gpt-2.5-sunburst', sunburst],
    ['GPT2.5 Sunburst', sunburst],
    ['GPT 2.5 Flare', flare],
    ['gpt_2.5_flare', flare],
    ['GPT 2.5', flare],
  ]) {
    assert.equal(normalizeGptImageModelAlias(name), model, name);
    const request = `Edit these photos with ${name.replaceAll('_', ' ')}.`;
    assert.equal(textRequestedGptImage25Variant(request), name.endsWith('2.5') ? 'unspecified' : model, name);
    assert.equal(textRequestsGptImage2ImageModel(`Use ${name.replaceAll('_', ' ')}.`), true, name);
    for (const tool of ['generate_image', 'edit_image']) {
      assert.equal(getGptImage2ModelOverride(tool, baseline, request), model, `${tool}: ${name}`);
      assert.equal(getGptImage2ModelOverride(tool, model, request), null, `${tool}: ${name}`);
    }
  }
  assert.equal(textRequestedGptImage25Variant('Edit with GPT 2.5 (Sunburst)'), sunburst);
  assert.equal(getGptImage2ModelOverride('edit_image', 'qwen', 'Do not use GPT 2.5 Sunburst for this photo'), null);
  for (const name of ['GPT 2.50 Sunburst', 'GPT Image 2.5.1', 'GPT 2 Sunburst', 'a sunburst with lens flare']) {
    assert.equal(textRequestedGptImage25Variant(name), null, name);
  }
});

test('excluded GPT variants never override another selection', () => {
  for (const model of ['qwen', 'krea-identity-edit']) {
    for (const exclusion of ['instead of', 'rather than', 'not', 'without', 'do not use']) {
      const request = `Use ${model} ${exclusion} GPT 2.5 Sunburst.`;
      assert.equal(textRequestedGptImage25Variant(request), null, request);
      assert.equal(textRequestsGptImage2ImageModel(request), false, request);
      assert.equal(getGptImage2ModelOverride('edit_image', model, request), null, request);
    }
  }
  for (const request of [
    'Use GPT 2.5 Sunburst instead of GPT 2.5 Flare.',
    'Use GPT 2.5 Sunburst, not GPT 2.5 Flare.',
    'Do not use GPT 2.5 Flare; use GPT 2.5 Sunburst.',
    'Not GPT 2.5 Flare but use GPT 2.5 Sunburst.',
    'Use GPT2.5 Sunburst rather than Qwen.',
  ]) {
    assert.equal(textRequestedGptImage25Variant(request), sunburst, request);
    assert.equal(getGptImage2ModelOverride('edit_image', baseline, request), sunburst, request);
  }
  assert.equal(textRequestedGptImage26Variant('Use Sunburst model instead of GPT 2.5 Flare.'), sunburst26);
  assert.equal(textRequestedGptImage25Variant('Use Sunburst model instead of GPT 2.5 Flare.'), null);
  assert.equal(getGptImage2ModelOverride('edit_image', baseline, 'Use Sunburst model instead of GPT 2.5 Flare.'), sunburst26);
});

test('GPT Image 2 ruled out through a verb or model phrase never overrides another selection', () => {
  for (const request of [
    "Use Qwen Image 2512 only, don't switch to GPT Image 2. Create an image of a lighthouse.",
    'Use Qwen Image 2512 only, don’t switch to GPT Image 2. Create an image of a lighthouse.',
    'Generate the image with Qwen Image 2512. Never switch to GPT Image 2.',
    'Please stop using GPT Image 2 and generate the image with Qwen Image 2512.',
    'Qwen Image 2512 only. No third-party models like GPT Image 2. Make the image again.',
    "I don't want GPT Image 2 for this image; keep it on Qwen Image 2512.",
    "Don't let it switch to OpenAI. Create the poster image with Qwen Image 2512.",
    'Use only Qwen Image 2512 and do not switch to any third-party model like GPT Image 2. Make the image.',
    'Never use third-party vendor models like GPT Image 2. Make the image with Qwen Image 2512.',
    "Don't ever use GPT Image 2. Make the image with Qwen Image 2512.",
    "I don't want you to use GPT Image 2. Make the image with Qwen Image 2512.",
    'Can you stop using GPT Image 2 and make the image with Qwen Image 2512?',
    'Would you quit using GPT Image 2 and make the image with Qwen Image 2512',
  ]) {
    assert.equal(textRequestsGptImage2ImageModel(request), false, request);
    assert.equal(getGptImage2ModelOverride('generate_image', 'qwen-2512', request), null, request);
    assert.equal(getGptImage2ModelOverride('edit_image', 'qwen', request), null, request);
  }
});

test('an unrelated word or a clause break keeps a later GPT Image 2 request', () => {
  for (const request of [
    "Don't forget to use GPT Image 2 for this poster image.",
    'Not happy with that one, switch to GPT Image 2 and make the image again.',
    'No, use GPT Image 2 to make the image.',
    'I have no reference photo. Generate the image with GPT Image 2.',
  ]) {
    assert.equal(textRequestsGptImage2ImageModel(request), true, request);
    assert.equal(getGptImage2ModelOverride('generate_image', 'qwen-2512', request), baseline, request);
  }
});

test('suggestions and double negatives before GPT Image 2 stay requests', () => {
  for (const request of [
    'Why not switch to GPT Image 2 for this image?',
    'Try Qwen first, if not switch to GPT Image 2 and make the image.',
    'no go back to gpt image 2 and make the image again',
    "Don't stop using GPT Image 2 for these images.",
    'Why did you stop using GPT Image 2? Make the image with it again.',
    "Why don't you switch to GPT Image 2 for the image?",
    'Use nothing but GPT Image 2 for this image.',
    'Is there any reason not to use GPT Image 2 for the image?',
    "Don't you want to use GPT Image 2 for the image?",
  ]) {
    assert.equal(textRequestsGptImage2ImageModel(request), true, request);
    assert.equal(getGptImage2ModelOverride('generate_image', 'qwen-2512', request), baseline, request);
  }
  assert.equal(getGptImage2ModelOverride('edit_image', 'qwen', "Don't stop using GPT 2.5 Sunburst for these edits."), sunburst);
  assert.equal(getGptImage2ModelOverride('generate_image', 'qwen-2512', 'Why not switch to GPT 2.5 Flare for this image?'), flare);
});

test('2.5 qualities survive, auto is rejected, and baseline gains no 2.5 controls', () => {
  for (const model of [sunburst, flare] as const) {
    for (const quality of ['low', 'medium', 'high', 'xhigh', 'max'] as const) {
      assert.equal(normalizeGptImageQuality(quality, model), quality);
    }
    assert.equal(getGptImageCapabilities(model).supportsTransparency, true);
  }
  // Provider-chosen quality is never accepted, on any GPT Image model.
  for (const model of [baseline, sunburst, flare] as const) assert.equal(normalizeGptImageQuality('auto', model), undefined);
  assert.throws(() => normalizeGptImageQuality('max', baseline), /requires GPT Image 2.5/);
  assert.throws(() => normalizeGptImageQuality('xhigh', baseline), /requires GPT Image 2.5/);
  assert.equal(getGptImageCapabilities(baseline).supportsTransparency, false);
  assert.equal(normalizeGptImageQuality('nonsense'), undefined);
});

test('both executable tool definitions expose all variants and new output controls', () => {
  for (const definition of [generate, edit]) {
    const props = definition.function.parameters.properties as Record<string, any>;
    for (const model of [baseline, sunburst, flare]) assert.ok(props.model.enum.includes(model));
    assert.deepEqual(props.gptImageQuality.enum, ['low', 'medium', 'high', 'xhigh', 'max']);
    assert.ok(props.gptImageBackground.enum.includes('transparent'));
    assert.equal(props.gptImageOutputCompression.minimum, 0);
    assert.equal(props.gptImageOutputCompression.maximum, 100);
  }
});

test('a model switch keeps only the GPT Image options the new model supports', () => {
  const args = {
    model: sunburst,
    gptImageQuality: 'max',
    gptImageBackground: 'transparent',
    gptImageOutputCompression: 0,
    mask_image_url: 'https://example.com/mask.png',
  };
  assert.deepEqual(applyGenerationJobOverridesToArgs(args, { modelKey: flare }), { ...args, model: flare });
  assert.deepEqual(applyGenerationJobOverridesToArgs(args, { modelKey: baseline }), {
    model: baseline,
    gptImageOutputCompression: 0,
    mask_image_url: 'https://example.com/mask.png',
  });
  assert.deepEqual(applyGenerationJobOverridesToArgs(args, { modelKey: 'qwen-lightning' }), { model: 'qwen-lightning' });
});

test('storyboard production defaults to GPT Image 2.6 Sunburst reference stills and Seedance 2.6 at 1080p', () => {
  const storyline = [
    '| Beat | Time | Purpose | Visual/Action | Camera/Motion | Dialogue/VO | Audio/SFX | Transition |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    '| 01 | 0s-10s | Setup | Ivory mug on a wooden table. | Slow push-in. | [no dialogue] | Room tone. | Cut. |',
    '| 02 | 10s-20s | Product | Artist lifts the mug. | Medium portrait. | [no dialogue] | Gentle music. | End. |',
  ].join('\n');
  const plan = buildStoryboardVideoHostedToolSequenceInput({
    storyline,
    userIntentText: 'Create a 20-second vertical storyboard video from these two approved scenes.',
    frameCount: 2,
  });

  assert.equal(plan.image.model, sunburst26);
  assert.equal(plan.video.model, 'seedance2-6');
  assert.deepEqual([plan.video.width, plan.video.height, plan.video.duration], [1080, 1920, 20]);
  assert.equal(plan.input.steps[0]?.arguments.model, sunburst26);
  assert.equal(plan.input.steps[1]?.arguments.videoModel, 'seedance2-6');
  assert.equal(plan.input.steps[1]?.arguments.targetResolution, 1080);
  assert.equal('width' in plan.input.steps[1]!.arguments, false);
  assert.equal('height' in plan.input.steps[1]!.arguments, false);

  const genericSeedance = compileForModel('seedance', plan.storyboardProject, {
    stage: 'scene_clip',
    scene: plan.storyboardProject.scenes[0],
  });
  assert.equal(genericSeedance.args.videoModel, 'seedance2-6');
  assert.equal(genericSeedance.args.targetResolution, 1080);
  assert.equal(genericSeedance.args.duration, 10);

  const explicit25 = compileForModel('seedance2-5', plan.storyboardProject, {
    stage: 'scene_clip',
    scene: plan.storyboardProject.scenes[0],
  });
  assert.equal(explicit25.args.videoModel, 'seedance2-5');
  assert.equal(explicit25.args.targetResolution, 1080);
  assert.equal(explicit25.args.duration, 10);

  const legacySeedance = compileForModel('seedance2', plan.storyboardProject, {
    stage: 'scene_clip',
    scene: { ...plan.storyboardProject.scenes[0], durationSec: 20 },
  });
  assert.equal(legacySeedance.args.videoModel, 'seedance2');
  assert.equal(legacySeedance.args.targetResolution, undefined);
  assert.equal(legacySeedance.args.duration, 15);
});
