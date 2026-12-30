import assert from 'node:assert/strict';
import test from 'node:test';
import {
  generateVideoDefinition,
  animatePhotoDefinition,
  soundToVideoDefinition,
  videoToVideoDefinition,
  extendVideoDefinition,
  replaceVideoSegmentDefinition,
  orbitVideoDefinition,
  danceMontageDefinition,
  changeAngleDefinition,
  MODELS_BY_TOOL,
  getSeedanceReferenceLimits,
} from '../src/tools/index.js';
import { getHostedToolDefinition } from '../src/openai-tools/index.js';
import { planDanceMontageSegments } from '../src/media/danceMontage.js';
import { minimaxH3FramesForDuration } from '../src/media/minimaxH3Keyframes.js';
import { getVideoModelConfig } from '../src/media/videoSettings.js';
import { getSeedanceReferenceAudioMaxDurationSeconds } from '../src/media/audioReference.js';
import { getSeedanceV2VReferenceMaxDurationSeconds } from '../src/media/videoReference.js';
import { modelConsentRequiredPayloadFromError } from '../src/media/modelConsentRequired.js';
import { getModelPromptGuide } from '../src/prompt-guides/index.js';
import { resolveFidelityCapabilities } from '../src/contracts/fidelityCapabilities.js';
import {
  SEEDANCE_VIDEO_MODEL_IDS,
  resolveSeedanceVideoModelId,
  isSeedanceVideoModelId,
  isSeedance25VideoModelId,
  isSeedance26VideoModelId,
  isSeedance26UncensoredVideoModelId,
} from '../src/utils/seedanceModelIds.js';
import {
  SEEDANCE_WORKFLOW_MODELS,
  getBuiltinVideoModelConfig,
  resolveVideoModelAlias,
} from '../src/public-skill-runtime/index.js';
import { validateProjectConfig } from '../src/utils/helpers.js';
import { SEEDANCE_26_MODEL_DESCRIPTION } from '../src/contracts/toolPromptMarkers.js';

const SEEDANCE_26_SELECTORS = [
  'seedance2-6',
  'seedance2-6-flash',
  'seedance2-6-flash-uncensored',
  'seedance2-6-uncensored',
] as const;

const SEEDANCE_26_CANONICAL = [
  'seedance-2-6',
  'seedance-2-6-flash',
  'seedance-2-6-flash-uncensored',
  'seedance-2-6-uncensored',
] as const;

test('Seedance 2.6 family registers canonical IDs and aliases without rewriting variants', () => {
  assert.equal(SEEDANCE_VIDEO_MODEL_IDS.v26, 'seedance-2-6');
  assert.equal(SEEDANCE_VIDEO_MODEL_IDS.v26Uncensored, 'seedance-2-6-uncensored');
  assert.equal(SEEDANCE_VIDEO_MODEL_IDS.v26Flash, 'seedance-2-6-flash');
  assert.equal(SEEDANCE_VIDEO_MODEL_IDS.v26FlashUncensored, 'seedance-2-6-flash-uncensored');

  for (const [selector, canonical] of [
    ['seedance', 'seedance-2-6'],
    ['seedance-t2v', 'seedance-2-6'],
    ['seedance-flash', 'seedance-2-6-flash'],
    ['seedance-flash-uncensored', 'seedance-2-6-flash-uncensored'],
    ['seedance-uncensored', 'seedance-2-6-uncensored'],
    ['seedance-spicy', 'seedance-2-6-uncensored'],
    ['seedance2-6', 'seedance-2-6'],
    ['seedance2-6-t2v', 'seedance-2-6'],
    ['seedance2-6-ia2v', 'seedance-2-6'],
    ['seedance2-6-v2v', 'seedance-2-6'],
    ['seedance2-6-uncensored', 'seedance-2-6-uncensored'],
    ['seedance2-6-uncensored-t2v', 'seedance-2-6-uncensored'],
    ['seedance2-6-uncensored-ia2v', 'seedance-2-6-uncensored'],
    ['seedance2-6-uncensored-v2v', 'seedance-2-6-uncensored'],
    ['seedance2-6-flash', 'seedance-2-6-flash'],
    ['seedance2-6-flash-t2v', 'seedance-2-6-flash'],
    ['seedance2-6-flash-ia2v', 'seedance-2-6-flash'],
    ['seedance2-6-flash-v2v', 'seedance-2-6-flash'],
    ['seedance2-6-flash-uncensored', 'seedance-2-6-flash-uncensored'],
    ['seedance2-6-flash-uncensored-t2v', 'seedance-2-6-flash-uncensored'],
    ['seedance2-6-flash-uncensored-ia2v', 'seedance-2-6-flash-uncensored'],
    ['seedance2-6-flash-uncensored-v2v', 'seedance-2-6-flash-uncensored'],
  ]) {
    assert.equal(resolveSeedanceVideoModelId(selector), canonical, selector);
    assert.equal(resolveVideoModelAlias(selector, 't2v'), canonical, selector);
    assert.equal(isSeedanceVideoModelId(selector), true, selector);
    assert.equal(isSeedance26VideoModelId(selector), true, selector);
    assert.equal(isSeedance25VideoModelId(selector), false, selector);
  }

  assert.equal(isSeedance26UncensoredVideoModelId('seedance-2-6-uncensored'), true);
  assert.equal(isSeedance26UncensoredVideoModelId('seedance-2-6'), false);
  assert.equal(SEEDANCE_WORKFLOW_MODELS.t2v26, 'seedance-2-6');
  assert.equal(SEEDANCE_WORKFLOW_MODELS.t2v26Flash, 'seedance-2-6-flash');
  assert.equal(SEEDANCE_WORKFLOW_MODELS.t2v26FlashUncensored, 'seedance-2-6-flash-uncensored');
  assert.equal(SEEDANCE_WORKFLOW_MODELS.t2v26Uncensored, 'seedance-2-6-uncensored');
});

