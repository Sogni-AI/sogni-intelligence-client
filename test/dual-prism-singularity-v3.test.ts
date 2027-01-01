import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import test from 'node:test';
import {
  SogniClientWrapper,
  getVideoDimensionRules,
  isLooseReferenceVideoModel,
  isMiniMaxH3VideoModel,
} from '../src/index.js';
import {
  MINIMAX_H3_PRISM_MODEL_ID,
  MINIMAX_H3_PRISM_SELECTOR,
  MINIMAX_H3_PRISM_TWO_STAGE_MODEL_ID,
  MINIMAX_H3_PRISM_TWO_STAGE_SELECTOR,
  MINIMAX_H3_SINGULARITY_V3_MODEL_ID,
  MINIMAX_H3_SINGULARITY_V3_SELECTOR,
  MINIMAX_H3_SINGULARITY_V3_TWO_STAGE_MODEL_ID,
  MINIMAX_H3_SINGULARITY_V3_TWO_STAGE_SELECTOR,
  MINIMAX_H3_TWO_STAGE_MODEL_IDS,
  isMinimaxH3AudioGuideModelId,
  isMinimaxH3FilterOffModelId,
  isMinimaxH3KeyframeModelId,
  isMinimaxH3PrismModelId,
  isMinimaxH3SingularityV3ModelId,
  isMinimaxH3TwoStageModelId,
  minimaxH3AudioGuideMode,
  minimaxH3JobFramesForDuration,
  minimaxH3KeyframeWorkflow,
  minimaxH3TwoStageCanvasShortEdge,
  minimaxH3TwoStageDeliveredSize,
} from '../src/media/index.js';
import {
  checkFidelityDraft,
  freezeFidelityRequest,
  resolveFidelityCapabilities,
  resolvePromptLimitFamily,
  validateAndNormalizeHostedToolArguments,
} from '../src/contracts/index.js';
import { inferDefaultVideoSteps } from '../src/public-skill-runtime/index.js';
import { getModelRefFormatResolution } from '../src/skills/asset_reference_management/modelRefRegistry.js';
import {
  MODELS_BY_TOOL,
  animatePhotoDefinition,
  generateVideoDefinition,
  supportsMinimaxH3Keyframes,
} from '../src/tools/index.js';
import {
  isRegisteredLooseReferenceVideoModelId,
  isRegisteredMiniMaxH3VideoModelId,
  resolveRegisteredVideoModelFamily,
} from '../src/utils/videoModelIds.js';

const PRISM_IDS = [
  MINIMAX_H3_PRISM_MODEL_ID,
  MINIMAX_H3_PRISM_SELECTOR,
  MINIMAX_H3_PRISM_TWO_STAGE_MODEL_ID,
  MINIMAX_H3_PRISM_TWO_STAGE_SELECTOR,
] as const;

const SINGULARITY_V3_IDS = [
  MINIMAX_H3_SINGULARITY_V3_MODEL_ID,
  MINIMAX_H3_SINGULARITY_V3_SELECTOR,
  MINIMAX_H3_SINGULARITY_V3_TWO_STAGE_MODEL_ID,
  MINIMAX_H3_SINGULARITY_V3_TWO_STAGE_SELECTOR,
] as const;

const ALL_FILTER_OFF_IDS = [...PRISM_IDS, ...SINGULARITY_V3_IDS] as const;

const EXACT_AUDIO_PROMPT = `subject_definitions:
<Subject 1>: dancer from <Picture 1>.
summary: [reference generation + audio reuse] Reuse the exact song from <Audio 1>.
retention_analysis:
<Audio 1>: fully_copy - keep exact song.
detailed_description: [Shot 1] <Subject 1> dances.
overall_soundscape: Studio ambience.
non_diegetic_music: Directly reuse <Audio 1> unchanged.`;

