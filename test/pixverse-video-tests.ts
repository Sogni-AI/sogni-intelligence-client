import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';
import { dirname, join } from 'node:path';
import { SogniClientWrapper } from '../src/client/SogniClientWrapper.js';
import { resolveFidelityCapabilities } from '../src/contracts/fidelityCapabilities.js';
import { checkFidelityDraft, freezeFidelityRequest } from '../src/contracts/renderFidelity.js';
import { validateAndNormalizeHostedToolArguments } from '../src/contracts/hostedToolValidation.js';
import { resolveGenerationPromptLimits } from '../src/contracts/promptLimits.js';
import { pixverseContentPolicyPayloadFromError } from '../src/media/pixverse.js';
import { textRequiresVendorModelPremiumSpark } from '../src/media/vendorModelPremium.js';
import { calculateVideoDimensions, calculateVideoFrames, getVideoModelConfig, pixverseCanvas } from '../src/media/videoSettings.js';
import { VIDEO_MODEL_ALIASES, classifySkillError, formatModelRef, getBuiltinVideoModelConfig, inferDefaultVideoSteps, resolveVideoModelAlias, resolveVideoSteps } from '../src/public-skill-runtime/index.js';
import { addAsset, createAssetManifest, validateAssetReferences } from '../src/skills/asset_reference_management/index.js';
import { getModelRefFormatResolution } from '../src/skills/asset_reference_management/modelRefRegistry.js';
import { definition as generate } from '../src/tools/definitions/generate-video/definition.js';
import { definition as animate } from '../src/tools/definitions/animate-photo/definition.js';
import { MODELS_BY_TOOL } from '../src/tools/shared/modelRegistry.js';
import { seedanceTerminalPolicyPayloadFromError } from '../src/tools/shared/seedancePolicyErrors.js';
import { happyhorseTerminalGenerationFailurePayloadFromError } from '../src/tools/shared/happyhorsePolicyErrors.js';
import { getVideoDimensionRules, isPixverseVideoModel, validateProjectConfig } from '../src/utils/helpers.js';

const id = 'pixverse-v7';

test('all PixVerse aliases select one step-free model and the same Fusion grammar', () => {
  for (const alias of [id, 'pixverse', 'pixverse-7', 'pixverse7', 'pixversev7', 'pixverse-video']) {
    assert.equal(VIDEO_MODEL_ALIASES[alias], id);
    assert.equal(resolveVideoModelAlias(alias), id);
    assert.equal(isPixverseVideoModel(alias), true);
    assert.equal(getBuiltinVideoModelConfig(alias)?.fps, 24);
    assert.equal(inferDefaultVideoSteps(alias), undefined);
    assert.equal(resolveVideoSteps(alias, { steps: 20 }, null), undefined);
    assert.equal(resolveGenerationPromptLimits(alias)?.prompt.max, 20000);
    const refs = getModelRefFormatResolution(alias);
    assert.equal(refs.fell_back, false);
    for (const type of ['image', 'video', 'audio'] as const) {
      const label = '@' + type[0].toUpperCase() + type.slice(1) + '1 ';
      assert.equal(formatModelRef(alias, 1, type), label);
      assert.equal(refs.format.format(1, type), label);
      assert.deepEqual(refs.format.parse(label), { index: 1, type });
    }
  }
  assert.equal(isPixverseVideoModel('pixverse-v7-uncensored'), false);
  assert.equal(getVideoModelConfig(id).steps, undefined);
  assert.equal(getVideoDimensionRules(id).maxDimension, 2940);
  assert.equal(resolveFidelityCapabilities(id, 'video').maxTotal, 40);
  assert.equal(textRequiresVendorModelPremiumSpark('PixVerse V7 requires Premium Spark'), true);
  const error = { code: 5061, message: 'PixVerse V7 content policy violation' };
  assert.equal(pixverseContentPolicyPayloadFromError(error)?.error, 'pixverse_content_policy');
  assert.equal(pixverseContentPolicyPayloadFromError(error, 'happywan'), null);
  const rejected = Object.assign(new Error('Job cancelled'), { vendorFailureCategory: 'content_policy' });
  assert.equal(classifySkillError(rejected, id).error_type, 'SAFETY_REJECTED');
  assert.equal(classifySkillError(rejected, 'happywan').error_type, 'USER_CANCELLED');
  assert.match(classifySkillError(error).message, /no uncensored PixVerse variant/);
  assert.equal(seedanceTerminalPolicyPayloadFromError(error), null);
  assert.equal(happyhorseTerminalGenerationFailurePayloadFromError(error), null);
});

test('a label in the wrong format is reported once', () => {
  const { manifest } = addAsset(createAssetManifest(), { user_label: 'frame', type: 'image' });
  assert.deepEqual(validateAssetReferences(manifest, 'ltx23', 'Use @Image1 as the keyframe.').dangling,
    [{ token: '@Image1', reason: 'wrong_model_ref_format', expected_model_id: 'ltx23' }]);
  assert.deepEqual(validateAssetReferences(manifest, id, 'Use @Image1 as the keyframe.').dangling, []);
});

