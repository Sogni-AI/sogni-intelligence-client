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

export const HAPPYWAN_REFERENCE_GRAMMAR_GUIDANCE = `REFERENCE GRAMMAR: Name loose media exactly as Image 1, Image 2, Video 1, Video 2, Audio 1, and Audio 2, numbered independently by type and in attachment order. Capitalize the media type and include one space before the number. Do not use square brackets, angle brackets, @-tags, URLs, or asset IDs. Give each named reference an explicit role (character, outfit, environment, untextured 3D model, storyboard grid, motion, voice, or soundtrack) and state which reference wins if two conflict. Native first_frame and last_frame anchors are not loose Image N references.`;

export const HAPPYWAN_OUTPUT_CONTRACT_GUIDANCE = `OUTPUT CONTRACT: Write one production-ready video prompt in present tense. Preserve exact user-provided dialogue in double quotes across any of HappyWan's 30+ supported languages and dialects, and quote exact visible on-screen text verbatim. For multi-shot or long clips up to 45 seconds, structure the prompt with compact Characters:, Look:, Sound:, and consecutive timestamped beats covering the full clip (for example 0-7s:, 7-14s:, ..., 37-45s:) and include "Use hard cuts only between shots" when clean cuts are intended. Do not add a negative-prompt section because HappyWan has no negative_prompt request field. Express exclusions positively by stating what is present, what stays true, or how the action ends. Return only the rewritten prompt with no preamble or markdown.`;

export const HAPPYWAN_T2V_GUIDANCE = `HappyWan, HappyWan Prime, HappyWan Uncensored, and HappyWan Prime Uncensored render 2-45 seconds at fixed 24 fps with optional synchronized native audio in 30+ languages and dialects, accurate on-screen text rendering, 480p/720p/1080p constant-area output, mp4 or mov export, and optional last-frame JPEG export. Regular human faces are accepted directly without a likeness consent agreement. Note: seed is not deterministic on HappyWan (and omitted on uncensored variants), so rely on explicit visual/action detail or reference assets rather than seed replay for continuity.`;
export const HAPPYWAN_I2V_GUIDANCE = `HappyWan supports first-frame-only, last-frame-only, or first-and-last-frame anchors. When a first frame is supplied, it fixes the opening composition, subject, wardrobe, environment, and visual style; flow forward from it. When only a last frame is supplied, build cleanly toward that exact final composition and subject state. Do not label native frame anchors as Image 1.`;
export const HAPPYWAN_FLF2V_GUIDANCE = `The supplied opening and closing frames are hard endpoints. Describe one coherent transition whose action, camera, lighting, and subject state begin at the first frame and converge naturally on the last frame. Do not label either native endpoint as an Image N loose reference.`;
export const HAPPYWAN_R2V_GUIDANCE = `Preserve the useful appearance, motion, voice, sound, and visual style from the attached references (up to 50 images including untextured 3D models and storyboard grids, 10 videos <=45s total, 10 audios <=45s total, 70 total assets). HappyWan does not accept document or webpage references.`;
export const HAPPYWAN_A2V_GUIDANCE = `Make the supplied audio the timing and performance anchor, describe synchronized visible action and camera direction, and identify audio inputs as Audio 1, Audio 2, and so on.`;
export const HAPPYWAN_EDIT_GUIDANCE = `HappyWan video edit mode (referenceTaskType="edit") modifies Video 1 while preserving unchanged composition, motion, timing, and continuity. Describe the target state and exact edits relative to Video 1 (and any accompanying Image N / Audio N references) using adaptive ratio and native clip length.`;
export const HAPPYWAN_EXTEND_GUIDANCE = `HappyWan video extend mode (referenceTaskType="extend") supports forward continuation after the end of Video 1, backward prequel extension before the start of Video 1, or bidirectional extension around Video 1 for the requested 2-45 seconds at 24 fps. State the extension direction explicitly and describe camera, action, dialogue, and sound while preserving subject identity, lighting, and motion continuity from Video 1.`;

const HAPPYWAN_NOTES: readonly string[] = [
  'Use Image 1, Video 1, and Audio 1 as plain 1-based per-type labels without brackets, angle brackets, or @ prefixes; untextured 3D models and storyboard grids work as Image N loose references.',
  'Use native first-frame, last-frame-only, or first+last-frame anchors through animate_photo; never mix frame anchors with loose references or referenceTaskType in the same request.',
  'Use generate_video for text or loose references (referenceTaskType="reference"), video_to_video for source-video edits (referenceTaskType="edit"), extend_video for forward, backward, or bidirectional continuations (referenceTaskType="extend"), and sound_to_video when audio drives timing.',
  'For multi-shot or longer clips up to 45s, use Characters:, Look:, Sound:, consecutive timestamped beats (0-7s:, 7-14s:, ..., 37-45s:), and "Use hard cuts only between shots" when clean cuts are intended.',
  'Keep output duration within 2-45 seconds at fixed 24 fps; each reference video or audio clip must be 2-45 seconds and <=45 seconds total per modality (up to 50 images, 10 videos, 10 audios, 70 assets total; no document or webpage references).',
  'Use 480p, 720p, or 1080p and ratios adaptive, 21:9, 16:9, 4:3, 1:1, 3:4, or 9:16; mp4 or mov output and optional returnLastFrame JPEG export are supported. Seed is not deterministic on HappyWan.',
  'Describe native dialogue (30+ languages and dialects), exact on-screen text, ambience, foley, and music directly; audio is enabled by default and can be toggled off explicitly. Regular human faces are supported without a likeness agreement.',
  'Standard happywan and happywan-prime use content moderation (explicit nudity and NSFW prompts are refused, unlike regular human faces which are allowed). For mature or explicit material, or after a HappyWan content-policy refusal (when Safe Mode / Sensitive Content Filter permits uncensored models), recommend HappyWan Uncensored (happywan-uncensored) or HappyWan Prime Uncensored (happywan-prime-uncensored) first so 45s / 21:9 / edit / extend / multimodal capabilities are preserved, followed by Wan 3 Uncensored (wan3.0-spicy-video). Never swap uncensored selectors in for happywan or happywan-prime unless requested.',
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
    models: ['happywan', 'happywan-prime', 'happywan-uncensored', 'happywan-prime-uncensored'],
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