test('Prism V2 and Singularity V3 constants match exact selector and worker IDs', () => {
  assert.equal(MINIMAX_H3_PRISM_MODEL_ID, 'minimax-h3-prism-int8_r2v');
  assert.equal(MINIMAX_H3_PRISM_SELECTOR, 'minimax-h3-r2v-prism');
  assert.equal(MINIMAX_H3_PRISM_TWO_STAGE_MODEL_ID, 'minimax-h3-prism-int8_r2v_2stage');
  assert.equal(MINIMAX_H3_PRISM_TWO_STAGE_SELECTOR, 'minimax-h3-r2v-prism-2stage');

  assert.equal(MINIMAX_H3_SINGULARITY_V3_MODEL_ID, 'minimax-h3-singularity-v3-int8_r2v');
  assert.equal(MINIMAX_H3_SINGULARITY_V3_SELECTOR, 'minimax-h3-r2v-singularity-v3');
  assert.equal(MINIMAX_H3_SINGULARITY_V3_TWO_STAGE_MODEL_ID, 'minimax-h3-singularity-v3-int8_r2v_2stage');
  assert.equal(MINIMAX_H3_SINGULARITY_V3_TWO_STAGE_SELECTOR, 'minimax-h3-r2v-singularity-v3-2stage');
});

test('isMinimaxH3PrismModelId, isMinimaxH3SingularityV3ModelId, and isMinimaxH3FilterOffModelId normalize spellings cleanly', () => {
  const prismVariants = [
    ...PRISM_IDS,
    'MINIMAX_H3_PRISM_INT8_R2V',
    'minimax_h3_r2v_prism',
    ' minimax-h3-prism-int8-r2v-2stage ',
    'MINIMAX_H3_R2V_PRISM_2STAGE',
  ];
  const singularityVariants = [
    ...SINGULARITY_V3_IDS,
    'MINIMAX_H3_SINGULARITY_V3_INT8_R2V',
    'minimax_h3_r2v_singularity_v3',
    ' minimax-h3-singularity-v3-int8-r2v-2stage ',
    'MINIMAX_H3_R2V_SINGULARITY_V3_2STAGE',
    'minimax-h3-singularity-v3-int8-r2v',
  ];

  for (const id of prismVariants) {
    assert.equal(isMinimaxH3PrismModelId(id), true, `prism true: ${id}`);
    assert.equal(isMinimaxH3SingularityV3ModelId(id), false, `singularity false: ${id}`);
    assert.equal(isMinimaxH3FilterOffModelId(id), true, `filterOff true: ${id}`);
  }
  for (const id of singularityVariants) {
    assert.equal(isMinimaxH3SingularityV3ModelId(id), true, `singularity true: ${id}`);
    assert.equal(isMinimaxH3PrismModelId(id), false, `prism false: ${id}`);
    assert.equal(isMinimaxH3FilterOffModelId(id), true, `filterOff true: ${id}`);
  }
  for (const nonFilterOff of [
    'minimax-h3-r2v',
    'minimax-h3-r2v-balanced',
    'minimax-h3-r2v-balanced-2stage',
    'minimax-h3-ref2va-fp8_r2v_balanced',
    'minimax-h3-fasth3-r2v-turbo',
    'minimax-h3-r2v-singularity',
    'minimax-h3-singularity-v2-int8_r2v',
    'ltx25',
    '',
    null,
    undefined,
  ]) {
    assert.equal(isMinimaxH3PrismModelId(nonFilterOff), false, `prism false: ${String(nonFilterOff)}`);
    assert.equal(isMinimaxH3SingularityV3ModelId(nonFilterOff), false, `singularity false: ${String(nonFilterOff)}`);
    assert.equal(isMinimaxH3FilterOffModelId(nonFilterOff), false, `filterOff false: ${String(nonFilterOff)}`);
  }
});

