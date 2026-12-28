/**
 * Seed Audio 1.5 shared contract for Sogni Intelligence surfaces.
 *
 * Covers scene/Foley generation, video translation/dubbing, and audio stem separation.
 * Both Standard (`seed-audio-1-5`) and Uncensored (`seed-audio-1-5-uncensored`) share the same
 * operations, parameters, and Premium Spark rates.
 */

export const SEED_AUDIO_MODEL_IDS = [
  'seed-audio-1-5',
  'seed-audio-1-5-uncensored',
] as const;

export type SeedAudioModelId = (typeof SEED_AUDIO_MODEL_IDS)[number];

export const DEFAULT_SEED_AUDIO_MODEL_ID: SeedAudioModelId = 'seed-audio-1-5';

export const SEED_AUDIO_OPERATIONS = ['generate', 'separate', 'translate'] as const;
export type SeedAudioOperation = (typeof SEED_AUDIO_OPERATIONS)[number];

export const SEED_AUDIO_INCLUDE_VALUES = [
  'video_url',
  'subtitles.srt',
  'subtitles.jsonl',
  'subtitles_source.srt',
  'subtitles_source.jsonl',
] as const;
export type SeedAudioInclude = (typeof SEED_AUDIO_INCLUDE_VALUES)[number];

export const SEED_AUDIO_OUTPUT_FORMATS = ['mp3', 'wav', 'ogg', 'pcm'] as const;
export type SeedAudioOutputFormat = (typeof SEED_AUDIO_OUTPUT_FORMATS)[number];

export const SEED_AUDIO_SAMPLE_RATES = [8000, 16000, 24000, 32000, 44100, 48000] as const;
export type SeedAudioSampleRate = (typeof SEED_AUDIO_SAMPLE_RATES)[number];

export const SEED_AUDIO_MAX_PROMPT_CHARS = 10000;
export const SEED_AUDIO_MAX_BILLED_SECONDS = 360;
/** Separation bills combined output duration across up to 6 tracks (6 * 360s = 2160s). */
export const SEED_AUDIO_MAX_SEPARATION_BILLED_SECONDS = 2160;

export function isSeedAudioModel(modelId: string | null | undefined): modelId is SeedAudioModelId {
  return typeof modelId === 'string' && (SEED_AUDIO_MODEL_IDS as readonly string[]).includes(modelId);
}

export interface SeedAudioRequestValidationInput {
  model?: string;
  operation?: string;
  prompt?: string;
  videoCount?: number;
  audioCount?: number;
  imageCount?: number;
  include?: readonly string[];
  dubbing?: {
    targetLanguage?: string;
    glossaries?: readonly unknown[];
    customSubtitleUrl?: string;
  };
  outputFormat?: string;
  sampleRate?: number;
  maxBilledSeconds?: number;
  speechRate?: number;
  pitchRate?: number;
  loudnessRate?: number;
}

/** Validate a Seed Audio 1.5 request before quoting/dispatching; returns an error message or null. */
export function validateSeedAudioRequest(input: SeedAudioRequestValidationInput): string | null {
  const model = input.model ?? DEFAULT_SEED_AUDIO_MODEL_ID;
  if (!isSeedAudioModel(model)) {
    return `Unknown Seed Audio model: ${model}`;
  }

  const op = (input.operation ?? 'generate') as SeedAudioOperation;
  if (!(SEED_AUDIO_OPERATIONS as readonly string[]).includes(op)) {
    return `Unknown Seed Audio operation: ${String(input.operation)}`;
  }

  const prompt = input.prompt?.trim() ?? '';
  const videoCount = input.videoCount ?? 0;
  const audioCount = input.audioCount ?? 0;
  const imageCount = input.imageCount ?? 0;
  const include = input.include ?? [];

  if (prompt.length > SEED_AUDIO_MAX_PROMPT_CHARS) {
    return `Seed Audio prompt is limited to ${SEED_AUDIO_MAX_PROMPT_CHARS} characters.`;
  }

  if (op === 'generate') {
    if (!prompt) return 'Seed Audio generation requires a prompt describing the scene or soundtrack.';
    if (videoCount > 1) return 'Seed Audio accepts at most 1 reference video.';
    if (audioCount > 6) return 'Seed Audio accepts at most 6 reference audio clips.';
    if (imageCount > 1) return 'Seed Audio accepts at most 1 reference image.';
    if (imageCount > 0 && (videoCount > 0 || audioCount > 0)) {
      return 'Seed Audio image reference cannot be combined with video or audio references.';
    }
    if (include.some((item) => item === 'subtitles_source.srt' || item === 'subtitles_source.jsonl')) {
      return 'Source subtitles are only available with operation="translate".';
    }
  } else if (op === 'separate') {
    if (!prompt) return 'Seed Audio stem separation requires a prompt describing the stems to separate.';
    if (audioCount !== 1 || videoCount > 0 || imageCount > 0) {
      return 'Seed Audio stem separation requires exactly 1 reference audio track and no video or image inputs.';
    }
    if (include.length > 0) {
      return 'Seed Audio stem separation does not accept include deliverables.';
    }
  } else if (op === 'translate') {
    if (prompt) return 'Seed Audio video translation does not take a prompt; omit prompt and set dubbing.targetLanguage.';
    if (videoCount !== 1 || audioCount > 0 || imageCount > 0) {
      return 'Seed Audio video translation requires exactly 1 reference video and no audio or image inputs.';
    }
    if (!input.dubbing?.targetLanguage?.trim()) {
      return 'Seed Audio video translation requires dubbing.targetLanguage.';
    }
    if (input.dubbing.customSubtitleUrl && input.dubbing.glossaries?.length) {
      return 'dubbing.customSubtitleUrl cannot be combined with dubbing.glossaries.';
    }
    if (input.dubbing.customSubtitleUrl && include.some((item) => item.startsWith('subtitles'))) {
      return 'dubbing.customSubtitleUrl cannot be combined with subtitle include deliverables.';
    }
  }

  if (include.includes('video_url') && videoCount === 0) {
    return 'include="video_url" requires a reference video.';
  }

  if (op !== 'generate' && (input.speechRate !== undefined || input.pitchRate !== undefined || input.loudnessRate !== undefined)) {
    return 'speechRate, pitchRate, and loudnessRate are only supported for operation="generate".';
  }

  if (input.outputFormat === 'ogg' && input.sampleRate !== undefined && input.sampleRate !== 48000) {
    return 'Seed Audio ogg output requires sampleRate=48000.';
  }

  const maxBilledSecondsLimit = op === 'separate' ? SEED_AUDIO_MAX_SEPARATION_BILLED_SECONDS : SEED_AUDIO_MAX_BILLED_SECONDS;
  if (input.maxBilledSeconds !== undefined && (!Number.isInteger(input.maxBilledSeconds) || input.maxBilledSeconds < 1 || input.maxBilledSeconds > maxBilledSecondsLimit)) {
    return `maxBilledSeconds must be an integer from 1 to ${maxBilledSecondsLimit}.`;
  }

  return null;
}
