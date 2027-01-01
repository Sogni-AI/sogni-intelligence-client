/**
 * Render-fidelity capabilities: what each model and operation accepts, declared as data.
 *
 * One declaration per family drives the whole shared fidelity contract in
 * `renderFidelity.ts`: the frozen input record, the structural draft checks, the
 * final-payload check and the reference roster the independent verifier reads.
 * A new family gets every guard by adding a declaration here; nothing else in the
 * contract branches on a model name.
 *
 * Every field is a real renderer difference: native label grammar, slot caps,
 * frame anchors versus loose references, H3 keyframes and soundtrack ordinals,
 * Seedance 2.0's audio-needs-a-visual rule, Wan's document-or-link context,
 * whether a separate negative field exists, and the output shape.
 */
import { resolveImagePromptAuthoringProfile } from './imagePrompt.js';
import {
  isRegisteredLooseReferenceVideoModelId,
  resolveRegisteredVideoModelFamily,
} from '../utils/videoModelIds.js';
import { getSeedanceReferenceLimits } from '../tools/shared/seedanceReferences.js';
import { isSeedance25VideoModelId, isSeedance26VideoModelId, resolveSeedanceVideoModelId, SEEDANCE_VIDEO_MODEL_IDS } from '../utils/seedanceModelIds.js';
import { isMinimaxH3AudioGuideModelId } from '../media/videoSettings.js';
import { MINIMAX_H3_MAX_KEYFRAMES, minimaxH3KeyframeWorkflow } from '../media/minimaxH3Keyframes.js';

export type FidelityKind = 'image' | 'video' | 'audio' | 'document' | 'link';

/**
 * What a selected asset does in the render.
 * - `first_frame` / `last_frame` / `keyframe`: positional anchors, bound by position or time.
 * - `reference`: a loose reference the prompt addresses by its native label.
 * - `source_video`: the clip being edited, extended or continued.
 * - `audio`: a sound or music track; `voice`: a speaker identity (LTX 2.3 Audio ID).
 * - `base` / `donor`: an image edit's picture being edited, and pictures supplying content.
 */
export type FidelityRole =
  | 'first_frame'
  | 'last_frame'
  | 'keyframe'
  | 'reference'
  | 'source_video'
  | 'audio'
  | 'voice'
  | 'base'
  | 'donor';

export type FidelityOperation = 'generate' | 'edit' | 'video';

/** The writer's output shape for this destination. */
export type FidelityOutput = 'native-script' | 'h3-sections' | 'caption' | 'prompt' | 'positive_negative';

export interface FidelityKindDeclaration {
  readonly roles: readonly FidelityRole[];
  readonly max: number;
  /** Native label grammar; `{n}` is the 1-based ordinal within the kind. Absent: addressed by position or prose. */
  readonly label?: string;
}

export interface FidelityCapabilities {
  readonly family: string;
  /** The model's name as artists see it, for messages (e.g. "Seedance 2.5 Flash"). */
  readonly displayName: string;
  readonly operation: FidelityOperation;
  readonly kinds: Readonly<Partial<Record<FidelityKind, FidelityKindDeclaration>>>;
  /** Combined cap across image, video and audio inputs (keyframes and document/link context excluded). */
  readonly maxTotal: number;
  /** Roles whose native label must appear in the written prompt. */
  readonly labelledRoles: readonly FidelityRole[];
  /** Frame anchors and loose references are separate, incompatible modes. */
  readonly anchorsExcludeReferences: boolean;
  /** A last frame needs a first frame. */
  readonly lastFrameNeedsFirst: boolean;
  /** Kinds that cannot be selected together. */
  readonly exclusiveKinds: readonly (readonly [FidelityKind, FidelityKind])[];
  /** An audio reference needs an image or video reference beside it. */
  readonly audioNeedsVisual: boolean;
  /** Intermediate keyframes accepted, bound by time. */
  readonly maxKeyframes: number;
  /** Audio references may carry a start offset. */
  readonly audioOffsets: boolean;
  /** A video flagged as carrying its soundtrack takes an Audio ordinal before standalone audio. */
  readonly soundtracksTakeAudioOrdinals: boolean;
  /** The destination has a separate negative field, so exclusions belong there. */
  readonly negativeField: boolean;
  readonly output: FidelityOutput;
  readonly maxPromptCharacters?: number;
}