test('two-stage membership and canvas helpers cover both Prism V2 and Singularity V3', () => {
  const twoStageIds = [
    MINIMAX_H3_PRISM_TWO_STAGE_MODEL_ID,
    MINIMAX_H3_PRISM_TWO_STAGE_SELECTOR,
    MINIMAX_H3_SINGULARITY_V3_TWO_STAGE_MODEL_ID,
    MINIMAX_H3_SINGULARITY_V3_TWO_STAGE_SELECTOR,
  ];
  const oneStageIds = [
    MINIMAX_H3_PRISM_MODEL_ID,
    MINIMAX_H3_PRISM_SELECTOR,
    MINIMAX_H3_SINGULARITY_V3_MODEL_ID,
    MINIMAX_H3_SINGULARITY_V3_SELECTOR,
  ];

  for (const id of twoStageIds) {
    assert.ok(MINIMAX_H3_TWO_STAGE_MODEL_IDS.includes(id), `in MINIMAX_H3_TWO_STAGE_MODEL_IDS: ${id}`);
    assert.equal(isMinimaxH3TwoStageModelId(id), true, `isMinimaxH3TwoStageModelId: ${id}`);
    assert.equal(isMinimaxH3TwoStageModelId(id.replace(/-/g, '_').toUpperCase()), true, `normalized: ${id}`);
  }
  for (const id of oneStageIds) {
    assert.equal(isMinimaxH3TwoStageModelId(id), false, `one-stage must not be 2stage: ${id}`);
  }

  assert.equal(minimaxH3TwoStageCanvasShortEdge(720), 384);
  assert.equal(minimaxH3TwoStageCanvasShortEdge(1080), 544);
  assert.equal(minimaxH3TwoStageCanvasShortEdge(1440), 768);
  assert.equal(minimaxH3TwoStageCanvasShortEdge(undefined), 768);
  assert.deepEqual(minimaxH3TwoStageDeliveredSize(960, 544), { width: 1920, height: 1088 });
  assert.deepEqual(minimaxH3TwoStageDeliveredSize(1344, 768), { width: 2688, height: 1536 });
});

test('Prism V2 and Singularity V3 wire into H3 family, loose references, grid, steps, refs, keyframes, and prompt limits', () => {
  const expectedRules = getVideoDimensionRules('minimax-h3-ref2va-fp8_r2v_balanced');
  for (const id of ALL_FILTER_OFF_IDS) {
    assert.equal(resolveRegisteredVideoModelFamily(id), 'minimax-h3', id);
    assert.equal(isRegisteredMiniMaxH3VideoModelId(id), true, id);
    assert.equal(isMiniMaxH3VideoModel(id), true, id);
    assert.equal(isRegisteredLooseReferenceVideoModelId(id), true, id);
    assert.equal(isLooseReferenceVideoModel(id), true, id);
    assert.deepEqual(getVideoDimensionRules(id), expectedRules, id);

    // Fixed 8-step recipe fallback (same as Balanced R2V / FastH3 Omni).
    assert.equal(inferDefaultVideoSteps(id), 8, `steps: ${id}`);

    // Audio guide is false; frame grid uses nearest H3 124 + 17n counts.
    assert.equal(isMinimaxH3AudioGuideModelId(id), false, id);
    assert.equal(minimaxH3AudioGuideMode(id), null, id);
    assert.equal(minimaxH3JobFramesForDuration(id, 5), 124, id);
    assert.equal(minimaxH3JobFramesForDuration(id, 6), 141, id);
    assert.equal(minimaxH3JobFramesForDuration(id, 15), 362, id);

    // Keyframes are r2v on generate_video only.
    assert.equal(minimaxH3KeyframeWorkflow(id), 'r2v', id);
    assert.equal(isMinimaxH3KeyframeModelId(id), true, id);
    assert.equal(supportsMinimaxH3Keyframes('generate_video', id), true, id);
    assert.equal(supportsMinimaxH3Keyframes('animate_photo', id), false, id);
    assert.equal(supportsMinimaxH3Keyframes('sound_to_video', id), false, id);

    // Model ref registry & prompt limits match MiniMax H3.
    const refResolution = getModelRefFormatResolution(id);
    assert.equal(refResolution.model_id, 'minimax-h3', id);
    assert.equal(refResolution.fell_back, false, id);
    assert.equal(refResolution.format.format(1, 'image'), '<Picture 1>', id);
    assert.equal(refResolution.format.format(1, 'video'), '<Video 1>', id);
    assert.equal(refResolution.format.format(1, 'audio'), '<Audio 1>', id);
    assert.equal(resolvePromptLimitFamily(id), 'minimax-h3', id);
  }
});

