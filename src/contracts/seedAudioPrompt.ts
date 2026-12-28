import {
  SEED_TTS_ALL_AUDIO_TAGS,
  SEED_TTS_AUDIO_TAGS,
  SEED_TTS_AUDIO_TAG_SET,
  SEED_TTS_DELIVERY_TAGS,
  SEED_TTS_EMOTION_TAGS,
  SEED_TTS_PROMPT_GUIDES,
  SEED_TTS_VOCAL_TAGS,
  type SeedTtsAudioTag,
  type SeedTtsDeliveryTag,
  type SeedTtsEmotionTag,
  type SeedTtsVocalTag,
} from '../prompt-guides/seedTts.js';
import { SEED_AUDIO_PROMPT_GUIDES } from '../prompt-guides/seedAudio.js';
import { renderModelPromptGuide } from '../prompt-guides/registry.js';
import { SOGNI_ADULT_REQUESTER_DIRECTIVE } from './adultRequesterDirective.js';

export {
  SEED_TTS_ALL_AUDIO_TAGS,
  SEED_TTS_AUDIO_TAGS,
  SEED_TTS_AUDIO_TAG_SET,
  SEED_TTS_DELIVERY_TAGS,
  SEED_TTS_EMOTION_TAGS,
  SEED_TTS_VOCAL_TAGS,
  type SeedTtsAudioTag,
  type SeedTtsDeliveryTag,
  type SeedTtsEmotionTag,
  type SeedTtsVocalTag,
};

export const SEED_TTS_ENHANCE_MAX_TOKENS = 4096;
export const SEED_AUDIO_ENHANCE_MAX_TOKENS = 4096;

export interface SeedPromptMessage {
  role: 'system' | 'user';
  content: string;
}

export interface SeedTtsEnhanceInput {
  /** The script text to annotate with inline Audio Tags or SSML pause/prosody markup. */
  script: string;
  /** Target Seed TTS 3.0 input mode: 'text' (82 Audio Tags, default) or 'ssml'. */
  inputFormat?: 'text' | 'ssml';
  /** Optional scene-wide acting direction already set in voiceDescription. */
  deliveryDirection?: string;
  /** Optional target language/dialect code (e.g. 'en', 'es-MX', 'auto'). */
  language?: string;
  /** Optional additional user instructions on how to annotate the performance. */
  enhancementNotes?: string;
  /** When false, allows lawful adult creative content without softening the script. */
  safeContentFilter?: boolean;
}

export type SeedAudioEnhanceMode = 'scene' | 'video' | 'separate';

export interface SeedAudioEnhanceInput {
  /** Draft prompt, rough idea, visual storyboard, or separation request. */
  prompt: string;
  /** Workflow mode: 'scene' (text/ref audio/image), 'video' (video-to-audio/recast), or 'separate'. */
  mode?: SeedAudioEnhanceMode;
  /** Number of attached reference voice clips (mapped to @Audio 1 .. @Audio N). */
  referenceAudioCount?: number;
  /** Optional human-readable names/roles for attached reference audio clips in attachment order. */
  referenceAudioLabels?: readonly string[];
  /** True when a reference video is attached (model reads frames automatically; never write @Video). */
  hasReferenceVideo?: boolean;
  /** True when a standalone reference image is attached (voice timbre match only). */
  hasReferenceImage?: boolean;
  /** Optional requested target duration in seconds. */
  targetDurationSeconds?: number;
  /** Optional additional notes or revision instructions. */
  enhancementNotes?: string;
  /** When false, preserves mature/adult creative themes without softening. */
  safeContentFilter?: boolean;
}

export interface SeedTtsSanitizeResult {
  text: string;
  insertedTags: string[];
  droppedTags: string[];
}

export interface SeedTtsPreservationCheck {
  preserved: boolean;
  originalNormalized: string;
  strippedEnhancedNormalized: string;
}

/**
 * Scan every well-formed `[...]` bracket token in `text` in strict O(n) linear time
 * with zero regex backtracking or lookbehind.
 */
function scanBracketTokens(text: string): Array<{ start: number; end: number; raw: string }> {
  const tokens: Array<{ start: number; end: number; raw: string }> = [];
  let i = 0;
  const len = text.length;
  while (i < len) {
    const open = text.indexOf('[', i);
    if (open === -1) break;
    const close = text.indexOf(']', open + 1);
    if (close === -1) break;
    // If another '[' appears before ']', restart scanning from that inner '['.
    const nestedOpen = text.indexOf('[', open + 1);
    if (nestedOpen !== -1 && nestedOpen < close) {
      i = nestedOpen;
      continue;
    }
    tokens.push({ start: open, end: close + 1, raw: text.slice(open, close + 1) });
    i = close + 1;
  }
  return tokens;
}

function countOriginalBracketTokens(original: string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const token of scanBracketTokens(original)) {
    counts.set(token.raw, (counts.get(token.raw) ?? 0) + 1);
  }
  return counts;
}