export class FidelityUnsupportedModelError extends Error {
  readonly code = 'fidelity_unsupported_model' as const;
  constructor(readonly model: string, readonly operation: FidelityOperation) {
    super(`No render-fidelity capabilities are declared for ${model} (${operation}). Declare them before checking its writer.`);
    this.name = 'FidelityUnsupportedModelError';
  }
}

/** Writers that look at selected pictures, and how many they can see in one request. */
export const FIDELITY_WRITER_IMAGE_CAPACITY: Readonly<Record<string, number>> = Object.freeze({
  'deepseek-v4-flash-vision-exp-dspark-1m': 8,
  'deepseek-v4.1-flash-1214-exl3-2.9bpw-1m': 8,
});

const NONE: Omit<FidelityCapabilities, 'family' | 'displayName' | 'operation' | 'kinds' | 'maxTotal' | 'negativeField' | 'output'> = {
  labelledRoles: [],
  anchorsExcludeReferences: false,
  lastFrameNeedsFirst: false,
  exclusiveKinds: [],
  audioNeedsVisual: false,
  maxKeyframes: 0,
  audioOffsets: false,
  soundtracksTakeAudioOrdinals: false,
};

/** Kinds that count toward `maxTotal`; a document or link is context, not a media reference. */
export const FIDELITY_MEDIA_KINDS: readonly FidelityKind[] = ['image', 'video', 'audio'];

function total(kinds: FidelityCapabilities['kinds']): number {
  return FIDELITY_MEDIA_KINDS.reduce((sum, kind) => sum + (kinds[kind]?.max ?? 0), 0);
}

function declare(capabilities: Omit<FidelityCapabilities, 'maxTotal'> & { maxTotal?: number }): FidelityCapabilities {
  return Object.freeze({ ...capabilities, maxTotal: capabilities.maxTotal ?? total(capabilities.kinds) });
}

const WAN3_ENHANCED = new Set(['wan3-enhanced', 'wan3.0-enhanced', 'wan3-spicy', 'wan3.0-spicy', 'wan3.0-spicy-video']);

function happywan(model: string): FidelityCapabilities {
  const normalized = model.trim().toLowerCase().replace(/[\s_.]+/g, '-');
  const prime = normalized.includes('prime') || normalized.includes('fast') || normalized.includes('turbo');
  const uncensored = normalized.includes('uncensored') || normalized.includes('spicy');
  const displayName = prime
    ? (uncensored ? 'HappyWan Prime Uncensored' : 'HappyWan Prime')
    : (uncensored ? 'HappyWan Uncensored' : 'HappyWan');
  return declare({
    ...NONE,
    family: 'happywan',
    displayName,
    operation: 'video',
    kinds: {
      image: { roles: ['first_frame', 'last_frame', 'reference'], max: 50, label: 'Image {n}' },
      video: { roles: ['reference', 'source_video'], max: 10, label: 'Video {n}' },
      audio: { roles: ['reference'], max: 10, label: 'Audio {n}' },
    },
    maxTotal: 70,
    labelledRoles: ['reference'],
    anchorsExcludeReferences: true,
    lastFrameNeedsFirst: false,
    negativeField: false,
    output: 'native-script',
    maxPromptCharacters: 25_000,
  });
}

