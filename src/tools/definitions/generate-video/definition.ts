/**
 * Tool definition for generate_video.
 * Based on workflow_text_to_video.mjs — text-to-video without a source image.
 */

import type { ToolDefinition } from '../types.js';
import {
  H3_VIDEO_LORA_CATALOG_REFERENCE,
  H3_VIDEO_LORA_STRENGTHS_GUIDANCE,
  LORA_STACKING_GUIDANCE,
  h3LoraModelSentence,
} from '../../shared/loraGuidance.js';
import {
  GENERATE_VIDEO_SKIP_PROMPT_PROCESSING_DESCRIPTION,
  LITERAL_VIDEO_PROMPT_OVERRIDE,
  SEEDANCE_25_UNCENSORED_MODEL_DESCRIPTION,
  SEEDANCE_MINI_UNCENSORED_MODEL_DESCRIPTION,
  SEEDANCE_EXPAND_PROMPT_DESCRIPTION,
  SEEDANCE_TOOL_MULTIMODAL_REFERENCE_GUIDANCE,
  MINIMAX_H3_KEYFRAME_AT_SECONDS_DESCRIPTION,
  MINIMAX_H3_KEYFRAME_IMAGE_INDEX_DESCRIPTION,
  MINIMAX_H3_KEYFRAMES_GENERATE_VIDEO_DESCRIPTION,
  MINIMAX_H3_KEYFRAMES_GUIDANCE,
} from '../../../contracts/toolPromptMarkers.js';
import { ASPECT_RATIO_DESCRIPTION } from '../../../media/index.js';
import { MINIMAX_H3_MAX_KEYFRAMES } from '../../../media/minimaxH3Keyframes.js';
import { VIDEO_PROMPT_LENGTH_LIMITS_GUIDANCE } from '../../../contracts/promptLimits.js';

/**
 * The videoModel selectors on THIS tool that load LoRAs.
 *
 * H3's image-conditioned modes (i2v, flf2v) live on animate_photo, so they are
 * deliberately absent here. `tools-shared-tests` asserts every id below is a
 * member of the videoModel enum, which is what keeps the two in step without
 * reordering the enum itself.
 */
const H3_LORA_SELECTORS = [
  "minimax-h3-t2v",
  "minimax-h3-t2v-turbo",
  "minimax-h3-fasth3-t2v-turbo",
  "minimax-h3-fasth3-t2v-turbo-2stage",
  "minimax-h3-r2v",
  "minimax-h3-r2v-turbo",
  "minimax-h3-r2v-2stage",
  "minimax-h3-r2v-balanced-2stage",
  "minimax-h3-fasth3-r2v-turbo",
  "minimax-h3-fasth3-r2v-turbo-2stage",
] as const;