/**
 * Validate and sanitize newly inserted square-bracket tags in an enhanced Seed TTS 3.0 script.
 *
 * - Any bracketed token that was ALREADY present in `original` is preserved verbatim (multiset-counted).
 * - Any newly inserted `[tag]` matching one of the 82 official HTTP tags (case-insensitively) is kept
 *   in its exact canonical lowercase form.
 * - Any newly inserted `[tag]` NOT in the 82-tag HTTP whitelist is stripped cleanly and reported in
 *   `droppedTags` so unvalidated tags are never spoken aloud or silently broken.
 */
export function sanitizeSeedTtsUnsupportedTags(
  original: string,
  enhanced: string,
): SeedTtsSanitizeResult {
  const remainingOriginal = countOriginalBracketTokens(original);
  const tokens = scanBracketTokens(enhanced);
  if (tokens.length === 0) {
    return { text: enhanced, insertedTags: [], droppedTags: [] };
  }

  const insertedTags: string[] = [];
  const droppedTags: string[] = [];
  const parts: string[] = [];
  let cursor = 0;

  for (const token of tokens) {
    parts.push(enhanced.slice(cursor, token.start));
    const existingCount = remainingOriginal.get(token.raw) ?? 0;
    if (existingCount > 0) {
      remainingOriginal.set(token.raw, existingCount - 1);
      parts.push(token.raw);
    } else {
      const canonical = token.raw.toLowerCase();
      if (SEED_TTS_AUDIO_TAG_SET.has(canonical)) {
        insertedTags.push(canonical);
        parts.push(canonical);
      } else {
        droppedTags.push(token.raw);
      }
    }
    cursor = token.end;
  }
  parts.push(enhanced.slice(cursor));

  return {
    text: parts.join(''),
    insertedTags,
    droppedTags,
  };
}

function normalizeSpokenChars(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (ch !== ' ' && ch !== '\t' && ch !== '\n' && ch !== '\r') {
      out += ch;
    }
  }
  return out;
}

/**
 * Strip only newly inserted official Seed TTS Audio Tags from `enhanced` (leaving pre-existing
 * bracketed tokens from `original` intact) and verify the remaining non-whitespace characters
 * match `original`.
 */
export function verifySeedTtsWordPreservation(
  original: string,
  enhanced: string,
): SeedTtsPreservationCheck {
  const remainingOriginal = countOriginalBracketTokens(original);
  const tokens = scanBracketTokens(enhanced);
  const strippedParts: string[] = [];
  let cursor = 0;
  for (const token of tokens) {
    strippedParts.push(enhanced.slice(cursor, token.start));
    const existingCount = remainingOriginal.get(token.raw) ?? 0;
    if (existingCount > 0) {
      remainingOriginal.set(token.raw, existingCount - 1);
      strippedParts.push(token.raw);
    } else if (!SEED_TTS_AUDIO_TAG_SET.has(token.raw.toLowerCase())) {
      strippedParts.push(token.raw);
    }
    cursor = token.end;
  }
  strippedParts.push(enhanced.slice(cursor));

  const originalNormalized = normalizeSpokenChars(original);
  const strippedEnhancedNormalized = normalizeSpokenChars(strippedParts.join(''));
  return {
    preserved: originalNormalized === strippedEnhancedNormalized,
    originalNormalized,
    strippedEnhancedNormalized,
  };
}

/**
 * Build system + user messages to enhance a Seed TTS 3.0 script with official
 * English Audio Tags (text mode) or SSML timed pauses (ssml mode).
 */
export function buildSeedTtsEnhanceMessages(input: SeedTtsEnhanceInput): SeedPromptMessage[] {
  const mode = input.inputFormat === 'ssml' ? 'ssml' : 'text';
  const guide = SEED_TTS_PROMPT_GUIDES['seed-tts-3'][mode]!;
  const rulesBlock = renderModelPromptGuide(guide, { audience: 'shaper' });

  const systemParts = [
    mode === 'ssml'
      ? 'You are an expert speech director for ByteDance Seed TTS 3.0 SSML synthesis.'
      : 'You are an expert speech director for ByteDance Seed TTS 3.0 expressive speech synthesis.',
    rulesBlock,
    mode === 'ssml'
      ? 'OUTPUT FORMAT: Return ONLY the complete <speak>...</speak> SSML document with no markdown code fences, commentary, or explanations.'
      : 'OUTPUT FORMAT: Return ONLY the complete enhanced script with exact lowercase English square-bracketed Audio Tags inserted directly into the original text. Do not return markdown code fences, JSON, commentary, or explanations. Leave neutral segments untagged when no expressive shift is supported.',
    ...(input.safeContentFilter === false ? [SOGNI_ADULT_REQUESTER_DIRECTIVE] : []),
  ];

  const contextLines: string[] = [];
  if (input.language && input.language.trim() && input.language.trim() !== 'auto') {
    contextLines.push(`Target script language/dialect: ${input.language.trim()} (still use ONLY English Audio Tags).`);
  }
  if (input.deliveryDirection && input.deliveryDirection.trim()) {
    contextLines.push(`Scene-wide delivery direction already set in voiceDescription: ${input.deliveryDirection.trim()}`);
  }
  if (input.enhancementNotes && input.enhancementNotes.trim()) {
    contextLines.push(`Additional artist annotation notes: ${input.enhancementNotes.trim()}`);
  }

  const userParts = [
    ...contextLines,
    mode === 'ssml'
      ? 'Convert the script inside <script_to_enhance> into clean Seed TTS 3.0 SSML with natural <break time="..."/> pauses while keeping every spoken word verbatim:'
      : 'Annotate the script inside <script_to_enhance> with appropriate official Seed TTS 3.0 English Audio Tags while keeping every original word and character verbatim:',
    `<script_to_enhance>\n${input.script}\n</script_to_enhance>`,
  ];

  return [
    { role: 'system', content: systemParts.join('\n\n') },
    { role: 'user', content: userParts.join('\n\n') },
  ];
}

