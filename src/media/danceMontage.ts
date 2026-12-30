/** Shared duration, model, prompt, and segmentation planning for the dance_montage tool. */

/** Default dance_montage video model selector and canonical ID (MiniMax H3 FastH3 Omni R2V Two-Stage). */
export const DANCE_MONTAGE_DEFAULT_MODEL_KEY = 'minimax-h3-fasth3-r2v-turbo-2stage';
export const DANCE_MONTAGE_DEFAULT_MODEL_ID = 'minimax-h3-fastvideo-omni-int8_r2v_turbo_2stage';

/** Two-stage 9:16 half-canvas (384×672 base delivers crisp 768×1344 768p output at 24fps). */
export const DANCE_MONTAGE_BASE_WIDTH = 384;
export const DANCE_MONTAGE_BASE_HEIGHT = 672;
export const DANCE_MONTAGE_DELIVERED_WIDTH = 768;
export const DANCE_MONTAGE_DELIVERED_HEIGHT = 1344;
export const DANCE_MONTAGE_FPS = 24;

/** Max duration for a single MiniMax H3 Ref2VA dance clip (15s ceiling). */
export const DANCE_MONTAGE_MAX_CLIP_DURATION_SECONDS = 15;

/** Max overall montage duration before the reference dance video is exhausted. */
export const DANCE_MONTAGE_MAX_DURATION_SECONDS = 30;

/** Preferred split size for longer dance montages. */
export const DANCE_MONTAGE_PREFERRED_SEGMENT_DURATION_SECONDS = 10;

/** Minimum segment duration; matches MiniMax H3's 5.17s floor cleanly. */
export const DANCE_MONTAGE_MIN_SEGMENT_DURATION_SECONDS = 5;

/**
 * Build the 6-field MiniMax H3 Ref2VA dance-transfer prompt matching Sogni Recast's
 * native video-editing + audio-reuse contract.
 */
export function buildDanceMontageRef2vaPrompt(presetTitle?: string): string {
  const danceLabel = presetTitle ? ` ("${presetTitle}")` : '';
  return [
    'subject_definitions:',
    '<Subject 1> is the person shown in <Picture 1>, preserving their exact face, hair, body build, outfit, and footwear.',
    `<Video 1> is the original choreography reference video${danceLabel} being edited.`,
    '<Audio 1> is the synchronized music soundtrack of <Video 1>.',
    '',
    'summary:',
    '[video editing + audio reuse] The target video is an edited version of <Video 1>. From the very first frame to the last, <Subject 1> replaces the original dancer in <Video 1>, performing the exact same full-body dance choreography, footwork, timing, framing, and studio environment while keeping <Audio 1> completely unchanged.',
    '',
    'retention_analysis:',
    '<Picture 1>: identity_and_outfit - exact face, hair, body proportions, clothing, and shoes of <Subject 1>.',
    '<Video 1>: motion_camera_and_scene - exact full-body dance choreography, footwork, arm gestures, rhythm, timing, camera framing, lighting, and background environment.',
    '<Audio 1>: fully_copy - exact original music soundtrack of <Video 1>, preserving melody, beat, vocals, and timing unchanged from start to finish.',
    '',
    'detailed_description:',
    'Live-action vertical studio dance footage with natural lighting, crisp fabric and skin texture, and smooth 24fps motion.',
    '[Shot 1] From the very first frame to the last, <Subject 1> stands directly on the studio floor in the exact position of the dancer from <Video 1>, performing the full-body choreography, footwork, hip and torso sway, hand gestures, head movement, and rhythmic energy of <Video 1> in exact synchronization with the beat. <Subject 1> keeps natural, expressive dance energy without miming words, and the camera framing, studio lighting, and background match <Video 1> continuously throughout the clip.',
    '',
    'overall_soundscape:',
    '<Audio 1> plays continuously in exact synchronization with the choreography.',
    '',
    'non_diegetic_music:',
    '<Audio 1> unchanged from start to finish.',
  ].join('\n');
}

export interface DanceSegmentPlanInput {
  /** Requested total duration before clamping. */
  requestedDuration: number;
  /** Number of distinct source images to alternate across. */
  imageCount: number;
  /** Reference dance video length in seconds. Caps the montage. */
  presetMaxDuration: number;
  /** When true, force a single unsplit clip when duration allows. */
  singleClip?: boolean;
  /** Rendering engine. Defaults to 'minimax-h3' (124+17n @ 24fps grid, <=15.08s/clip). */
  engine?: 'minimax-h3' | 'wan';
}

export interface DanceSegmentPlan {
  /** Final clamped total duration the montage will play for. */
  duration: number;
  /** Number of clips the montage will be split into. */
  segmentCount: number;
  /** Length of each clip in seconds. */
  segmentDuration: number;
  /** Exact per-clip frame count on the engine's native frame grid (MiniMax H3: 124 + 17n @ 24fps). */
  segmentFrames?: number;
}

