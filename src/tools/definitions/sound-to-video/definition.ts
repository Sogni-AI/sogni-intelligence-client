/**
 * Tool definition for sound_to_video.
 * Based on workflow_sound_to_video.mjs — audio-driven video generation.
 */

import type { ToolDefinition } from '../types.js';
import {
  H3_VIDEO_LORA_CATALOG_REFERENCE,
  H3_VIDEO_LORA_STRENGTHS_GUIDANCE,
  LORA_STACKING_GUIDANCE,
  h3LoraModelSentence,
} from '../../shared/loraGuidance.js';
import {
  LITERAL_SEEDANCE_PROMPT_OVERRIDE,
  MINIMAX_H3_AUDIO_GUIDE_AUDIO_START_DESCRIPTION,
  MINIMAX_H3_AUDIO_GUIDE_DURATION_DESCRIPTION,
  MINIMAX_H3_AUDIO_GUIDE_END_IMAGE_INDEX_DESCRIPTION,
  MINIMAX_H3_AUDIO_GUIDE_GENERATE_AUDIO_DESCRIPTION,
  MINIMAX_H3_AUDIO_GUIDE_NEGATIVE_PROMPT_DESCRIPTION,
  MINIMAX_H3_AUDIO_GUIDE_PROMPT_DESCRIPTION,
  MINIMAX_H3_AUDIO_GUIDE_SOUND_TO_VIDEO_FUNCTION_DESCRIPTION,
  MINIMAX_H3_AUDIO_GUIDE_SOUND_TO_VIDEO_MODEL_DESCRIPTION,
  MINIMAX_H3_AUDIO_GUIDE_SOURCE_IMAGE_INDEX_DESCRIPTION,
  MINIMAX_H3_KEYFRAME_AT_SECONDS_DESCRIPTION,
  MINIMAX_H3_KEYFRAME_IMAGE_INDEX_DESCRIPTION,
  MINIMAX_H3_KEYFRAMES_GUIDANCE,
  MINIMAX_H3_KEYFRAMES_SOUND_TO_VIDEO_DESCRIPTION,
  SEEDANCE_25_UNCENSORED_MODEL_DESCRIPTION,
  SEEDANCE_MINI_UNCENSORED_MODEL_DESCRIPTION,
  SEEDANCE_26_MODEL_DESCRIPTION,
  SEEDANCE_EXPAND_PROMPT_DESCRIPTION,
  SEEDANCE_TOOL_AUDIO_REFERENCE_GUIDANCE,
} from '../../../contracts/toolPromptMarkers.js';
import { ASPECT_RATIO_DESCRIPTION } from '../../../media/index.js';
import { MINIMAX_H3_MAX_KEYFRAMES } from '../../../media/minimaxH3Keyframes.js';
import { VIDEO_PROMPT_LENGTH_LIMITS_GUIDANCE } from '../../../contracts/promptLimits.js';

/**
 * The MiniMax H3 FastH3 audio-guide selectors (Comfy worker 1.0.217+), each
 * base selector followed by its two-stage form. `tools-shared-tests` asserts
 * they are videoModel enum members and that none is a default.
 */
const MINIMAX_H3_AUDIO_GUIDE_SELECTORS = [
  "minimax-h3-fasth3-ia2v-turbo",
  "minimax-h3-fasth3-ia2v-turbo-2stage",
  "minimax-h3-fasth3-flfa2v-turbo",
  "minimax-h3-fasth3-flfa2v-turbo-2stage",
  "minimax-h3-fasth3-a2v-turbo",
  "minimax-h3-fasth3-a2v-turbo-2stage",
] as const;