export const definition: ToolDefinition = {
  type: "function",
  function: {
    name: "generate_video",
    description:
      'Generate a video from text or Seedance multimodal references. LTX 2.5 is the default and generates audio natively; LTX 2.3 remains available as rollback and also generates audio natively (dialogue, sounds, ambient music) — describe audio in the prompt. Put the user\'s exact speech in double quotes; when they want speech but give no words, write short lines that fit the speaker and moment, in double quotes, since speech without written words renders as gibberish. Never use placeholders such as "while speaking", "dialogue begins", "explaining", or "final line lands". PERSONA VOICE: Only when the user explicitly asks to use/clone a registered persona\'s own voice, call resolve_personas first, then set voicePersonaName to select which persona\'s voice to use. Do not set voicePersonaName for ordinary character dialogue or inferred voices; describe those voices in the prompt for native audio. For cross-persona narration (e.g. David narrates a video of Aleyna), resolve both personas and set voicePersonaName to the narrator only if that registered voice was requested. Persona voice works on ltx23 (Audio ID) and as a voice reference on MiniMax H3 r2v, Seedance and Wan 3; LTX 2.5 has no compatible ID-LoRA and WAN 2.2 does not support voice identity. For non-Seedance syncing to a specific song or audio track, use sound_to_video instead. For non-Seedance animation from a locked source photo, use animate_photo. MY PERSONAS: On MiniMax H3 r2v, Seedance or Wan 3, pass a resolved persona\'s reference images straight in through referenceImageIndices with no edit_image step; every clip carries its own references, and the prompt binds each persona to its images with the model\'s tokens (@Image1, <Picture 1>, Image 1). On LTX and WAN 2.2, persona videos use resolve_personas → edit_image → animate_photo. SEEDANCE DEFAULT: For seedance2, seedance2-mini, seedance2-mini-uncensored, seedance2-5, or seedance2-5-uncensored, default to exactly one video (4-15s on 2.0/Mini/Mini Uncensored, 4-30s on seedance2-5 and seedance2-5-uncensored) unless the user explicitly asks for multiple separate outputs. Multiple beats, shots, or scene descriptions in one up-to-15s Seedance prompt are still one video. If the user requests one continuous Seedance video longer than 15s, prefer seedance2-5, which renders up to 30s in a single call; beyond 30s (or on 2.0/Mini) preserve the requested total duration in the prompt/context and let chat orchestration split it into supported segment renders and stitch them instead of clamping it to a short excerpt. Uploaded/generated storyboard, shot-sheet, or trailer-concept images used as Seedance references should become one Seedance 2.5 generate_video call at targetResolution=1080 by default; preserve explicit model/resolution choices. For 4K, keep Seedance 2.0 unless 2.5/Uncensored was explicitly selected. Do not extract panels with edit_image and do not animate the storyboard sheet with LTX unless the user explicitly asks for separate non-Seedance clips. Seedance loose image, video, and audio references go through this tool; do not use animate_photo sourceImageIndex/frameRole/endImageIndex for Seedance. If an uploaded video is the source clip to transform, upscale, enhance, restyle, or remaster, use video_to_video with controlMode="seedance-v2v" instead of generate_video referenceVideoIndices. If the uploaded audio is the primary sync target, lip-sync target, or requested as sound-to-video/audio-sync, use sound_to_video with videoModel="seedance2-mini" instead of this tool unless the user asks for full Seedance. Use referenceAudioIndices here only when audio is a loose reference under an image/video-anchored Seedance shot. For Seedance, every image — first frame, last frame, or loose reference — is passed through referenceImageIndices (auto-uploaded as referenceImageUrls). Anchor frame intent in the prompt with @Image tags such as "Use @Image1 as the opening shot reference. Begin the video with a composition, subject placement, lighting, mood, and camera framing that closely match @Image1." (or @Image2 as the final shot reference). For seamless-loop or "first frame and last frame identical" requests with a single uploaded image, anchor it explicitly as both: "Use @Image1 as both the first frame and last frame so the video loops cleanly back to the opening composition." Assign each useful @Image/@Video/@Audio tag a role. APPROVED STORYBOARD PRODUCTION: When the user asks for a production workflow from an approved storyboard, the chat orchestrator should use the durable CampaignStoryboard contract: render the composite board, audit it, generate one reference still per approved scene with GPT Image 2.5 Sunburst, render each scene as a Seedance 2.5 video segment at 1080p, then stitch the segments. Preserve an explicit alternate model or resolution. Do not replace that with a generic storyboard-reference video unless the user asks for a fast draft. PARTIAL VIDEO EDITS: Do NOT call generate_video to re-render an existing rendered/uploaded video just to change part of it (the bumper, the intro, the end card, a single scene, the last few seconds, etc.). Use replace_video_segment for that — it preserves the unchanged portion, keeps the original audio outside the replaced window, and costs far less. Likewise use extend_video to add new time to the end without rewriting the rest. If the request is vague, ask about vision/mood/style first. Only call once you have clear creative intent. WAN 3 uses the exact selector wan3.0-video: use this tool for text-to-video or loose Image 1/Video 1/Audio 1 references; use animate_photo for native first/last frames and sound_to_video when audio drives timing. A Wan 3 video reference conditions a new generation; it does not invoke a provider-backed edit or extend mode.',
    parameters: {
      type: "object",
      properties: {
        prompt: {
          type: "string",
          description: `Write one flowing paragraph like a cinematographer describing a shot. Present tense, specific natural language. Longer clips need longer prompts; close-ups need more detail than wide shots.

${LITERAL_VIDEO_PROMPT_OVERRIDE}

STRUCTURE: shot/style → subject (age, clothing, hairstyle, distinguishing details) → environment, lighting, atmosphere → action beat by beat → camera movement → audio and dialogue.

CAST CONTINUITY: For screenplay, script, storyboard, commercial, series, or other longer-form video tasks with recurring characters, use stable character names and repeat the same visual anchors every time they appear (age range, build, hairstyle, outfit silhouette, color palette, signature prop/accessory, posture, voice). Do not rename, merge, redesign, or drift characters between scenes unless the user asks.

MOTION PACING: Keep every action the user names, in order, timed to fit the duration; when you add actions of your own, fewer clear beats read better than many.

BLOCKING: Direct the layout like scene blocking. State left/right placement, foreground/background, facing toward/away, and relative distance when multiple subjects or important objects are involved.

ACTION: Drive motion with concrete verbs. Specify who moves, what moves, how it moves, and what the camera does. Avoid generic phrases like "comes alive."

DIALOGUE: Put user-provided spoken lines in double quotes. For screenplay-style or longer-form tasks, prefix each spoken line with a stable speaker tag outside the quotes, e.g. CHARACTER: "We made it." Break long speech into short quoted phrases with acting beats between them (gestures, pauses, glances). If the user asks for speech but gives no exact words, write short lines that fit the speaker, moment and tone, in double quotes, one speaker per line; a video model turns speech without written words into gibberish. Never write placeholders such as "while speaking", "dialogue begins", "explaining", or "final line lands". Show emotion through visible behavior — not "she is sad", instead "she looks down, pauses, and her voice cracks". ON-SCREEN TEXT: Put text that must appear on screen in double quotes after "reads", e.g. a sign that reads "OPEN 24H"; mark spoken lines with a speaker and a verb of speech so the model can tell them from visible text. Include logos and readable text whenever the user asks for them.

STORYBOARD TEXT: For storyboard references, structural headings, section numbers, slide titles, panel titles, and captions may become short audio-only narration/voiceover or key-message beats, but they are not subtitles, title cards, lower thirds, or visible overlays unless the user explicitly asks for visible text/on-screen text/title card/subtitle/lower third/signage/CTA. Do not concatenate storyboard labels into run-on voiceover; use separate brief phrases with pauses.

AUDIO: Prompt sound intentionally — voice quality, volume, room tone, ambience, music, weather, footsteps. Include language or accent if relevant. Useful voice/volume anchors: whisper, mutter, shout, scream, energetic announcer, resonant voice with gravitas, distorted radio-style, robotic monotone, childlike curiosity.

CAMERA: Cinematic terms at the pace the action implies — push-in, crash zoom, whip pan, tracking shot, handheld follow, orbit, close-up, static frame. Describe movement relative to subject.

For specific characters (movies, TV): describe visual appearance — don't rely on names alone.

For complex/creative scenes (characters, dialogue, skits): capture the full creative intent. The system auto-expands into a detailed prompt.

AVOID: Vague prompts, conflicting lighting logic, abstract emotions with no visible behavior, exact camera angles in degrees. Keep counts and speeds the user gives, and show speed as visible evidence.

NON-SEEDANCE POSITIVE CONSTRAINTS: For videoModel="ltx25", "ltx23", or "wan22", prompt is a positive prompt. Translate user avoid/no/don't constraints into affirmative production constraints instead of copying negative phrasing. Preserve exact quoted visible text or dialogue when the user explicitly requests it.

BATCH VARIATIONS: When numberOfVariations > 1, use Dynamic Prompt syntax. This is one Sogni project with multiple jobs, so prefer it when all outputs share the same references, model, duration, dimensions, and generation parameters and only prompt text varies. Lock in any camera/subject/style the user specified, vary the rest. Example: "slow dolly in on a city street {at dawn with golden light|during a rainstorm|at night with neon reflections}".

${VIDEO_PROMPT_LENGTH_LIMITS_GUIDANCE}`,
        },
        expandPrompt: {
          type: "boolean",
          description: SEEDANCE_EXPAND_PROMPT_DESCRIPTION,
        },
        skipPromptProcessing: {
          type: "boolean",
          description: GENERATE_VIDEO_SKIP_PROMPT_PROCESSING_DESCRIPTION,
        },
        duration: {
          type: "number",
          description:
            "Video duration in seconds. Default: 5. Per-model range: LTX 2.3 and LTX 2.5 = 2-20s; Wan 3 = 2-30s; HappyWan / HappyWan Prime = 2-45s; Seedance 2.0 and Mini = 4-15s; Seedance 2.5 and 2.6 = 4-30s. Use when the user explicitly requests a specific length. MiniMax H3 is quantized to a 17-frame grid at a fixed 24 fps and renders 124-362 frames, so an H3 clip runs 5.17-15.08 seconds and a requested length outside that window snaps to the nearest valid H3 length.",
          minimum: 2,
          maximum: 45,
        },
        ratio: {
          type: "string",
          enum: ["adaptive", "21:9", "16:9", "4:3", "1:1", "3:4", "9:16"],
          description:
            'Wan 3 and HappyWan only. Output ratio. Use "adaptive" to derive the shape from input/context media (21:9 is supported by HappyWan/HappyWan Prime). Omit for automatic behavior.',
        },
        referenceTaskType: {
          type: "string",
          enum: ["reference", "edit", "extend"],
          description:
            'HappyWan / HappyWan Prime only. Selects how loose references are applied: "reference" (default when loose references are passed), "edit" (modify Video 1 at its native duration), or "extend" (continue from the end of Video 1 for duration 2-45s). Omit for text-to-video and first/last-frame requests; "edit" and "extend" require at least one reference video.',
        },
        referenceFileUrl: {
          type: "string",
          description:
            "Alibaba wan3.0-video only. One public HTTPS document URL for context (DOCX/DOC/XLSX/XLS/PPTX/PPT/PDF/TXT/KEY/PAGES/NUMBERS/Markdown, up to 100 MB; PDF/DOCX/DOC/PPTX/PPT/KEY/PAGES up to 50 pages). Mutually exclusive with referenceLinkUrl and first/last-frame inputs.",
        },
        referenceLinkUrl: {
          type: "string",
          description:
            "Alibaba wan3.0-video only. One public HTTPS webpage URL for context. Mutually exclusive with referenceFileUrl and first/last-frame inputs.",
        },
        negativePrompt: {
          type: "string",
          description:
            "Advanced LTX/WAN only. Use this field only when the user explicitly asks to set a separate negative prompt. MiniMax H3 has no negative-prompt input; put requested exclusions in prompt. Do not set for MiniMax H3 or Seedance.\n\nWan 3 and HappyWan have no negativePrompt request field; do not set this for wan3.0-video, happywan, happywan-prime, happywan-uncensored, or happywan-prime-uncensored.",
        },
        outputFormat: {
          "type": "string",
          "enum": [
            "mp4",
            "mov"
          ],
          "description": "Video container. Defaults to mp4. MOV is supported by Seedance 2.5, Seedance 2.6, and HappyWan / HappyWan Prime; choose it when the user requests MOV for editing."
        },
        returnLastFrame: {
          "type": "boolean",
          "description": "Seedance 2.5, Seedance 2.6, and HappyWan / HappyWan Prime only. Set true to export a separate image of the final frame alongside the video. The result includes lastFrameUrl, which can be used as the first-frame image for a subsequent clip. Defaults to false; this does not extend the video automatically."
        },
        videoModel: {
          type: "string",
          enum: [
            "ltx25",
            "ltx23",
            "wan22",
            "seedance2",
            "seedance2-mini",
            "seedance2-mini-uncensored",
            "seedance2-5",
            'seedance2-5-flash', 'seedance2-5-flash-uncensored',
            "seedance2-5-uncensored",
            "seedance2-6",
            "seedance2-6-flash",
            "seedance2-6-flash-uncensored",
            "seedance2-6-uncensored",
            "minimax-h3-t2v",
            "minimax-h3-t2v-turbo",
            "minimax-h3-fasth3-t2v-turbo",
            "minimax-h3-fasth3-t2v-turbo-2stage",
            "minimax-h3-r2v",
            "minimax-h3-r2v-turbo",
            "minimax-h3-r2v-2stage",
            "minimax-h3-r2v-balanced-2stage",
            "minimax-h3-fasth3-r2v-turbo",
            "minimax-h3-fasth3-r2v-turbo-2stage",
            "wan3.0-video",
            "wan3.0-spicy-video",
            "happywan",
            "happywan-prime",
            "happywan-uncensored",
            "happywan-prime-uncensored",
          ],
          description:
            '"ltx25" (default): LTX 2.5 with native audio; Fast, HQ, and Pro currently use the release-validated official Distilled INT8 workflow. The Dev checkpoints are not publicly routed until upstream publishes and Sogni validates an official ComfyUI Dev recipe. ' +
            'For unspecified MiniMax Reference to Video, follow the session routing when supplied. Otherwise use Balanced (minimax-h3-r2v-balanced; minimax-h3-r2v-balanced-2stage for two-stage, 1080p or 2K). Honor explicit model choices. Video model. "ltx23": LTX 2.3 rollback with native audio. "wan22": quick simple motion without audio. "minimax-h3-t2v": standard 20-step MiniMax H3 text-to-video; "minimax-h3-t2v-turbo": the existing 4-step LightX2V Turbo text-to-video; "minimax-h3-fasth3-t2v-turbo": the separate FastVideo VSA four-step FastH3 engine, about 2x faster and fixed to Euler/simple; "minimax-h3-fasth3-t2v-turbo-2stage": the two-stage FastH3 engine: FastH3 renders the canvas, then the worker enlarges it 2x and refines it, so the clip is delivered at twice the canvas width and height with the same length and audio. targetResolution picks the delivered class: 1080 renders a 544px short-edge canvas (960x544 is delivered at 1920x1088) for 10 Spark per second, 1440 or omitted renders the 768p canvas for 2K (1344x768 is delivered at 2688x1536) for 16 Spark per second, and 720 renders a 384px canvas (672x384 is delivered at 1344x768) for the regular FastH3 price of 4 Spark per second. The estimate prices every request. It takes the same inputs, durations and LoRAs as "minimax-h3-fasth3-t2v-turbo". Choose it when the user asks for 1080p, 1440p or 2K MiniMax H3 output, for two-stage output, or for the sharpest/best H3 quality; for ordinary 768p FastH3 output keep the regular FastH3 selector at targetResolution 768. All use native audio, fixed 24fps, 5.17-15.08s, and a 768p-class 32px-grid canvas; use animate_photo for H3 image-conditioned modes. Base and Turbo T2V/I2V/FLF2V prompts use the exact ordered fields integrated_multimodal_description, overall_soundscape, and non_diegetic_music; I2V/FLF2V prepend the official alignment line. "minimax-h3-r2v": standard 20-step MiniMax H3 reference-to-video; "minimax-h3-r2v-turbo": the dedicated LightX2V 4-step Ref2VA Turbo workflow using Euler/simple and a 960x544 default. "minimax-h3-r2v-2stage" (Standard, 20 steps, res_multistep/simple) and "minimax-h3-r2v-balanced-2stage" (Balanced, 8 steps, Euler/simple) are the two-stage reference-to-video forms: the tier renders the canvas, then the worker enlarges it 2x and refines it, so the clip is delivered at twice the canvas width and height with the same length, audio and references. targetResolution names the delivered class exactly as for the FastH3 two-stage selectors: 1080 renders a 544px short-edge canvas (960x544 is delivered at 1920x1088), 1440 or omitted renders the 768p canvas for 2K (1344x768 is delivered at 2688x1536), and 720 renders a 384px canvas (672x384 is delivered at 1344x768). Each bills its tier\'s own per-second rate plus the two-stage surcharge of the delivered class (none at 720p); the estimate prices every request. Match the session tier at 1080p or 2K. "minimax-h3-fasth3-r2v-turbo" is FastH3 Reference, the FastH3 tier\'s reference-to-video engine (FastVideo\'s FastH3 Omni on its own distilled checkpoint), about twice as fast as Balanced Reference, with the same references, durations, catalog LoRAs and Personal LoRAs as the other R2V selectors; "minimax-h3-fasth3-r2v-turbo-2stage" is its two-stage form and reads targetResolution like the other two-stage selectors (1080, 1440 or omitted for 2K, 720), billing its own per-second rate plus the two-stage surcharge of the delivered class. Every R2V selector accepts up to 9 images, 3 videos, and 3 audios (12 files total); at least one visual reference (image or video) is required and audio alone is invalid. Select references with referenceImageIndices/referenceVideoIndices/referenceAudioIndices and address them with the official <Subject N>/<Picture N>/<Video N>/<Audio N> semantics. Seedance quality is selected only by model: use "seedance2-mini" for Seedance 2.0 Mini or faster/lower-cost 720p iteration, use "seedance2-5" at targetResolution=1080 for generated/uploaded storyboard images and current high-quality Seedance generation unless the user explicitly requests another model or resolution, and use "seedance2" for Seedance 2.0 or 4K with no model selected; keep explicit 2.5/Uncensored choices at 4K. Do not use Default Media Quality Fast/HQ/Pro to represent Seedance quality. "seedance2-5": newest Seedance 2.5: 480p/720p/1080p/4K, 4-30s per clip at fixed 24 fps, native audio and first-and-last-frame conditioning. Larger reference budget: 30 images, 10 videos, 10 audios, 50 files total within those per-modality caps. Choose it when asked for 2.5, for one continuous clip over 15s (up to 30s in one call instead of split and stitched clips), or for a first-and-last-frame transition. ' +
            SEEDANCE_25_UNCENSORED_MODEL_DESCRIPTION +
            ' ' +
            SEEDANCE_MINI_UNCENSORED_MODEL_DESCRIPTION +
            ' "seedance2-6" / "seedance2-6-uncensored" (only when requested; 4103 agreement): Seedance 2.6, 720p/1080p/4K (no 480p; default 720p), 4-30s at 24 fps, MP4/MOV, last-frame export, 30/10/10/50 refs. "seedance2-6-flash" / "seedance2-6-flash-uncensored" (only when requested; 4103 agreement): 720p/1080p (no 480p/4K), 4-30s, 10/5/5/20 refs.' +
            ' H3 SOURCE AUDIO: every H3 R2V call with reference video or audio requires sourceAudioPolicy. A specific/original/trending song is immutable: use reuse_exact, author audio reuse plus fully_copy with explicit choreography times, never substitute/recompose/remix or add a copyright-avoidance mutation, and stream-copy/remux the source signal into the final deliverable. H3 reference videos must themselves be exactly 24fps; normalize other rates without changing duration/audio timing before submission. Use reference_only only when the user explicitly wants newly generated audio guided by the source; use replace only when they explicitly authorize different audio. Ref2VA remains loose visual conditioning and cannot promise edit-level beat synchronization. ' +
            SEEDANCE_TOOL_MULTIMODAL_REFERENCE_GUIDANCE +
            ' ' +
            ' "wan3.0-video" is regular Wan 3: one canonical premium-vendor model for text, first/last frames, loose multimodal references, audio-driven generation, and document/web context. It renders 2-30s at fixed 30 fps with optional native audio, prompt expansion control, 480p/720p/1080p, and adaptive/16:9/4:3/1:1/3:4/9:16 ratios. It accepts up to 10 images, 5 videos, 5 audios, one file, or one webpage. "wan3.0-spicy-video" is MuleRouter w3.0-video with the same duration, audio, prompt expansion, resolution, ratio, and media-reference limits, but without document/web context. For both, frame-anchor and loose-reference modes are mutually exclusive; do not send negativePrompt, and treat video references as loose conditioning rather than source-video edit or extension. "happywan" (HappyWan Standard), "happywan-prime" (HappyWan Prime, faster), "happywan-uncensored" (HappyWan Uncensored, only when requested), and "happywan-prime-uncensored" (HappyWan Prime Uncensored, only when requested) are unified multimodal video models: 2-45s at fixed 24 fps, 480p/720p/1080p, adaptive/21:9/16:9/4:3/1:1/3:4/9:16 ratios, optional native audio toggle, mp4/mov output, optional returnLastFrame export, and up to 50 images, 10 videos (<=45s total), and 10 audios (<=45s total), capped at 70 assets total (no document/web links). Name references as Image 1, Video 1, Audio 1. Supports referenceTaskType="reference"|"edit"|"extend" and accepts regular human faces without a likeness consent agreement. Never swap the uncensored selectors in for "happywan" or "happywan-prime" unless requested.',
        },
        generateAudio: {
          type: "boolean",
          description:
            "Whether the returned video should include generated/native audio. Omit to include audio by default; set false only when the user explicitly asks for silent output or no audio. Supported by LTX, MiniMax H3, and Seedance; not supported by WAN 2.2.\n\nWan 3 and HappyWan support this toggle; omit it for audio-on by default or set false only for an explicitly silent result.",
        },
        sourceAudioPolicy: {
          type: "string",
          enum: ["reuse_exact", "reference_only", "replace"],
          description:
            'MiniMax H3 R2V only. REQUIRED whenever referenceVideoIndices or referenceAudioIndices is present. Use "reuse_exact" for a specific/original/trending song, an unchanged soundtrack, or choreography tied to that song; the prompt must use the official audio reuse task and fully_copy relationship, and final execution must stream-copy/remux the original signal. Use "reference_only" only when the user explicitly wants newly generated audio guided by the source. Use "replace" only when the user explicitly authorizes different audio. Never choose reference_only or replace merely to avoid reproducing copyrighted melody or lyrics.',
        },
        referenceImageIndices: {
          type: "array",
          items: { type: "number" },
          description:
            "Seedance or MiniMax H3 r2v image references. Use negative indices for uploaded images and non-negative indices for generated image results. Seedance uses @Image tags. H3 Ref2VA requires at least one visual reference—an image or video—and uses the official <Subject N>/<Picture N> semantics; these are loose references, not locked first frames. Wan 3 loose images use Image 1, Image 2, and so on, with up to 10 images (up to 50 images on HappyWan / HappyWan Prime).",
        },
        referenceVideoCompression: {
          type: "string",
          enum: ["none", "vpack"],
          description:
            'Legacy compatibility preference for MiniMax H3 reference video. Current services select compression automatically; this field no longer selects compression. Leave it unset for new requests.',
        },
        referenceVideoIndices: {
          type: "array",
          items: { type: "number" },
          description:
            'Seedance or MiniMax H3 r2v loose video references. Use negative indices for uploaded videos and non-negative indices for generated video results. Seedance uses @Video tags; H3 uses <Video 1>, <Video 2>, and so on in selection order. A video may be the only H3 Ref2VA visual reference. Do not use this for source-video transforms; use video_to_video instead. Wan 3 loose videos use Video 1, Video 2, and so on, with up to 5 videos (up to 10 videos, <=45s total, on HappyWan / HappyWan Prime).',
        },
        referenceAudioIndices: {
          type: "array",
          items: { type: "number" },
          description:
            'Seedance or MiniMax H3 r2v loose audio references. Use negative indices for uploaded audio files and non-negative indices for generated audio results. Seedance uses @Audio tags; H3 uses <Audio 1>, <Audio 2>, and so on in selection order. H3 Ref2VA audio may accompany an image or video, but audio alone is invalid. Wan 3 loose audios use Audio 1, Audio 2, and so on, with up to 5 audios (up to 10 audios, <=45s total, on HappyWan / HappyWan Prime).',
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
          description: MINIMAX_H3_KEYFRAMES_GENERATE_VIDEO_DESCRIPTION,
        },
        width: {
          type: "number",
          description:
            'Video width in pixels. LTX 2.3: 640-3840. WAN 2.2: each side 480-1536 and at most 1,048,576 pixels per frame (1024x1024), so 1280x720, 720x1280, 1024x1024, and 1440x720 fit but 1920x1080 and 1536x864 do not. WAN 2.2 refuses a larger size instead of shrinking it: when the user asks WAN 2.2 for more pixels, say it cannot render that size and offer the largest WAN 2.2 size of that shape or another model. Default resolution depends on model and quality tier: LTX Fast about 720p and High/Pro about 1080p; WAN Fast uses 480p short side and High/Pro uses 720p short side, smaller for very wide or tall shapes so the frame stays within 1,048,576 pixels. Set width only when the user specifies an exact width or orientation-qualified exact pixels. A bare named resolution like "720p resolution" is a short-side target, not an instruction to make landscape 1280x720. If the user gives only one exact dimension, set only that dimension and preserve/infer the sensible aspect ratio. User-requested exact dimensions override the default media quality. Mappings when orientation is explicit: 480p landscape=854x480, 480p portrait=480x854, 720p landscape=1280x720, 720p portrait=720x1280, 1080p landscape=1920x1080, 1080p portrait=1080x1920, 4K landscape=3840x2160 (1080p and 4K exceed WAN 2.2). Non-step values are accepted when in bounds; LTX snaps to the nearest 64px step and WAN snaps to the nearest 16px step internally, so do not ask the user to adjust by a few pixels.',
        },
        height: {
          type: "number",
          description:
            'Video height in pixels. LTX 2.3: 640-3840. WAN 2.2: each side 480-1536 and width x height at most 1,048,576 pixels; WAN 2.2 refuses a larger size instead of shrinking it. Set height only when the user specifies an exact height or orientation-qualified exact pixels. A bare named resolution like "720p resolution" is a short-side target; do not convert it to landscape dimensions unless the user says landscape/horizontal/widescreen. If the user gives only one exact dimension, set only that dimension and preserve/infer the sensible aspect ratio. User-requested exact dimensions override Default Media Quality, including Pro. Non-step values are accepted when in bounds; LTX snaps to the nearest 64px step and WAN snaps to the nearest 16px step internally, so do not ask the user to adjust by a few pixels.',
        },
        targetResolution: {
          type: "number",
          description:
            'Short-side video resolution target in pixels. Use when the user asks for a bare named resolution such as "480p", "720p", "1080p", "2160p", or "4K" without exact pixels or an output orientation. This is resolution only, not a Seedance quality tier: Seedance quality is selected by videoModel ("seedance2" vs "seedance2-mini" vs "seedance2-5"). Seedance 2.0 full supports 4K; Seedance Mini and Mini Uncensored support 480p/720p; Seedance 2.5 and Uncensored support 480p/720p/1080p/4K (targetResolution=2160). Seedance 2.6 and 2.6 Uncensored support 720p/1080p/4K (no 480p). Seedance 2.6 Flash and 2.6 Flash Uncensored support 720p/1080p (no 480p/4K). Wan 3 supports exactly 480p, 720p, and 1080p. Never set 4K for Wan 3. MiniMax H3 renders inside a 1344x768 pixel budget on a 32px grid, so use 768 for the regular H3 selectors and never 1080p or 4K. The two-stage H3 selector "minimax-h3-fasth3-t2v-turbo-2stage" delivers twice the canvas, so there targetResolution names the delivered short-edge class: 1080 (544px canvas short edge: 960x544 delivered at 1920x1088), 1440 for 2K (the 1344x768 canvas delivered at 2688x1536), or 720 (384px canvas: 672x384 delivered at 1344x768); omit it for 2K. Never set 4K for H3. Do not set targetResolution from Default Media Quality Fast/HQ/Pro. If omitted for Seedance, Wan 3, or MiniMax H3, the host uses the selected model default. This preserves/inherits the current video shape instead of forcing landscape. Do NOT set width, height, or exact-pixel aspectRatio for bare named resolution requests. If the user says "720p portrait", "720p landscape", "4K portrait", or "4K landscape", use exact width/height/aspectRatio instead.',
        },
        numberOfVariations: {
          type: "number",
          description:
            "Number of variations (1-16). Use with one Dynamic Prompt branch for multiple prompt-only takes that share the same references, model, duration, dimensions, and parameters. This creates one Sogni project with multiple jobs. Use 1 unless the user explicitly requests multiple separate video outputs. For Seedance, default to 1 unless the user explicitly requests separate outputs.",
          minimum: 1,
          maximum: 16,
        },
        aspectRatio: {
          type: "string",
          description: ASPECT_RATIO_DESCRIPTION,
        },
        voicePersonaName: {
          type: "string",
          description:
            'ONLY when the user explicitly asks for a registered persona\'s own voice. Name of the resolved persona whose voice to use. Set this when the narrator/speaker is a different persona than the one described in the video (e.g. "David" narrates a scene featuring Aleyna), or to explicitly select a requested voice when multiple personas with voice clips are resolved. Do NOT set this for ordinary character dialogue, inferred voices, or personas without a voice clip; describe those voices in the prompt instead. On ltx23 it is Audio ID (LTX 2.5 has no compatible ID-LoRA). On MiniMax H3 r2v, Seedance and Wan 3, that persona\'s short voice sample is attached as an audio reference for its timbre, next to the persona\'s reference images, and counts against the model\'s audio reference limit; on MiniMax H3 also set sourceAudioPolicy="reference_only". The sample is the voice, not the soundtrack: write the spoken words in the prompt. Other video models have no voice identity.',
        },
        loras: {
          type: "array",
          minItems: 1,
          maxItems: 8,
          items: { type: "string", minLength: 1 },
          description:
            `Ordered LoRA IDs to apply to a MiniMax H3 render. Use only when the user explicitly asks for a LoRA or for an effect one of these names describes. ${LORA_STACKING_GUIDANCE}\n\n${h3LoraModelSentence(H3_LORA_SELECTORS)}\n\n${H3_VIDEO_LORA_CATALOG_REFERENCE}`,
        },
        loraStrengths: {
          type: "array",
          minItems: 1,
          maxItems: 8,
          items: { type: "number" },
          description: H3_VIDEO_LORA_STRENGTHS_GUIDANCE,
        },
      },
      required: ["prompt"],
    },
  },
};

definition.function.description += ` ${MINIMAX_H3_KEYFRAMES_GUIDANCE}`;
