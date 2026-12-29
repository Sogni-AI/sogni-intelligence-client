import assert from 'node:assert/strict';
import test from 'node:test';
import {
  SEED_TTS_ALL_AUDIO_TAGS,
  SEED_TTS_AUDIO_TAGS,
  SEED_TTS_AUDIO_TAG_SET,
  buildSeedAudioEnhanceMessages,
  buildSeedTtsEnhanceMessages,
  sanitizeSeedTtsUnsupportedTags,
  verifySeedTtsWordPreservation,
} from '../src/contracts/seedAudioPrompt.js';
import { getModelPromptGuide, renderModelPromptGuide } from '../src/prompt-guides/index.js';
import { generateAudioDefinition } from '../src/tools/index.js';

test('Seed TTS 3.0 catalog contains exactly 82 unique official HTTP Audio Tags', () => {
  assert.equal(SEED_TTS_AUDIO_TAGS.emotion.length, 31);
  assert.equal(SEED_TTS_AUDIO_TAGS.delivery.length, 23);
  assert.equal(SEED_TTS_AUDIO_TAGS.vocal.length, 28);
  assert.equal(SEED_TTS_ALL_AUDIO_TAGS.length, 82);
  assert.equal(SEED_TTS_AUDIO_TAG_SET.size, 82);
  assert.equal(SEED_TTS_AUDIO_TAG_SET.has('[whispering]'), true);
  assert.equal(SEED_TTS_AUDIO_TAG_SET.has('[whispers]'), false);
  assert.equal(SEED_TTS_AUDIO_TAG_SET.has('[inhales deeply]'), true);
  assert.equal(SEED_TTS_AUDIO_TAG_SET.has('[exhales sharply]'), true);
  assert.equal(SEED_TTS_AUDIO_TAG_SET.has('[laughing hysterically]'), true);
});

test('sanitizeSeedTtsUnsupportedTags keeps valid and pre-existing brackets while stripping newly invented invalid tags', () => {
  const original = 'Keep [existing note] intact. Are you serious? I cannot believe it!';
  const enhanced = '[SURPRISED]Keep [existing note] intact. [over the moon]Are you serious? [whispers][frustrated]I cannot believe it!';
  const sanitized = sanitizeSeedTtsUnsupportedTags(original, enhanced);
  assert.equal(
    sanitized.text,
    '[surprised]Keep [existing note] intact. Are you serious? [frustrated]I cannot believe it!',
  );
  assert.deepEqual(sanitized.insertedTags, ['[surprised]', '[frustrated]']);
  assert.deepEqual(sanitized.droppedTags, ['[over the moon]', '[whispers]']);

  const preservation = verifySeedTtsWordPreservation(original, sanitized.text);
  assert.equal(preservation.preserved, true);
});

test('verifySeedTtsWordPreservation detects altered spoken words', () => {
  const check = verifySeedTtsWordPreservation(
    'Wait. Is the cat flying this thing? Keep that shot.',
    '[surprised]Hold on. Is the cat flying this thing? [chuckles]Keep that shot.',
  );
  assert.equal(check.preserved, false);
});

test('buildSeedTtsEnhanceMessages supports text and ssml modes with untrusted script framing', () => {
  const textMsgs = buildSeedTtsEnhanceMessages({
    script: 'Wait. Is the cat flying this thing? Keep that shot.',
    language: 'es-MX',
    deliveryDirection: 'Dry humor with a friend',
  });
  assert.equal(textMsgs.length, 2);
  assert.equal(textMsgs[0].role, 'system');
  assert.ok(textMsgs[0].content.includes('[whispering]'));
  assert.ok(textMsgs[0].content.includes('[chuckles]'));
  assert.ok(textMsgs[1].content.includes('Target script language/dialect: es-MX'));
  assert.ok(textMsgs[1].content.includes('<script_to_enhance>'));

  const ssmlMsgs = buildSeedTtsEnhanceMessages({
    script: 'Clear to land. Welcome aboard.',
    inputFormat: 'ssml',
  });
  assert.ok(ssmlMsgs[0].content.includes('<speak>'));
  assert.ok(ssmlMsgs[0].content.includes('<break'));
});

test('buildSeedAudioEnhanceMessages adapts context for scene, video, and separate modes', () => {
  const videoMsgs = buildSeedAudioEnhanceMessages({
    prompt: 'Two actors argue in a parking garage',
    mode: 'video',
    hasReferenceVideo: true,
    referenceAudioCount: 2,
    referenceAudioLabels: ['Emma.wav', 'Ryan.wav'],
    targetDurationSeconds: 25,
  });
  assert.ok(videoMsgs[0].content.includes('@Audio 1'));
  assert.ok(videoMsgs[0].content.includes('Never write @Video'));
  assert.ok(videoMsgs[0].content.includes('purely instrumental score with no singing or lyrics'));
  assert.ok(videoMsgs[1].content.includes('@Audio 1 (Emma.wav), @Audio 2 (Ryan.wav)'));
  assert.ok(videoMsgs[1].content.includes('Target audio duration: 25 seconds'));

  const separateMsgs = buildSeedAudioEnhanceMessages({
    prompt: 'Split dialogue, BGM, and rain',
    mode: 'separate',
  });
  assert.ok(separateMsgs[0].content.includes('AUDIO TRACK SEPARATION'));
  assert.ok(separateMsgs[0].content.includes('2,160'));
  assert.ok(!separateMsgs[1].content.includes('@Audio 1'));
});

test('getModelPromptGuide renders agent-ready guides for Seed TTS 3.0 and Seed Audio 1.5', () => {
  const ttsGuide = getModelPromptGuide('seed-tts-3-0');
  assert.ok(ttsGuide);
  const ttsAgent = renderModelPromptGuide(ttsGuide, { audience: 'agent' });
  assert.ok(ttsAgent.includes('## Rules'));
  assert.ok(ttsAgent.includes('[whispering]'));

  const audioGuide = getModelPromptGuide('seed-audio-1-5', 'recast');
  assert.ok(audioGuide);
  assert.equal(audioGuide.mode, 'video');
  const audioAgent = renderModelPromptGuide(audioGuide, { audience: 'agent' });
  assert.ok(audioAgent.includes('## Reference grammar'));
  assert.ok(audioAgent.includes('@Audio 1'));
  assert.ok(audioAgent.includes('never edits video pixels'));
  assert.ok(audioAgent.includes('Seedance 2.6 Edit'));

  assert.match(generateAudioDefinition.function.description, /video frames stay unchanged/i);
  assert.match(generateAudioDefinition.function.description, /Seedance 2\.6 Edit/i);
});