test('fidelityCapabilities resolves both Prism V2 and Singularity V3 as MiniMax H3 Ref2VA', () => {
  for (const id of ALL_FILTER_OFF_IDS) {
    const caps = resolveFidelityCapabilities(id, 'video');
    assert.equal(caps.family, 'minimax-h3-ref2va', id);
    assert.equal(caps.displayName, 'MiniMax H3 Ref2VA', id);
    assert.equal(caps.maxTotal, 12, id);
    assert.equal(caps.kinds.image?.max, 9, id);
    assert.equal(caps.kinds.image?.label, '<Picture {n}>', id);
    assert.equal(caps.kinds.video?.max, 3, id);
    assert.equal(caps.kinds.video?.label, '<Video {n}>', id);
    assert.equal(caps.kinds.audio?.max, 3, id);
    assert.equal(caps.kinds.audio?.label, '<Audio {n}>', id);
    assert.equal(caps.maxKeyframes, 8, id);
    assert.equal(caps.soundtracksTakeAudioOrdinals, true, id);
    assert.equal(caps.negativeField, false, id);
    assert.equal(caps.output, 'h3-sections', id);

    const record = freezeFidelityRequest({
      model: id,
      operation: 'video',
      source: 'Keep the dancer, follow the motion clip, and play the standalone audio.',
      slots: [
        { id: 'img-1', kind: 'image', role: 'reference' },
        { id: 'vid-1', kind: 'video', role: 'reference', soundtrack: true },
        { id: 'aud-1', kind: 'audio', role: 'reference' },
        { id: 'kf-1', kind: 'image', role: 'keyframe', atSeconds: 2.5 },
      ],
    });
    assert.deepEqual(record.labels, ['<Picture 1>', '<Video 1>', '<Audio 2>', null], id);
    assert.deepEqual(
      checkFidelityDraft(record, {
        prompt: 'detailed_description: [Shot 1] <Picture 1> dances like <Video 1> over <Audio 2>.',
        finishReason: 'stop',
      }),
      [],
      id,
    );
    const missingLabel = checkFidelityDraft(record, {
      prompt: 'detailed_description: [Shot 1] <Picture 1> dances like <Video 1>.',
      finishReason: 'stop',
    });
    assert.ok(missingLabel.some(issue => issue.class === 'A'), `missing Audio 2 should fail A for ${id}`);
  }
});

test('hostedToolValidation accepts sourceAudioPolicy and keyframes identically on Prism V2 and Singularity V3', () => {
  for (const id of ALL_FILTER_OFF_IDS) {
    const omitted = validateAndNormalizeHostedToolArguments([generateVideoDefinition], 'generate_video', {
      prompt: EXACT_AUDIO_PROMPT,
      videoModel: id,
      referenceVideoIndices: [-1],
    }, { skipEnumProperties: ['videoModel'] });
    assert.equal(omitted.ok, true, `omitted policy should pass for ${id}: ${omitted.errors.join('; ')}`);

    const reuseExact = validateAndNormalizeHostedToolArguments([generateVideoDefinition], 'generate_video', {
      prompt: EXACT_AUDIO_PROMPT,
      videoModel: id,
      referenceVideoIndices: [-1],
      sourceAudioPolicy: 'reuse_exact',
    }, { skipEnumProperties: ['videoModel'] });
    assert.equal(reuseExact.ok, true, `reuse_exact should pass for ${id}: ${reuseExact.errors.join('; ')}`);

    const badReuseExact = validateAndNormalizeHostedToolArguments([generateVideoDefinition], 'generate_video', {
      prompt: 'A dancer turns under warm stage light.',
      videoModel: id,
      referenceVideoIndices: [-1],
      sourceAudioPolicy: 'reuse_exact',
    }, { skipEnumProperties: ['videoModel'] });
    assert.equal(badReuseExact.ok, false, `reuse_exact without markers must fail for ${id}`);
    assert.ok(badReuseExact.errors.some(err => err.includes('sourceAudioPolicy="reuse_exact"')), id);

    const replace = validateAndNormalizeHostedToolArguments([generateVideoDefinition], 'generate_video', {
      prompt: 'A dancer turns under warm stage light.',
      videoModel: id,
      referenceVideoIndices: [-1],
      sourceAudioPolicy: 'replace',
    }, { skipEnumProperties: ['videoModel'] });
    assert.equal(replace.ok, true, `replace should pass for ${id}: ${replace.errors.join('; ')}`);

    const keyframesOk = validateAndNormalizeHostedToolArguments([generateVideoDefinition], 'generate_video', {
      prompt: 'A dancer turns under warm stage light.',
      videoModel: id,
      referenceImageIndices: [-1],
      duration: 6,
      keyframes: [{ imageIndex: -2, atSeconds: 2.5 }],
    }, { skipEnumProperties: ['videoModel'] });
    assert.equal(keyframesOk.ok, true, `keyframes on generate_video should pass for ${id}: ${keyframesOk.errors.join('; ')}`);

    const keyframesWrongTool = validateAndNormalizeHostedToolArguments([animatePhotoDefinition], 'animate_photo', {
      prompt: 'A dancer turns under warm stage light.',
      videoModel: id,
      keyframes: [{ imageIndex: -2, atSeconds: 2.5 }],
    }, { skipEnumProperties: ['videoModel'] });
    assert.equal(keyframesWrongTool.ok, false, `keyframes on animate_photo must fail for ${id}`);
  }
});