function wan3(model: string): FidelityCapabilities {
  // Enhanced (Spicy) conditions on an end frame alone and takes no document or link context.
  const enhanced = WAN3_ENHANCED.has(model.trim().toLowerCase());
  return declare({
    ...NONE,
    family: enhanced ? 'wan3-enhanced' : 'wan3',
    displayName: enhanced ? 'Wan 3 Enhanced' : 'Wan 3',
    operation: 'video',
    kinds: {
      image: { roles: ['first_frame', 'last_frame', 'reference'], max: 10, label: 'Image {n}' },
      video: { roles: ['reference'], max: 5, label: 'Video {n}' },
      audio: { roles: ['reference'], max: 5, label: 'Audio {n}' },
      ...(enhanced ? {} : {
        document: { roles: ['reference'], max: 1 },
        link: { roles: ['reference'], max: 1 },
      }),
    },
    labelledRoles: ['reference'],
    anchorsExcludeReferences: true,
    lastFrameNeedsFirst: !enhanced,
    exclusiveKinds: enhanced ? [] : [['document', 'link']],
    negativeField: false,
    output: 'native-script',
    maxPromptCharacters: 20_000,
  });
}

function seedance(model: string): FidelityCapabilities {
  const caps = getSeedanceReferenceLimits(model);
  const resolved = resolveSeedanceVideoModelId(model);
  const flash25 = resolved === SEEDANCE_VIDEO_MODEL_IDS.v25Flash || resolved === SEEDANCE_VIDEO_MODEL_IDS.v25FlashUncensored;
  const flash26 = resolved === SEEDANCE_VIDEO_MODEL_IDS.v26Flash || resolved === SEEDANCE_VIDEO_MODEL_IDS.v26FlashUncensored;
  const is26 = isSeedance26VideoModelId(model);
  const is25 = isSeedance25VideoModelId(model);
  return declare({
    ...NONE,
    family: is26 ? 'seedance-2.6' : is25 ? 'seedance-2.5' : 'seedance-2.0',
    displayName: flash26
      ? 'Seedance 2.6 Flash'
      : is26
        ? 'Seedance 2.6'
        : flash25
          ? 'Seedance 2.5 Flash'
          : is25
            ? 'Seedance 2.5'
            : 'Seedance 2.0',
    operation: 'video',
    kinds: {
      image: { roles: ['first_frame', 'last_frame', 'reference'], max: caps.images, label: '@Image{n}' },
      video: { roles: ['reference'], max: caps.videos, label: '@Video{n}' },
      audio: { roles: ['reference'], max: caps.audios, label: '@Audio{n}' },
    },
    maxTotal: caps.assets,
    labelledRoles: ['reference'],
    anchorsExcludeReferences: true,
    audioNeedsVisual: !is25 && !is26,
    negativeField: false,
    output: 'native-script',
  });
}

function minimaxH3(model: string): FidelityCapabilities {
  if (isRegisteredLooseReferenceVideoModelId(model)) {
    // Ref2VA (Prism, Singularity V3, FastH3 Omni, two-stage): every input is a labelled loose reference,
    // plus timed keyframes where the workflow takes them.
    return declare({
      ...NONE,
      family: 'minimax-h3-ref2va',
      displayName: 'MiniMax H3 Ref2VA',
      operation: 'video',
      kinds: {
        image: { roles: ['reference', 'keyframe'], max: 9, label: '<Picture {n}>' },
        video: { roles: ['reference'], max: 3, label: '<Video {n}>' },
        audio: { roles: ['reference'], max: 3, label: '<Audio {n}>' },
      },
      maxTotal: 12,
      labelledRoles: ['reference'],
      maxKeyframes: minimaxH3KeyframeWorkflow(model) ? MINIMAX_H3_MAX_KEYFRAMES : 0,
      soundtracksTakeAudioOrdinals: true,
      negativeField: false,
      output: 'h3-sections',
    });
  }
  // FL2VA: frame anchors, timed keyframes, a guide track and video continuation.
  return declare({
    ...NONE,
    family: 'minimax-h3-fl2va',
    displayName: 'MiniMax H3',
    operation: 'video',
    kinds: {
      image: { roles: ['first_frame', 'last_frame', 'keyframe'], max: 2 },
      video: { roles: ['source_video'], max: 1 },
      audio: { roles: ['audio'], max: 1 },
    },
    maxKeyframes: minimaxH3KeyframeWorkflow(model) ? MINIMAX_H3_MAX_KEYFRAMES : 0,
    audioOffsets: isMinimaxH3AudioGuideModelId(model),
    negativeField: false,
    output: 'h3-sections',
  });
}