test('all 32 PixVerse presets and the 24 fps frame grid are exact', () => {
  const tiers = [480, 720, 1080, 1440];
  const landscape = {
    '21:9': [[992,432], [1470,630], [2240,960], [2940,1260]],
    '16:9': [[854,480], [1280,720], [1920,1080], [2560,1440]],
    '3:2': [[768,512], [1200,800], [1800,1200], [2400,1600]],
    '4:3': [[752,560], [1112,834], [1664,1248], [2240,1680]],
    '1:1': [[640,640], [960,960], [1440,1440], [1920,1920]],
  };
  for (const [ratio, sizes] of Object.entries(landscape)) {
    sizes.forEach(([width, height], i) => {
      assert.deepEqual(calculateVideoDimensions(1280, 720, tiers[i], id, ratio), { width, height });
      assert.equal(pixverseCanvas(width, height).ratio, ratio);
      if (ratio !== '21:9' && ratio !== '1:1') {
        const portrait = ratio.split(':').reverse().join(':');
        assert.deepEqual(calculateVideoDimensions(720, 1280, tiers[i], id, portrait), { width: height, height: width });
      }
    });
  }
  assert.deepEqual(calculateVideoDimensions(900, 900, undefined, id), { width: 960, height: 960 });
  for (const seconds of [3, 5, 10, 60]) assert.equal(calculateVideoFrames(seconds, id), 24 * seconds + 1);
  for (const seconds of [2, 3.5, 61]) assert.throws(() => calculateVideoFrames(seconds, id), /whole seconds/);
});

/** A caller's tool schema that offers PixVerse V7, as sogni-client and the API publish it. */
function offeringPixverse<T extends typeof generate | typeof animate>(tool: T): T {
  const copy = structuredClone(tool);
  const properties = copy.function.parameters.properties as Record<string, { enum?: string[]; maximum?: number }>;
  properties.videoModel.enum!.push(id);
  properties.ratio.enum!.push('3:2', '2:3');
  properties.duration.maximum = 60;
  return copy;
}

test('PixVerse tools reject unsupported arguments even with unknown-field cleanup', () => {
  assert.deepEqual(Object.keys(MODELS_BY_TOOL).filter(name => MODELS_BY_TOOL[name]?.some(m => m.key === id)).sort(),
    ['animate_photo', 'generate_video']);
  for (const tool of [offeringPixverse(generate), offeringPixverse(animate)]) {
    const validate = (args: Record<string, unknown>) => validateAndNormalizeHostedToolArguments(
      [tool], tool.function.name, { prompt: 'Pan slowly.', videoModel: 'pixverse7', ...args }, { stripUnknownProperties: true });
    const good = validate({ duration: 60, ratio: '2:3' });
    assert.ok(good.ok, good.errors.join('; '));
    assert.equal(good.cleaned.videoModel, id);
    assert.equal(validate({ referenceAudioIndices: [-1] }).ok, tool.function.name === 'generate_video');
    assert.equal(validate({ sourceImageIndex: 0 }).ok, tool.function.name === 'animate_photo');
    // The caller's schema decides for other models, so nothing they accept today is refused.
    assert.ok(validate({ videoModel: 'wan3.0-video', ratio: '3:2' }).ok);
    assert.ok(validate({ negativePrompt: 'blur', expandPrompt: true }).ok);
    for (const invalid of [
      { duration: 2 }, { duration: 59.5 }, { fps: 16 }, { seed: 2147483648 },
      { frameRole: 'both' }, { endImageIndex: 0 },
      { referenceTaskType: 'edit' }, { seedanceTaskType: 'extend' }, { outputFormat: 'mov' }, { returnLastFrame: true },
      { ratio: 'adaptive' }, { targetResolution: 2160 }, { prompt: 'a'.repeat(20001) },
      { sourceImageIndex: 0, referenceAudioIndices: [-1] }, { referenceVideoIndices: Array(6).fill(-1) },
    ]) assert.equal(validate(invalid).ok, false, Object.keys(invalid)[0]);
  }
});

test('PixVerse project validation preserves the 2K canvas and enforces Fusion limits', () => {
  const params = { type: 'video' as const, modelId: id, positivePrompt: 'Pan slowly.', width: 2940, height: 1260, numberOfMedia: 1 };
  const refs = (count: number) => Array.from({ length: count }, (_, i) => 'https://example.com/' + i);
  validateProjectConfig({ ...params, duration: 60, seed: 2147483647,
    referenceImageUrls: refs(30), referenceVideoUrls: refs(5), referenceAudioUrls: refs(5) });
  validateProjectConfig({ ...params, seed: 0, referenceAudioUrls: refs(1) });
  for (const extra of [
    { referenceImageUrls: refs(31) }, { referenceAudioUrls: refs(6) }, { referenceVideoUrls: refs(6) },
    { referenceImage: Buffer.from('frame'), referenceAudioUrls: refs(1) }, { positivePrompt: 'x'.repeat(20001) },
  ]) assert.throws(() => validateProjectConfig({ ...params, ...extra }), /PixVerse/);
});

