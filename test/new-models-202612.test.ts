import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  GENERATION_TOOLS_MANIFEST,
  getHostedToolDefinition,
  SOGNI_HOSTED_TOOL_NAMES,
} from '../src/openai-tools/index.js';
import {
  MODELS_BY_TOOL,
  generateAudioDefinition,
  generateSpeechDefinition,
  segmentVideoDefinition,
  videoToVideoDefinition,
} from '../src/tools/index.js';
import { validateAndNormalizeHostedToolArguments } from '../src/contracts/hostedToolValidation.js';
import { VIDEO_CONTEXT_TOOL_NAMES } from '../src/contracts/data/gatingPoliciesToolSurface.js';
import {
  isMinimaxH3ControlModelId,
  isSam3VideoSegmentModelId,
  isSeedAudioModel,
  isSeedTtsModel,
  validateSeedAudioRequest,
  validateSpeechRequest,
} from '../src/media/index.js';

test('MiniMax H3 Control is wired on video_to_video and preserves existing models', () => {
  const props = videoToVideoDefinition.function.parameters!.properties as Record<string, { enum?: string[] }>;
  assert.equal(props.videoModel.enum?.at(-1), 'minimax-h3-control');
  assert.ok(props.controlMode.enum?.includes('hed'));
  assert.ok(props.controlMode.enum?.includes('mlsd'));
  assert.ok(MODELS_BY_TOOL.video_to_video.some((m) => m.key === 'minimax-h3-control'));
  assert.equal(isMinimaxH3ControlModelId('minimax-h3-control'), true);
  assert.equal(isMinimaxH3ControlModelId('minimax-h3-ref2va-fp8_v2v_controlnet'), true);

  const badMask = validateAndNormalizeHostedToolArguments(
    [videoToVideoDefinition],
    'video_to_video',
    { prompt: 'restyle', videoModel: 'minimax-h3-control', maskImageIndex: 0, maskVideoIndex: 0 },
  );
  assert.equal(badMask.ok, false);
});

test('Seed TTS 3.0 is opt-in on generate_speech without breaking Qwen3-TTS defaults', () => {
  const props = generateSpeechDefinition.function.parameters!.properties as Record<string, { enum?: string[]; description?: string }>;
  assert.deepEqual(props.model.enum, ['voice', 'clone', 'design', 'seed-tts']);
  assert.ok(props.prompt.description?.includes('[whispering]'), 'generate_speech must cite valid [whispering] tag');
  assert.ok(!props.prompt.description?.includes('[whispers]'), 'generate_speech must not cite invalid [whispers] tag');
  assert.ok(MODELS_BY_TOOL.generate_speech.some((m) => m.key === 'seed-tts'));
  assert.equal(isSeedTtsModel('seed-tts-3-0'), true);
  assert.equal(validateSpeechRequest({ mode: 'seed-tts', script: 'Hello world', voice: 'multi_female_stokie_v3_uranus_bigtts' }), null);
  assert.notEqual(
    validateSpeechRequest({ mode: 'seed-tts', script: 'Hello', voice: 'v1', privateVoiceId: 'uuid-1' }),
    null,
  );
});

test('SAM 3.1 Video (segment_video) is Tier 3 video-context and validates selection styles', () => {
  assert.ok(VIDEO_CONTEXT_TOOL_NAMES.includes('segment_video'));
  assert.ok(SOGNI_HOSTED_TOOL_NAMES.includes('segment_video'));
  assert.equal(isSam3VideoSegmentModelId('sam3_video_segment_fp16'), true);
  const ok = validateAndNormalizeHostedToolArguments([segmentVideoDefinition], 'segment_video', { text: 'the red car' });
  assert.equal(ok.ok, true);
  const missing = validateAndNormalizeHostedToolArguments([segmentVideoDefinition], 'segment_video', {});
  assert.equal(missing.ok, false);
});

test('Seed Audio 1.5 (generate_audio) stays opt-in off default hosted Tier-1 manifest and validates operations', () => {
  assert.equal(GENERATION_TOOLS_MANIFEST.tools.some((t) => t.function.name === 'generate_audio'), false);
  assert.equal(getHostedToolDefinition('generate_audio')?.function.name, 'generate_audio');
  assert.equal(isSeedAudioModel('seed-audio-1-5'), true);
  assert.equal(isSeedAudioModel('seed-audio-1-5-uncensored'), true);
  assert.equal(validateSeedAudioRequest({ operation: 'generate', prompt: 'Rain on cobblestones' }), null);
  assert.equal(validateSeedAudioRequest({ operation: 'generate', prompt: 'Rain', maxBilledSeconds: 360 }), null);
  assert.notEqual(validateSeedAudioRequest({ operation: 'generate', prompt: 'Rain', maxBilledSeconds: 361 }), null);
  assert.equal(validateSeedAudioRequest({ operation: 'separate', prompt: 'Track 1: vocals; Track 2: BGM', audioCount: 1, maxBilledSeconds: 2160 }), null);
  assert.notEqual(validateSeedAudioRequest({ operation: 'separate', prompt: 'Track 1: vocals', audioCount: 1, maxBilledSeconds: 2161 }), null);
  assert.equal(validateSeedAudioRequest({ operation: 'translate', videoCount: 1, dubbing: { targetLanguage: 'es' } }), null);
  assert.notEqual(validateSeedAudioRequest({ operation: 'separate', prompt: 'vocals', audioCount: 0 }), null);
  const ok = validateAndNormalizeHostedToolArguments([generateAudioDefinition], 'generate_audio', { operation: 'generate', prompt: 'Ocean waves' });
  assert.equal(ok.ok, true);
});