/**
 * Build system + user messages to expand or optimize a Seed Audio 1.5 prompt
 * for scene generation, video scoring/recasting, or stem separation.
 */
export function buildSeedAudioEnhanceMessages(input: SeedAudioEnhanceInput): SeedPromptMessage[] {
  const mode: SeedAudioEnhanceMode =
    input.mode === 'video' || input.mode === 'separate' ? input.mode : 'scene';
  const guide = SEED_AUDIO_PROMPT_GUIDES['seed-audio-1.5'][mode]!;
  const rulesBlock = renderModelPromptGuide(guide, { audience: 'shaper' });

  const roleLine =
    mode === 'separate'
      ? 'You are an expert audio post-production prompt engineer for ByteDance Seed Audio 1.5 stem separation.'
      : mode === 'video'
        ? 'You are an expert film sound designer and dialogue director writing a production prompt for ByteDance Seed Audio 1.5 video scoring and voice recasting.'
        : 'You are an expert audio drama and sound-design prompt engineer for ByteDance Seed Audio 1.5.';

  const systemParts = [
    roleLine,
    rulesBlock,
    'OUTPUT FORMAT: Return ONLY one standalone, ready-to-run Seed Audio 1.5 prompt in the artist\'s language (preserving every dialogue segment\'s original language). Output no preamble, markdown code fences, analysis, alternatives, placeholders, or follow-up questions. Keep within 10,000 characters.',
    ...(input.safeContentFilter === false ? [SOGNI_ADULT_REQUESTER_DIRECTIVE] : []),
  ];

  const contextLines: string[] = [];
  if (mode === 'separate') {
    contextLines.push('Task: Audio track separation (extract clean positive stems from one source mix).');
  } else if (mode === 'video' || input.hasReferenceVideo) {
    contextLines.push(
      'Attached reference video: YES (Seed Audio 1.5 reads the video frames automatically; do NOT write @Video in the prompt).',
    );
  } else if (input.hasReferenceImage) {
    contextLines.push(
      'Attached reference image: YES (matches a single speaker voice timbre from the character image; cannot be combined with audio/video references).',
    );
  } else {
    contextLines.push('Task: Text-to-audio scene generation.');
  }

  const audioCount = Math.max(0, Math.min(6, Math.floor(input.referenceAudioCount ?? 0)));
  if (mode !== 'separate' && audioCount > 0) {
    const labels = Array.from({ length: audioCount }, (_, index) => {
      const custom = input.referenceAudioLabels?.[index]?.trim();
      return custom ? `@Audio ${index + 1} (${custom})` : `@Audio ${index + 1}`;
    });
    contextLines.push(
      `Attached reference voice clips (${audioCount}): ${labels.join(', ')}. Bind speakers using these exact @Audio N tags without guessing inherent vocal traits that could override the reference timbre.`,
    );
  } else if (mode !== 'separate') {
    contextLines.push('Attached reference voice clips: none (do NOT invent @Audio N tags).');
  }

  if (typeof input.targetDurationSeconds === 'number' && Number.isFinite(input.targetDurationSeconds) && input.targetDurationSeconds > 0) {
    contextLines.push(`Target audio duration: ${Math.round(input.targetDurationSeconds)} seconds.`);
  }
  if (input.enhancementNotes && input.enhancementNotes.trim()) {
    contextLines.push(`Additional artist notes: ${input.enhancementNotes.trim()}`);
  }

  const userParts = [
    ...contextLines,
    'Optimize the draft inside <prompt_to_enhance> into a complete, production-ready Seed Audio 1.5 prompt:',
    `<prompt_to_enhance>\n${input.prompt}\n</prompt_to_enhance>`,
  ];

  return [
    { role: 'system', content: systemParts.join('\n\n') },
    { role: 'user', content: userParts.join('\n\n') },
  ];
}