const H3_DANCE_MIN_FRAMES = 124;
const H3_DANCE_FRAME_STEP = 17;
const H3_DANCE_MAX_FRAMES = 362;
const H3_DANCE_MAX_STEPS = Math.floor((H3_DANCE_MAX_FRAMES - H3_DANCE_MIN_FRAMES) / H3_DANCE_FRAME_STEP);
const H3_DANCE_MIN_SEGMENT_SECONDS = H3_DANCE_MIN_FRAMES / DANCE_MONTAGE_FPS;
const H3_DANCE_MAX_CLIP_SECONDS = H3_DANCE_MAX_FRAMES / DANCE_MONTAGE_FPS;
const H3_DANCE_PREFERRED_SEGMENT_SECONDS = 243 / DANCE_MONTAGE_FPS;
const WAN_DANCE_MAX_CLIP_SECONDS = 20;

export function normalizeDanceMontageDurationArg(requestedDuration: number | null): number | undefined {
  if (typeof requestedDuration !== 'number' || !Number.isFinite(requestedDuration)) return undefined;
  return Math.min(DANCE_MONTAGE_MAX_DURATION_SECONDS, Math.max(8, requestedDuration));
}

/**
 * Pure planning logic for dance montage segmenting.
 *
 * Shared so hosted workflows, tests, and chat all preserve the same duration
 * clamping, image-count bounds, and engine-native frame alignment.
 */
export function planDanceMontageSegments(input: DanceSegmentPlanInput): DanceSegmentPlan {
  const { singleClip = false, engine = 'minimax-h3' } = input;
  const imageCount = Math.max(1, Math.floor(input.imageCount || 1));
  const capDuration = Math.min(
    input.requestedDuration,
    input.presetMaxDuration,
    DANCE_MONTAGE_MAX_DURATION_SECONDS,
  );

  if (engine === 'wan') {
    const maxForMinDuration = Math.max(
      1,
      Math.floor(capDuration / DANCE_MONTAGE_MIN_SEGMENT_DURATION_SECONDS),
    );
    let segmentCount: number;
    if (singleClip && capDuration <= WAN_DANCE_MAX_CLIP_SECONDS) {
      segmentCount = 1;
    } else {
      const effectiveImageCount = Math.min(imageCount, maxForMinDuration);
      const minRequired = Math.max(
        effectiveImageCount,
        Math.ceil(capDuration / WAN_DANCE_MAX_CLIP_SECONDS),
      );
      const preferredCount = Math.ceil(capDuration / DANCE_MONTAGE_PREFERRED_SEGMENT_DURATION_SECONDS);
      segmentCount = Math.min(maxForMinDuration, Math.max(minRequired, preferredCount));
    }

    const segmentDuration = Math.max(
      DANCE_MONTAGE_MIN_SEGMENT_DURATION_SECONDS,
      Math.min(WAN_DANCE_MAX_CLIP_SECONDS, Math.floor((capDuration / segmentCount) * 4) / 4),
    );
    const duration = Math.round(segmentDuration * segmentCount * 1000) / 1000;
    return { duration, segmentCount, segmentDuration };
  }

  // MiniMax H3 Ref2VA: plan strictly on the 124 + 17n @ 24fps frame grid so
  // quote frames, rendered frames, reference cuts, and stitched audio stay locked.
  const maxForMinDuration = Math.max(
    1,
    Math.floor((capDuration * DANCE_MONTAGE_FPS + 1e-6) / H3_DANCE_MIN_FRAMES),
  );
  let segmentCount: number;
  if (singleClip && capDuration <= H3_DANCE_MAX_CLIP_SECONDS + 1e-6) {
    segmentCount = 1;
  } else {
    const effectiveImageCount = Math.min(imageCount, maxForMinDuration);
    const minForMaxClip = Math.max(
      1,
      Math.ceil((capDuration * DANCE_MONTAGE_FPS - 1e-6) / H3_DANCE_MAX_FRAMES),
    );
    const minRequired = Math.max(effectiveImageCount, minForMaxClip);
    const preferredCount = Math.max(
      1,
      Math.ceil((capDuration - 1e-6) / H3_DANCE_PREFERRED_SEGMENT_SECONDS),
    );
    segmentCount = Math.min(maxForMinDuration, Math.max(minRequired, preferredCount));
  }

  const maxFramesPerSegment = Math.floor((capDuration * DANCE_MONTAGE_FPS + 1e-6) / segmentCount);
  const gridSteps = Math.max(
    0,
    Math.min(H3_DANCE_MAX_STEPS, Math.floor((maxFramesPerSegment - H3_DANCE_MIN_FRAMES) / H3_DANCE_FRAME_STEP)),
  );
  const segmentFrames = H3_DANCE_MIN_FRAMES + gridSteps * H3_DANCE_FRAME_STEP;
  const segmentDuration = Math.round((segmentFrames / DANCE_MONTAGE_FPS) * 1000) / 1000;
  const duration = Math.round(((segmentFrames * segmentCount) / DANCE_MONTAGE_FPS) * 1000) / 1000;

  return { duration, segmentCount, segmentDuration, segmentFrames };
}
