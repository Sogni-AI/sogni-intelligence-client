import type { ToolDefinition } from '../types.js';

export const definition: ToolDefinition = {
  type: 'function',
  function: {
    name: 'orbit_video',
    description:
      'Create a 360-degree orbit video around a subject. This is a SELF-CONTAINED ' +
      'pipeline — it automatically generates angle views (via change_angle, defaulting ' +
      'to FLUX 3 Image Klein) and renders smooth 3D orbital motion on MiniMax H3 FastH3 ' +
      'FLF2V Turbo (single-shot continuous 360° orbit with pinned keyframes for standard ' +
      'orbits, or stitched MiniMax H3 FLF2V clips for per-turn dialogue / >6 angles). ' +
      'You only need ONE source image as the front view — either an uploaded image ' +
      'or a previously generated result. If the user uploaded an image, call this ' +
      'tool directly without generating anything first. Do NOT pre-generate multiple ' +
      'angles or variations — this tool handles everything internally. ' +
      'Use when the user asks for a "360 pan", "orbit", "rotate around", "spin ' +
      'around", or "turntable" view.',
    parameters: {
      type: 'object',
      properties: {
        elevation: {
          type: 'string',
          enum: ['low-angle shot', 'eye-level shot', 'elevated shot', 'high-angle shot'],
          description: 'Camera elevation for all angles. Default: "eye-level shot".',
        },
        distance: {
          type: 'string',
          enum: ['close-up', 'medium shot', 'wide shot'],
          description: 'Camera distance for all angles. Default: "medium shot".',
        },
        prompt: {
          type: 'string',
          description:
            'Describe the SUBJECT and ambient environment (for example, a concise ' +
            'description of the visible subject, location, weather, props, and ambience). ' +
            'Do NOT describe camera motion, rotation, panning, orbiting, ' +
            'or 360-degree movement — camera motion is handled automatically. ' +
            'Do NOT put spoken dialogue here — use the dialogue parameter instead. ' +
            'Music is automatically suppressed — use generate_music separately.',
        },
        dialogue: {
          type: 'string',
          description:
            'Spoken dialogue or narration for a SINGLE segment of the orbit video. ' +
            'This is applied ONLY to the segment specified by dialogueSegment (default: ' +
            'first segment). All other segments get foley/ambient audio only. Keep it ' +
            'brief — on default MiniMax H3 stitched transitions each clip is ~5.17 seconds ' +
            '(~10-12 words max; single-shot 360° orbits are ~10s; opt-in LTX clips are ~2.5s). ' +
            'Setting dialogueSegment > 0 automatically uses stitched multi-clip transitions ' +
            'so timed placement is preserved. If the user asks for dialogue in "just the ' +
            'first segment" or "only at the start", put the speech here and leave prompt for ' +
            'motion/foley only. If the user asks for dialogue in multiple/every segment, use ' +
            'dialogues instead.',
        },
        dialogues: {
          type: 'array',
          items: { type: 'string' },
          description:
            'Per-segment spoken dialogue lines for multiple orbit transitions. Use this ' +
            'when the user asks for dialogue in multiple segments, every turn, or before ' +
            'each 90-degree turn. With the default standard 360° orbit there are 4 ' +
            'transitions, so provide exactly 4 short lines in order. Each line should be ' +
            'brief enough for one transition clip (~5.17s / ~10-12 words on MiniMax H3, ' +
            '~2.5s / ~6 words on opt-in LTX). Preserve real names from the request or prior ' +
            'generated image; never invent placeholder speakers. For "us"/"we"/couple ' +
            'requests, make the named people speak together. Use an empty string for ' +
            'segments that should have foley/ambient audio only. Do NOT also put these ' +
            'dialogue lines in prompt.',
        },
        dialogueSegment: {
          type: 'number',
          description:
            'Which transition segment receives the dialogue (0-based index into the ' +
            'transition sequence). 0 = first transition (default), last index = wrap-back ' +
            'to front. With default angles there are 4 transitions (0-3). With custom ' +
            'angles the count equals angles.length + 1. Only used when dialogue is provided.',
        },
        videoModel: {
          type: 'string',
          enum: ['minimax-h3-fasth3-flf2v-turbo', 'ltx25', 'ltx23'],
          description:
            'Video model for orbit rendering. Defaults to "minimax-h3-fasth3-flf2v-turbo" ' +
            '(MiniMax H3 FastH3 FLF2V Turbo — single-shot continuous 360° orbit with pinned ' +
            'keyframes for standard <=6-angle orbits, or stitched MiniMax H3 clips for ' +
            'per-turn dialogue / >6 angles). Set "ltx25" or "ltx23" ONLY when the user ' +
            'explicitly requests legacy LTX for the orbit.',
        },
        angles: {
          type: 'array',
          items: {
            type: 'string',
            enum: [
              'front-right quarter view',
              'right side view',
              'back-right quarter view',
              'back view',
              'back-left quarter view',
              'left side view',
              'front-left quarter view',
            ],
          },
          description:
            'OMIT THIS PARAMETER for standard 360° orbits — the default (3 angles ' +
            'at 90° increments: right, back, left + source as front = 4 transitions) ' +
            'works for nearly all requests. Only provide this when the user explicitly ' +
            'asks for specific angles, a partial orbit, or extra-smooth rotation. ' +
            'Each additional angle costs extra credits and generation time. ' +
            'Values are clockwise azimuths between the source (front) and wrap-back.',
        },
        sourceImageIndex: {
          type: 'number',
          description:
            'Which result image to orbit around (0-based). If the user picked a ' +
            '1-based image number, subtract 1 and set this explicitly (number 3 -> 2). ' +
            'Omit only when the user did not choose a specific prior result; then the ' +
            'tool uses the latest result or original upload.',
        },
      },
      required: [],
    },
  },
};