test('Seedance 2.6 tool definitions, model registry, video settings, and reference limits match spec', () => {
  for (const definition of [
    generateVideoDefinition,
    soundToVideoDefinition,
    videoToVideoDefinition,
    extendVideoDefinition,
    replaceVideoSegmentDefinition,
  ]) {
    const values = definition.function.parameters.properties.videoModel.enum as string[];
    const start = values.indexOf('seedance2-6');
    assert.ok(start >= 0, definition.function.name);
    assert.deepEqual(values.slice(start, start + 4), [...SEEDANCE_26_SELECTORS], definition.function.name);
    // Every tool that offers the 2.6 selectors describes them, including the
    // only-when-requested guard on the Uncensored editions.
    const description = definition.function.parameters.properties.videoModel.description as string;
    assert.ok(description.includes(SEEDANCE_26_MODEL_DESCRIPTION), definition.function.name);
  }
  assert.match(SEEDANCE_26_MODEL_DESCRIPTION, /"seedance2-6-uncensored" \(only when requested; 4103 agreement\)/);
  assert.match(SEEDANCE_26_MODEL_DESCRIPTION, /"seedance2-6-flash-uncensored" \(only when requested; 4103 agreement\)/);
  const animateValues = animatePhotoDefinition.function.parameters.properties.videoModel.enum as string[];
  for (const selector of SEEDANCE_26_SELECTORS) {
    assert.equal(animateValues.includes(selector), false, `animate_photo must exclude ${selector}`);
  }

  for (const tool of ['generate_video', 'sound_to_video', 'video_to_video']) {
    for (const [key, expectedPrefix] of [
      ['seedance2-6', 'Seedance 2.6'],
      ['seedance2-6-flash', 'Seedance 2.6 Flash'],
      ['seedance2-6-flash-uncensored', 'Seedance 2.6 Flash Uncensored'],
      ['seedance2-6-uncensored', 'Seedance 2.6 Uncensored'],
    ]) {
      const option = MODELS_BY_TOOL[tool]?.find(candidate => candidate.key === key);
      assert.ok(option, `${tool} missing ${key}`);
      assert.ok(option.displayName.startsWith(expectedPrefix), `${tool} ${key}: ${option.displayName}`);
    }
  }

  for (const [selector, canonical, maxDimension, limits] of [
    ['seedance2-6', 'seedance-2-6', 4398, { images: 30, videos: 10, audios: 10, assets: 50 }],
    ['seedance2-6-uncensored', 'seedance-2-6-uncensored', 4398, { images: 30, videos: 10, audios: 10, assets: 50 }],
    ['seedance2-6-flash', 'seedance-2-6-flash', 2206, { images: 10, videos: 5, audios: 5, assets: 20 }],
    ['seedance2-6-flash-uncensored', 'seedance-2-6-flash-uncensored', 2206, { images: 10, videos: 5, audios: 5, assets: 20 }],
  ] as const) {
    const config = getVideoModelConfig(selector);
    assert.equal(config.model, canonical);
    assert.equal(config.fps, 24);
    assert.equal(config.minFrames, 97);
    assert.equal(config.maxFrames, 721);
    assert.equal(config.maxDimension, maxDimension);

    const builtin = getBuiltinVideoModelConfig(canonical);
    assert.ok(builtin, canonical);
    assert.equal(builtin.defaultWidth, 1280);
    assert.equal(builtin.defaultHeight, 720);
    assert.equal(builtin.maxDimension, maxDimension);
    assert.equal(builtin.maxFrames, 721);

    assert.deepEqual(getSeedanceReferenceLimits(canonical), limits);
    assert.equal(getSeedanceReferenceAudioMaxDurationSeconds(canonical), 30.2);
    assert.equal(getSeedanceV2VReferenceMaxDurationSeconds(canonical), 30);

    const fidelity = resolveFidelityCapabilities(canonical, 'video');
    assert.equal(fidelity?.family, 'seedance-2.6');
    assert.equal(fidelity?.maxTotal, limits.assets);
    assert.equal(fidelity?.audioNeedsVisual, false);

    assert.doesNotThrow(() =>
      validateProjectConfig({
        type: 'video',
        modelId: canonical,
        positivePrompt: 'A sailboat glides across calm water at sunset.',
        duration: 30,
        fps: 24,
        outputFormat: 'mov',
      }),
    );
  }
});