test('PixVerse requests the server accepts keep passing', () => {
  const params = { type: 'video' as const, modelId: id, positivePrompt: 'Pan slowly.', width: 1280, height: 720, numberOfMedia: 1 };
  for (const extra of [
    { negativePrompt: 'blur' }, { promptExtend: true }, { frames: 120 }, { steps: 20 }, { guidance: 1 },
    { width: 1764, height: 1176 }, { width: 640, height: 360 },
  ]) validateProjectConfig({ ...params, ...extra });
});

test('PixVerse submission preserves the opening frame and exact 2K dimensions', async () => {
  const wrapper = new SogniClientWrapper({ username: 'test', password: 'test', autoConnect: false });
  const submitted: Array<Record<string, unknown>> = [];
  Object.assign(wrapper, { connectionState: { isConnected: true }, client: {
    projects: { create(params: Record<string, unknown>) {
      submitted.push(params);
      return Object.assign(new EventEmitter(), { id: 'stub' });
    } },
  } });
  const frame = Buffer.from('original frame');
  const params = { type: 'video' as const, modelId: 'pixverse7', positivePrompt: 'Pan slowly.',
    width: 2940, height: 1260, numberOfMedia: 1, referenceImage: frame, waitForCompletion: false };
  await wrapper.createProject(params);
  const job = submitted[0];
  assert.deepEqual([job.modelId, job.width, job.height, job.duration, job.fps, job.tokenType], [id, 2940, 1260, 5, 24, 'spark']);
  assert.equal(job.referenceImage, frame);
  assert.ok(!('steps' in job));
  await assert.rejects(wrapper.createProject({ ...params, referenceAudioUrls: ['https://example.com/track.mp3'] }), /opening image/);
  assert.equal(submitted.length, 1);
});

test('PixVerse wrapper estimates use 241 frames for ten seconds and round total video input once', async () => {
  const wrapper = new SogniClientWrapper({ username: 'test', password: 'test', autoConnect: false });
  const require = createRequire(import.meta.url);
  const ProjectsApi = require(join(dirname(require.resolve('@sogni-ai/sogni-client')), 'Projects/index.js')).default;
  const requests: URL[] = [];
  const socket = Object.assign(new EventEmitter(), {
    async get(path: string) {
      requests.push(new URL(path, 'https://socket.example'));
      return { quote: { project: {} } };
    },
  });
  const client = Object.assign(new EventEmitter(), { socket, logger: { info() {}, warn() {}, error() {}, debug() {} } });
  Object.assign(wrapper, { connectionState: { isConnected: true }, client: { projects: new ProjectsApi({ client, eip712: {} }) } });
  const params = { modelId: 'pixverse', width: 1280, height: 720 };
  await wrapper.estimateVideoCost(params);
  await wrapper.estimateVideoCost({ ...params, duration: 10 });
  await wrapper.estimateVideoCost({ ...params, duration: 10, referenceVideoCount: 2, referenceVideoDurationSeconds: 6.4 });
  const path = '/api/v1/job-video/estimate/spark/pixverse-v7/1280/720/';
  assert.deepEqual(requests.map(url => url.pathname), [path + '121/24', path + '241/24', path + '241/24']);
  assert.equal(requests[1].searchParams.has('referenceVideoDurationSeconds'), false);
  assert.equal(requests[2].searchParams.get('hasVideoInput'), '1');
  assert.equal(requests[2].searchParams.get('referenceVideoDurationSeconds'), '7');
  for (const invalid of [
    { duration: 10.5 }, { hasVideoInput: true }, { referenceVideoDurationSeconds: 31 },
    { tokenType: 'sogni' as const }, { referenceVideoCount: -1 }, { referenceVideoCount: 1.5, referenceVideoDurationSeconds: 6 },
    { referenceVideoCount: 6, referenceVideoDurationSeconds: 18 }, { referenceVideoCount: 2, referenceVideoDurationSeconds: 5 },
  ]) await assert.rejects(wrapper.estimateVideoCost({ ...params, ...invalid }), /PixVerse/);
  assert.equal(requests.length, 3);
});

test('a PixVerse label still counts when the next word is a number', () => {
  const frozen = freezeFidelityRequest({
    model: id, operation: 'video', source: 'The 2027 edition rolls past.',
    slots: [{ id: 'skate', kind: 'image', role: 'reference' }],
  });
  const unbound = (prompt: string) => checkFidelityDraft(frozen, { prompt }).filter(issue => /never bound/.test(issue.message));
  assert.deepEqual(unbound('@Image1 2027 edition rolls past the storefront.'), []);
  assert.equal(unbound('The 2027 edition rolls past the storefront.').length, 1);
  assert.equal(unbound('@Image12 rolls past the storefront.').length, 1);
});