function happyhorse(model: string): FidelityCapabilities {
  const normalized = model.trim().toLowerCase();
  const references = normalized.endsWith('-r2v');
  return declare({
    ...NONE,
    family: 'happyhorse-1.1',
    displayName: 'HappyHorse 1.1',
    operation: 'video',
    kinds: references
      ? { image: { roles: ['reference'], max: 9, label: '[Image {n}]' } }
      : normalized.endsWith('-i2v') ? { image: { roles: ['first_frame'], max: 1 } } : {},
    labelledRoles: ['reference'],
    negativeField: false,
    output: 'native-script',
  });
}

/**
 * LTX and Wan 2.2: positional frames, a source track or clip, and a separate negative field.
 * One audio input on each (LTX 2.3 takes it as a track or as a speaker's voice); Wan 2.2's
 * workflows (FLF, S2V, Animate) each take two inputs at most.
 */
function positional(family: 'ltx25' | 'ltx23' | 'ltx2' | 'wan22'): FidelityCapabilities {
  return declare({
    ...NONE,
    family,
    displayName: { ltx25: 'LTX 2.5', ltx23: 'LTX 2.3', ltx2: 'LTX 2', wan22: 'Wan 2.2' }[family],
    operation: 'video',
    kinds: {
      image: { roles: ['first_frame', 'last_frame'], max: 2 },
      video: { roles: ['source_video'], max: 1 },
      audio: { roles: family === 'ltx23' ? ['audio', 'voice'] : ['audio'], max: 1 },
    },
    ...(family === 'wan22' ? { maxTotal: 2 } : {}),
    negativeField: true,
    output: 'caption',
  });
}

function image(model: string, operation: 'generate' | 'edit'): FidelityCapabilities {
  const profile = resolveImagePromptAuthoringProfile(model, operation);
  if (!profile) throw new FidelityUnsupportedModelError(model, operation);
  const max = operation === 'edit' ? profile.maxReferenceImages ?? 0 : 0;
  return declare({
    ...NONE,
    family: profile.id,
    displayName: profile.modelTitle,
    operation,
    // Edit prompts address pictures in prose, so roles are checked by the independent verifier.
    kinds: max ? { image: { roles: ['base', 'donor'], max } } : {},
    negativeField: profile.outputFormat === 'positive_negative',
    output: profile.outputFormat,
  });
}

/** The declared capabilities of `model` for `operation`. Throws for an undeclared family. */
export function resolveFidelityCapabilities(model: string, operation: FidelityOperation): FidelityCapabilities {
  if (operation !== 'video') return image(model, operation);
  switch (resolveRegisteredVideoModelFamily(model)) {
    case 'wan3': return wan3(model);
    case 'pixverse': return declare({
      ...NONE,
      family: 'pixverse',
      displayName: 'PixVerse V7',
      operation: 'video',
      kinds: {
        image: { roles: ['first_frame', 'reference'], max: 30, label: '@Image{n} ' },
        video: { roles: ['reference'], max: 5, label: '@Video{n} ' },
        audio: { roles: ['reference'], max: 5, label: '@Audio{n} ' },
      },
      maxTotal: 40,
      labelledRoles: ['reference'],
      anchorsExcludeReferences: true,
      negativeField: false,
      output: 'native-script',
      maxPromptCharacters: 20_000,
    });
    case 'happywan': return happywan(model);
    case 'seedance': return seedance(model);
    case 'minimax-h3': return minimaxH3(model);
    case 'happyhorse-1.1': return happyhorse(model);
    case 'ltx25': return positional('ltx25');
    case 'ltx23': return positional('ltx23');
    case 'ltx2': return positional('ltx2');
    case 'wan22': return positional('wan22');
    default: throw new FidelityUnsupportedModelError(model, operation);
  }
}
