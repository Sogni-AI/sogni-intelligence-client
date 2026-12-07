/**
 * HappyWan & HappyWan Prime prompt rules.
 *
 * Canonical source of truth imported by @sogni/creative-agent and published prompt guides.
 */

import { CREATIVE_INTENT_FIDELITY_GUIDANCE } from './shared.js';
import {
  modelPromptGuide,
  type ModelPromptGuide,
  type ModelPromptGuideMode,
  type ModelPromptGuideRegistry,
} from './types.js';

export const HAPPYWAN_REFERENCE_GRAMMAR_GUIDANCE = `REFERENCE GRAMMAR: Name loose media exactly as Image 1, Image 2, Video 1, Video 2, Audio 1, and Audio 2, numbered independently by type and in attachment order. Capitalize the media type and include one space before the number. Do not use square brackets, angle brackets, @-tags, URLs, or asset IDs. Give each named reference an explicit role and state which reference wins if two conflict. Native first_frame and last_frame anchors are not loose Image N references.`;

export const HAPPYWAN_OUTPUT_CONTRACT_GUIDANCE = `OUTPUT CONTRACT: Write one production-ready English video prompt in present tense. Preserve exact user-provided dialogue in double quotes. Describe subject, action, setting, camera, lighting, timing, dialogue, foley, ambience, and music only when relevant. Use compact timecoded beats for multi-shot or longer clips up to 45 seconds. Do not add a negative-prompt section because HappyWan has no negative_prompt request field. Express exclusions positively by stating what is present, what stays true, or how the action ends. Return only the rewritten prompt with no preamble or markdown.`;

export const HAPPYWAN_T2V_GUIDANCE = `HappyWan and HappyWan Prime render 2-45 seconds at fixed 24 fps with optional synchronized native audio, 480p/720p/1080p constant-area output, mp4 or mov export, and optional last-frame JPEG export. Regular human faces are accepted directly without a likeness consent agreement.`;
export const HAPPYWAN_I2V_GUIDANCE = `The supplied first frame fixes the opening composition, subject, wardrobe, environment, and visual style. Describe motion, camera, performance, scene evolution, dialogue, and sound that flow forward from that exact frame. Do not label the native first frame as Image 1.`;
export const HAPPYWAN_FLF2V_GUIDANCE = `The supplied opening and closing frames are hard endpoints. Describe one coherent transition whose action, camera, lighting, and subject state begin at the first frame and converge naturally on the last frame. Do not label either native endpoint as an Image N loose reference.`;
export const HAPPYWAN_R2V_GUIDANCE = `Preserve the useful appearance, motion, voice, sound, and visual style from the attached references (up to 50 images, 10 videos <=45s total, 10 audios <=45s total, 70 total assets). HappyWan does not accept document or webpage references.`;
export const HAPPYWAN_A2V_GUIDANCE = `Make the supplied audio the timing and performance anchor, describe synchronized visible action and camera direction, and identify audio inputs as Audio 1, Audio 2, and so on.`;
export const HAPPYWAN_EDIT_GUIDANCE = `HappyWan video edit mode (referenceTaskType="edit") modifies Video 1 while preserving unchanged composition, motion, timing, and continuity. Describe the target state and exact edits relative to Video 1 (and any accompanying Image N / Audio N references) using adaptive ratio and native clip length.`;
export const HAPPYWAN_EXTEND_GUIDANCE = `HappyWan video extend mode (referenceTaskType="extend") continues seamlessly from the end of Video 1 for the requested 2-45 seconds at 24 fps. Describe what happens next in camera, action, dialogue, and sound while preserving subject identity, lighting, and motion continuity from Video 1.`;

const HAPPYWAN_NOTES: readonly string[] = [
  'Use Image 1, Video 1, and Audio 1 as plain 1-based per-type labels without brackets, angle brackets, or @ prefixes.',
  'Use native first/last-frame anchors through animate_photo; never mix first/last-frame anchors with loose references or referenceTaskType in the same request.',
  'Use generate_video for text or loose references (referenceTaskType="reference"), video_to_video for source-video edits (referenceTaskType="edit"), extend_video for native continuations (referenceTaskType="extend"), and sound_to_video when audio drives timing.',
  'Keep output duration within 2-45 seconds at fixed 24 fps; each reference video or audio clip must be 2-45 seconds and <=45 seconds total per modality (up to 50 images, 10 videos, 10 audios, 70 assets total; no document or webpage references).',
  'Use 480p, 720p, or 1080p and ratios adaptive, 21:9, 16:9, 4:3, 1:1, 3:4, or 9:16; mp4 or mov output and optional returnLastFrame JPEG export are supported.',
  'Describe native dialogue, ambience, foley, and music directly; audio is enabled by default and can be toggled off explicitly. Regular human faces are supported without a likeness agreement.',
  'Translate exclusions into affirmative language because HappyWan has no negative prompt field; keep prompts under 25,000 characters.',
];

function happywanGuide(
  mode: ModelPromptGuideMode,
  title: string,
  modeGuidance: string,
  referenceGrammar: string | null,
): ModelPromptGuide {
  return modelPromptGuide({
    family: 'happywan',
    mode,
    title: `HappyWan ${title}`,
    models: ['happywan', 'happywan-prime'],
    referenceGrammar,
    rules: [
      modeGuidance,
      ...(referenceGrammar ? [referenceGrammar] : []),
      CREATIVE_INTENT_FIDELITY_GUIDANCE,
      HAPPYWAN_OUTPUT_CONTRACT_GUIDANCE,
    ],
    notes: HAPPYWAN_NOTES,
  });
}

export const HAPPYWAN_PROMPT_GUIDES: Pick<ModelPromptGuideRegistry, 'happywan'> = {
  happywan: {
    t2v: happywanGuide('t2v', 'text-to-video', HAPPYWAN_T2V_GUIDANCE, null),
    i2v: happywanGuide('i2v', 'first-frame image-to-video', HAPPYWAN_I2V_GUIDANCE, null),
    flf: happywanGuide('flf', 'first-and-last-frame video', HAPPYWAN_FLF2V_GUIDANCE, null),
    r2v: happywanGuide('r2v', 'multimodal reference-to-video', HAPPYWAN_R2V_GUIDANCE, HAPPYWAN_REFERENCE_GRAMMAR_GUIDANCE),
    a2v: happywanGuide('a2v', 'audio-driven video', HAPPYWAN_A2V_GUIDANCE, HAPPYWAN_REFERENCE_GRAMMAR_GUIDANCE),
    v2v: happywanGuide('v2v', 'video edit', HAPPYWAN_EDIT_GUIDANCE, HAPPYWAN_REFERENCE_GRAMMAR_GUIDANCE),
    extend: happywanGuide('extend', 'video extend', HAPPYWAN_EXTEND_GUIDANCE, HAPPYWAN_REFERENCE_GRAMMAR_GUIDANCE),
  },
};