test('cost estimation applies H3 duration bounds (up to 362 frames at 24fps) to Prism V2 and Singularity V3 via SDK 5.119.0', async () => {
  const require = createRequire(import.meta.url);
  const ProjectsApi = require(join(dirname(require.resolve('@sogni-ai/sogni-client')), 'Projects/index.js')).default;
  const requests: string[] = [];
  const socket = Object.assign(new EventEmitter(), {
    get: async (path: string) => {
      requests.push(path);
      return { quote: { project: { costInToken: '80', costInSpark: '80', costInUSD: '0.40', costInSogni: '0' } } };
    },
  });
  const client = Object.assign(new EventEmitter(), {
    socket,
    logger: { info() {}, warn() {}, error() {}, debug() {} },
  });
  const wrapper = new SogniClientWrapper({ username: 'test-user', password: 'test-pass', autoConnect: false });
  (wrapper as any).client = { projects: new ProjectsApi({ client, eip712: {} }) };
  (wrapper as any).connectionState = { isConnected: true };

  for (const modelId of [
    MINIMAX_H3_PRISM_MODEL_ID,
    MINIMAX_H3_PRISM_TWO_STAGE_MODEL_ID,
    MINIMAX_H3_SINGULARITY_V3_MODEL_ID,
    MINIMAX_H3_SINGULARITY_V3_TWO_STAGE_MODEL_ID,
  ]) {
    const quote = await wrapper.estimateVideoCost({
      modelId,
      width: 1344,
      height: 768,
      frames: 362,
      fps: 24,
      steps: 8,
      tokenType: 'spark',
    });
    assert.equal(quote.spark, '80', modelId);
    assert.match(requests.at(-1)!, new RegExp(`/${modelId}/1344/768/362/24/8/1`), modelId);
    await wrapper.estimateVideoCost({
      modelId,
      width: 1344,
      height: 768,
      duration: 362 / 24,
      steps: 8,
      tokenType: 'spark',
    });
    // R2V referenceVideo without extendOutput does not trigger extend pricing on Prism or Singularity V3;
    // supplying extendOutput opts into extend pricing (hasVideoInput=1) through SDK 5.119.0.
    await wrapper.estimateVideoCost({
      modelId,
      width: 1344,
      height: 768,
      duration: 6,
      steps: 8,
      tokenType: 'spark',
      referenceVideo: Buffer.from('r2v-ref'),
    });
    assert.equal(new URL(requests.at(-1)!, 'https://socket.example').searchParams.get('hasVideoInput'), null, modelId);
    await wrapper.estimateVideoCost({
      modelId,
      width: 1344,
      height: 768,
      duration: 6,
      steps: 8,
      tokenType: 'spark',
      referenceVideo: Buffer.from('extend-source'),
      extendOutput: 'extended',
    });
    assert.equal(new URL(requests.at(-1)!, 'https://socket.example').searchParams.get('hasVideoInput'), '1', modelId);
    await assert.rejects(
      wrapper.estimateVideoCost({
        modelId,
        width: 1344,
        height: 768,
        duration: 15.1,
        steps: 8,
        tokenType: 'spark',
      }),
      /Duration must be between 1 and 15\.083 seconds/,
      modelId,
    );
  }
});

test('filter-off models remain absent from generic tool enums and model menus', () => {
  const enumValues = (generateVideoDefinition.function.parameters?.properties?.videoModel as { enum?: string[] } | undefined)?.enum ?? [];
  const menuKeys = MODELS_BY_TOOL.generate_video.map(option => option.key);
  for (const id of ALL_FILTER_OFF_IDS) {
    assert.equal(enumValues.includes(id), false, `should not advertise ${id} in generate_video enum`);
    assert.equal(menuKeys.includes(id), false, `should not advertise ${id} in MODELS_BY_TOOL`);
  }
});