const WAN3_VIDEO_MODEL_GUIDANCE =
  '"wan3.0-video" is Alibaba Wan 3 and "wan3.0-spicy-video" is MuleRouter w3.0-video. Both support 2-30s at 30 fps, optional native audio, prompt expansion, 480p/720p/1080p, adaptive/fixed ratios, and up to 10 image/5 video/5 audio references. Enhanced has no document/web context. Frame anchors cannot be mixed with loose references. Do not send negativePrompt; video references are loose conditioning, not edit or extend modes. "happywan" (HappyWan Standard) and "happywan-prime" (HappyWan Prime) support 2-45s at 24 fps, 480p/720p/1080p, adaptive/21:9/16:9/4:3/1:1/3:4/9:16 ratios, mp4/mov output, optional returnLastFrame, and up to 50 images, 10 videos, and 10 audios (<=45s total per modality, 70 total, no document/web links).';

export const definition: ToolDefinition = {
  type: "function",
  function: {
    name: "sound_to_video",
    description:
      'Generate video synchronized to audio. Use when the user has uploaded an audio file (mp3, wav, m4a, flac) and the audio is the primary sync target, especially uploaded-audio-only workflows. Also use after generate_music ("turn that song into a video", "make a music video from that"). Auto-detects generated audio from generate_music if no audio file is uploaded. Seedance animate_photo/generate_video can also attach uploaded audio as a loose @Audio reference when an image or video reference anchors the request; use this tool instead when the soundtrack itself should drive the video. By default use MiniMax H3 FastH3 audio guide: minimax-h3-fasth3-ia2v-turbo with a first-frame image, minimax-h3-fasth3-flfa2v-turbo with first and last frames, or minimax-h3-fasth3-a2v-turbo with no image. Legacy selectors (ltx25-ia2v, ltx25-a2v, ltx23-ia2v, ltx23-a2v, wan-s2v) are opt-in only when explicitly requested. If the user wants dialogue/audio WITHOUT pre-existing audio, use animate_photo or generate_video instead (MiniMax H3 generates stereo audio natively). Note: Persona voice clips from resolve_personas are NOT used by this tool — for persona voice identity in video, use animate_photo or generate_video with videoModel="ltx23" (or pass the voice clip as a loose audio reference on MiniMax H3 r2v, Seedance, HappyWan, or Wan 3). LONG AUDIO ON SEEDANCE: Seedance 2.0 and Mini cap each clip at 15s; Seedance 2.5/2.6 render up to 30s in one call, so prefer seedance2-5 or seedance2-6 for 16-30s audio instead of splitting. When the user uploads audio longer than the per-clip cap of the selected model and Seedance is selected (any Seedance model), do NOT clamp to 15s and drop the rest — split the run into multiple sound_to_video calls in the same turn (one per 15s segment, so a 20s audio becomes two clips: audioStart=0 duration=15, then audioStart=15 duration=5) and finish with a single stitch_video call referencing the resulting clip indices in order with audioIndex pointing at the same uploaded audio so the stitched output carries the full original soundtrack. LTX/WAN models accept up to 20s per clip, so single-call is fine for them.',
    parameters: {
      type: "object",
      properties: {
        prompt: {
          type: "string",
          description: `Describe the video like a cinematographer. Let the audio define timing — use the prompt for visual interpretation. One flowing paragraph, present tense, specific natural language.

${LITERAL_SEEDANCE_PROMPT_OVERRIDE}

STRUCTURE: shot/style and scale → subject → environment, lighting, color, texture, atmosphere → visual action synced to audio → camera movement. For LTX 2.3 image+audio mode, do not re-describe static details already visible in the reference image; focus on motion, action, camera, and how the image responds to the audio.

MOTION PACING: Keep every visual beat the user names, in order, timed to the audio; when you add beats of your own, fewer clear beats read better than many.

BLOCKING: Direct layout when it affects the shot: left/right placement, foreground/background, facing direction, and relative distance between subjects.

LIP-SYNC: Shot framing, speaker's appearance and setting, physical performance synced to audio — gestures, expressions, jaw movement between phrases. Include acting beats.

MUSIC VISUALIZATION: Visual style, environment, and how elements react to rhythm and energy.

AUDIO-REACTIVE: Motion and visual changes that correspond to sounds in the track.

LTX VOCABULARY: camera (tracking, dolly, pan, tilt, handheld, static frame), lighting/atmosphere (golden hour, neon glow, dramatic shadows, fog, rain, smoke, reflections), scale/pacing (expansive, epic, intimate, claustrophobic, slow motion, time-lapse, lingering shot, continuous shot), style/genre (film noir, painterly, cyberpunk, stop-motion, claymation, 2D/3D animation, hand-drawn, fantasy, thriller, experimental film).

AVOID: Vague prompts, abstract descriptions without visible behavior, exact camera angles in degrees. ON-SCREEN TEXT: Put text that must appear on screen in double quotes after "reads", e.g. a sign that reads "OPEN 24H"; mark spoken lines with a speaker and a verb of speech so the model can tell them from visible text. Include logos and readable text whenever the user asks for them.

NON-SEEDANCE POSITIVE CONSTRAINTS: For ltx25-ia2v, ltx25-a2v, ltx23-ia2v, ltx23-a2v, and wan-s2v, prompt is a positive prompt. Translate user avoid/no/don't constraints into affirmative production constraints instead of copying negative phrasing. Preserve exact quoted visible text or dialogue when the user explicitly requests it.

BATCH VARIATIONS: When numberOfVariations > 1, use Dynamic Prompt syntax to vary the visual interpretation while keeping audio sync intent consistent. This is one Sogni project with multiple jobs, so prefer it when all outputs share the same audio source/window, image source, model, duration, dimensions, and parameters and only prompt text varies. Example: "{abstract neon visualization|nature scene with swaying trees|urban street with rain} synced to the beat".

${MINIMAX_H3_AUDIO_GUIDE_PROMPT_DESCRIPTION}

${VIDEO_PROMPT_LENGTH_LIMITS_GUIDANCE}`,
        },
        expandPrompt: {
          type: "boolean",
          description: SEEDANCE_EXPAND_PROMPT_DESCRIPTION,
        },
        negativePrompt: {
          type: "string",
          description:
            "Advanced LTX 2.5/LTX 2.3/WAN only. The LTX A2V and IA2V workflows accept this separate negative prompt. Use it only when the user explicitly asks to set one. Do not set for Seedance.\n\nWan 3 and HappyWan have no negativePrompt request field; do not set this for wan3.0-video, happywan, or happywan-prime.\n\n" +
            MINIMAX_H3_AUDIO_GUIDE_NEGATIVE_PROMPT_DESCRIPTION,
        },
        audioSourceIndex: {
          type: "number",
          description:
            "Index of the uploaded audio file to use (0-based, from uploaded files list). If only one audio file is uploaded, use 0. If no audio was uploaded but generate_music was used earlier, omit this — the tool will automatically find the generated audio.",
        },
        sourceImageIndex: {
          type: "number",
          description:
            "Optional index of an uploaded image to use as the starting frame (0-based). Required for lip-sync models (WAN S2V). For audio-only-to-video models (LTX 2.3 A2V), this is optional — omit it to generate video purely from text + audio. " +
            MINIMAX_H3_AUDIO_GUIDE_SOURCE_IMAGE_INDEX_DESCRIPTION,
        },
        endImageIndex: {
          type: "number",
          description: MINIMAX_H3_AUDIO_GUIDE_END_IMAGE_INDEX_DESCRIPTION,
        },
        keyframes: {
          type: "array",
          minItems: 1,
          maxItems: MINIMAX_H3_MAX_KEYFRAMES,
          items: {
            type: "object",
            properties: {
              imageIndex: { type: "integer", description: MINIMAX_H3_KEYFRAME_IMAGE_INDEX_DESCRIPTION },
              atSeconds: { type: "number", description: MINIMAX_H3_KEYFRAME_AT_SECONDS_DESCRIPTION },
            },
            required: ["imageIndex", "atSeconds"],
            additionalProperties: false,
          },
          description: MINIMAX_H3_KEYFRAMES_SOUND_TO_VIDEO_DESCRIPTION,
        },
        audioStart: {
          type: "number",
          description:
            'Start offset in seconds into the audio track. Use when the user says "start 20 seconds in", "skip the intro", "use the chorus at 1:30", etc. Default: 0 (beginning of audio). The video will be synced to the audio starting from this point. ' +
            MINIMAX_H3_AUDIO_GUIDE_AUDIO_START_DESCRIPTION,
          minimum: 0,
        },
        duration: {
          type: "number",
          description:
            "Video duration in seconds. Default: 5. Per-model range: LTX/WAN 2.2 = 2-20s; Wan 3 = 2-30s; HappyWan / HappyWan Prime = 2-45s; Seedance 2.0 and Mini = 4-15s; Seedance 2.5 and 2.6 = 4-30s. For music videos, use the maximum duration the selected model allows because the audio is usually longer than the video limit. Use when the user explicitly requests a specific length. " +
            MINIMAX_H3_AUDIO_GUIDE_DURATION_DESCRIPTION,
          minimum: 2,
          maximum: 45,
        },
        ratio: {
          type: "string",
          enum: ["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
          description: 'Wan 3 and HappyWan only. Output ratio; "adaptive" derives it from the input (21:9 is supported by HappyWan).',
        },
        referenceFileUrl: {
          type: "string",
          description:
            "Alibaba wan3.0-video only. One public HTTPS document URL for additional audio-driven context (DOCX/DOC/XLSX/XLS/PPTX/PPT/PDF/TXT/KEY/PAGES/NUMBERS/Markdown, up to 100 MB; PDF/DOCX/DOC/PPTX/PPT/KEY/PAGES up to 50 pages). Mutually exclusive with referenceLinkUrl.",
        },
        referenceLinkUrl: {
          type: "string",
          description:
            "Alibaba wan3.0-video only. One public HTTPS webpage URL for additional audio-driven context. Mutually exclusive with referenceFileUrl.",
        },
        outputFormat: {
          "type": "string",
          "enum": [
            "mp4",
            "mov"
          ],
          "description": "Default mp4. Choose MOV on request for editing with Seedance 2.5, Seedance 2.6 or HappyWan / HappyWan Prime."
        },
        returnLastFrame: {
          "type": "boolean",
          "description": "Seedance 2.5, Seedance 2.6 and HappyWan / HappyWan Prime only. True exports lastFrameUrl as a separate image for the next clip. Default false. No automatic extension."
        },
        videoModel: {
          type: "string",
          enum: ["wan-s2v", "seedance2", "seedance2-mini", "seedance2-mini-uncensored", "seedance2-5", 'seedance2-5-flash', 'seedance2-5-flash-uncensored', "seedance2-5-uncensored", "seedance2-6", "seedance2-6-flash", "seedance2-6-flash-uncensored", "seedance2-6-uncensored", "ltx25-ia2v", "ltx25-a2v", "ltx23-ia2v", "ltx23-a2v", "wan3.0-video", "wan3.0-spicy-video", "happywan", "happywan-prime", "happywan-uncensored", "happywan-prime-uncensored", ...MINIMAX_H3_AUDIO_GUIDE_SELECTORS],
          description:
            'Default: "minimax-h3-fasth3-ia2v-turbo" (with first frame), "minimax-h3-fasth3-flfa2v-turbo" (with first+last frames), or "minimax-h3-fasth3-a2v-turbo" (audio-only). Legacy selectors ("ltx25-ia2v", "ltx25-a2v", "ltx23-ia2v", "ltx23-a2v", "wan-s2v") are opt-in only when explicitly requested. ' +
            'Video model. "ltx23-ia2v" (rollback with image): LTX 2.3 image+audio to video, audio-reactive with a reference image; Fast/HQ use the distilled 8-step worker and Default Media Quality Pro uses the non-distilled dev worker. "ltx23-a2v" (rollback without image): LTX 2.3 audio-only to video, no image needed, creates video purely from text prompt + audio with the same quality-tier routing. "wan-s2v": WAN 2.2 sound-to-video, best for lip-sync with a face image, fast 4-step. "seedance2": full Seedance 2.0 audio-reference video, 4-15s. "seedance2-mini": Seedance 2.0 Mini, 720p cap, fastest/lower-cost Seedance option. Seedance quality is selected only by this model value: pick "seedance2-mini" for faster/lower-cost drafts or explicit Mini requests, and pick "seedance2" for full-quality Seedance or 1080p/4K when no model is selected. Keep explicit 2.5/2.6/Uncensored choices at 4K. Do not infer the Seedance model from Default Media Quality Fast/HQ/Pro. "seedance2-5": Seedance 2.5: 480p/720p/1080p/4K, 4-30s per clip at fixed 24 fps, native audio and first-and-last-frame conditioning. Larger reference budget: 30 images, 10 videos, 10 audios, 50 files total within those per-modality caps. Choose it when asked for 2.5, for one continuous clip over 15s (up to 30s in one call instead of split and stitched clips), or for a first-and-last-frame transition. ' +
            SEEDANCE_25_UNCENSORED_MODEL_DESCRIPTION +
            ' ' +
            SEEDANCE_MINI_UNCENSORED_MODEL_DESCRIPTION +
            ' ' +
            SEEDANCE_26_MODEL_DESCRIPTION +
            ' ' +
            SEEDANCE_TOOL_AUDIO_REFERENCE_GUIDANCE +
            ' Omit to auto-select based on whether an image is present. ' +
            WAN3_VIDEO_MODEL_GUIDANCE +
            ' ' +
            MINIMAX_H3_AUDIO_GUIDE_SOUND_TO_VIDEO_MODEL_DESCRIPTION,
        },
        loras: {
          type: "array",
          minItems: 1,
          maxItems: 8,
          items: { type: "string", minLength: 1 },
          description: `Ordered MiniMax H3 LoRA IDs, including owned ready Personal LoRAs. ${LORA_STACKING_GUIDANCE}\n\n${h3LoraModelSentence(MINIMAX_H3_AUDIO_GUIDE_SELECTORS)}\n\n${H3_VIDEO_LORA_CATALOG_REFERENCE}`,
        },
        loraStrengths: {
          type: "array",
          minItems: 1,
          maxItems: 8,
          items: { type: "number" },
          description: H3_VIDEO_LORA_STRENGTHS_GUIDANCE,
        },
        generateAudio: {
          type: "boolean",
          description:
            "Whether the returned video should include audio. Omit to include audio by default; set false when the user asks for silent output or no audio. The reference audio is still required and still drives generation even when the returned video has no audio track. " +
            MINIMAX_H3_AUDIO_GUIDE_GENERATE_AUDIO_DESCRIPTION,
        },
        numberOfVariations: {
          type: "number",
          description:
            "Number of video variations to generate (1-16). Use with one Dynamic Prompt branch when all variations share the same audio source/window, image source, model, duration, dimensions, and parameters and only prompt text varies. This creates one Sogni project with multiple jobs. Default: 1.",
          minimum: 1,
          maximum: 16,
        },
        targetResolution: {
          type: "number",
          description:
            'Short-side video resolution target in pixels. Use when the user asks for a bare named resolution such as "480p", "720p", "1080p", "2160p", or "4K" without exact pixels or an output orientation. This preserves the source/reference aspect ratio. Do NOT set exact-pixel aspectRatio for bare named resolution requests. If the user says "720p portrait", "720p landscape", "4K portrait", or "4K landscape", use exact-pixel aspectRatio instead.',
        },
        aspectRatio: {
          type: "string",
          description: ASPECT_RATIO_DESCRIPTION,
        },
      },
      required: ["prompt"],
    },
  },
};

definition.function.description +=
  ' Use videoModel="wan3.0-video" when the user explicitly requests Wan 3 audio-driven video. ' +
  MINIMAX_H3_AUDIO_GUIDE_SOUND_TO_VIDEO_FUNCTION_DESCRIPTION +
  ' ' +
  MINIMAX_H3_KEYFRAMES_GUIDANCE;