test('Seedance 2.6 prompt guides and model consent payloads resolve cleanly', () => {
  for (const id of ['seedance-2-6', 'seedance-2-6-uncensored']) {
    const guide = getModelPromptGuide(id, 't2v');
    assert.equal(guide?.family, 'seedance-2.6');
    assert.ok(guide?.rules.some(rule => /720p, 1080p, or 4K/.test(rule)));
  }
  for (const id of ['seedance-2-6-flash', 'seedance-2-6-flash-uncensored']) {
    const guide = getModelPromptGuide(id, 't2v');
    assert.equal(guide?.family, 'seedance-2.6-flash');
    assert.ok(guide?.rules.some(rule => /480p, 720p, or 1080p/.test(rule)));
  }

  for (const [modelId, expectedUrl, expectedFragment] of [
    ['seedance-2-6', 'https://app.sogni.ai/account/model-consents/seedance-2-5', 'Seedance 2.6 requires'],
    ['seedance-2-6-flash', 'https://app.sogni.ai/account/model-consents/seedance-2-5', 'Seedance 2.6 Flash requires'],
    ['seedance-2-6-uncensored', 'https://app.sogni.ai/account/model-consents/seedance-2-6-uncensored', 'Seedance 2.6 Uncensored requires'],
    ['seedance-2-6-flash-uncensored', 'https://app.sogni.ai/account/model-consents/seedance-2-6-flash-uncensored', 'Seedance 2.6 Flash Uncensored requires'],
  ] as const) {
    const payload = modelConsentRequiredPayloadFromError({
      code: 4103,
      consentRequired: { key: 'seedance-2-5-uncensored', version: 2, modelId },
    });
    assert.ok(payload, modelId);
    assert.equal(payload.consentUrl, expectedUrl);
    assert.ok(payload.message.includes(expectedFragment), payload.message);
  }

  for (const id of SEEDANCE_26_CANONICAL) {
    assert.equal(isSeedance26VideoModelId(id), true);
  }
});

test('dance montage planner stays within requested/preset caps and locks MiniMax H3 to the 124+17n frame grid', () => {
  const shortMultiImg = planDanceMontageSegments({ requestedDuration: 8, imageCount: 3, presetMaxDuration: 32 });
  assert.equal(shortMultiImg.segmentCount, 1);
  assert.equal(shortMultiImg.segmentFrames, 192);
  assert.ok(shortMultiImg.duration <= 8);

  const preset11 = planDanceMontageSegments({ requestedDuration: 11, imageCount: 3, presetMaxDuration: 11 });
  assert.equal(preset11.segmentCount, 2);
  assert.equal(preset11.segmentFrames, 124);
  assert.ok(preset11.duration <= 11);

  const manyImgs = planDanceMontageSegments({ requestedDuration: 30, imageCount: 16, presetMaxDuration: 32 });
  assert.equal(manyImgs.segmentCount, 5);
  assert.equal(manyImgs.segmentFrames, 141);
  assert.ok(manyImgs.duration <= 30);

  const singleClipOver15 = planDanceMontageSegments({ requestedDuration: 18, imageCount: 1, presetMaxDuration: 28, singleClip: true });
  assert.equal(singleClipOver15.segmentCount, 2);
  assert.equal(singleClipOver15.segmentFrames, 209);
  assert.ok(singleClipOver15.duration <= 18);

  for (const plan of [shortMultiImg, preset11, manyImgs, singleClipOver15]) {
    assert.equal(minimaxH3FramesForDuration(plan.segmentDuration), plan.segmentFrames);
  }

  const legacyWan = planDanceMontageSegments({ requestedDuration: 18, imageCount: 1, presetMaxDuration: 28, singleClip: true, engine: 'wan' });
  assert.equal(legacyWan.segmentCount, 1);
  assert.equal(legacyWan.duration, 18);
});

test('hosted OpenAI tool manifest reflects modernized defaults and exposes explicit legacy opt-in selectors', () => {
  const genVideo = getHostedToolDefinition('generate_video')!;
  assert.match(genVideo.function.description, /MiniMax H3 FastH3 Turbo is the default/);
  const editImg = getHostedToolDefinition('edit_image')!;
  assert.doesNotMatch(editImg.function.parameters.properties.model.description, /Fast→Qwen Lightning/);
  const orbit = getHostedToolDefinition('orbit_video')!;
  assert.deepEqual(
    orbit.function.parameters.properties.videoModel.enum,
    orbitVideoDefinition.function.parameters.properties.videoModel.enum,
  );
  const dance = getHostedToolDefinition('dance_montage')!;
  assert.deepEqual(
    dance.function.parameters.properties.videoModel.enum,
    danceMontageDefinition.function.parameters.properties.videoModel.enum,
  );
  const angle = getHostedToolDefinition('change_angle')!;
  assert.deepEqual(
    angle.function.parameters.properties.model.enum,
    changeAngleDefinition.function.parameters.properties.model.enum,
  );
});
