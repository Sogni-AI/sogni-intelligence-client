/**
 * Alibaba HappyWan & HappyWan Prime loose-reference limits and reference task
 * type helpers shared by chat, hosted runtimes, and CLI consumers. Native
 * first/last-frame anchors are a separate mode and must not be mixed with
 * loose Image/Video/Audio references or explicit referenceTaskType modes.
 */

import {
  HAPPYWAN_REFERENCE_TASK_TYPES,
  type HappywanReferenceTaskType,
} from '../../media/videoSettings.js';

export { HAPPYWAN_REFERENCE_TASK_TYPES };
export type { HappywanReferenceTaskType };

export interface HappywanReferenceLimits {
  readonly images: number;
  readonly videos: number;
  readonly audios: number;
  readonly files: number;
  readonly links: number;
  readonly total: number;
}

export const HAPPYWAN_LOOSE_REFERENCE_LIMITS: HappywanReferenceLimits = Object.freeze({
  images: 50,
  videos: 10,
  audios: 10,
  files: 0,
  links: 0,
  total: 70,
});

export const HAPPYWAN_REFERENCE_DURATION_LIMITS = Object.freeze({
  minimum: 2,
  maximum: 45,
  totalMaximum: 45,
});

export type HappywanReferenceLimitKind = keyof HappywanReferenceLimits;

export class HappywanReferenceLimitError extends Error {
  readonly code = 'happywan_reference_limit_exceeded' as const;
  readonly limitKind: HappywanReferenceLimitKind;
  readonly requestedCount: number;
  readonly maxCount: number;

  constructor(
    limitKind: HappywanReferenceLimitKind,
    requestedCount: number,
    maxCount: number,
  ) {
    const label = limitKind === 'total'
      ? 'total references'
      : `${limitKind.slice(0, -1)} references`;
    super(
      maxCount === 0
        ? `HappyWan does not support ${label}; this request included ${requestedCount}. No media was generated.`
        : `HappyWan can use up to ${maxCount} ${label} per video; this request included ${requestedCount}. ` +
          'No media was generated. Please choose fewer references or split the story into multiple clips.',
    );
    this.name = 'HappywanReferenceLimitError';
    this.limitKind = limitKind;
    this.requestedCount = requestedCount;
    this.maxCount = maxCount;
  }
}

export class HappywanReferenceDurationError extends Error {
  readonly code = 'happywan_reference_duration_invalid' as const;
  readonly modality: 'video' | 'audio';

  constructor(modality: 'video' | 'audio', message: string) {
    super(`HappyWan reference ${modality} duration is invalid: ${message}`);
    this.name = 'HappywanReferenceDurationError';
    this.modality = modality;
  }
}

export class HappywanReferenceTaskTypeError extends Error {
  readonly code = 'happywan_reference_task_type_invalid' as const;

  constructor(message: string) {
    super(message);
    this.name = 'HappywanReferenceTaskTypeError';
  }
}

export interface HappywanReferenceCounts {
  readonly images: number;
  readonly videos: number;
  readonly audios: number;
  readonly files?: number;
  readonly links?: number;
  readonly hasFrameAnchor?: boolean;
}

/** Validate per-modality limits, total cap (70), zero file/link support, and frame-anchor exclusivity. */
export function validateHappywanReferenceCounts(counts: HappywanReferenceCounts): void {
  const images = Math.max(0, Math.floor(counts.images));
  const videos = Math.max(0, Math.floor(counts.videos));
  const audios = Math.max(0, Math.floor(counts.audios));
  const files = Math.max(0, Math.floor(counts.files ?? 0));
  const links = Math.max(0, Math.floor(counts.links ?? 0));

  if (files > HAPPYWAN_LOOSE_REFERENCE_LIMITS.files) {
    throw new HappywanReferenceLimitError('files', files, HAPPYWAN_LOOSE_REFERENCE_LIMITS.files);
  }
  if (links > HAPPYWAN_LOOSE_REFERENCE_LIMITS.links) {
    throw new HappywanReferenceLimitError('links', links, HAPPYWAN_LOOSE_REFERENCE_LIMITS.links);
  }
  if (counts.hasFrameAnchor && (images > 0 || videos > 0 || audios > 0)) {
    throw new HappywanReferenceTaskTypeError(
      'HappyWan first/last-frame anchors cannot be combined with loose image, video, or audio references.',
    );
  }
  if (images > HAPPYWAN_LOOSE_REFERENCE_LIMITS.images) {
    throw new HappywanReferenceLimitError('images', images, HAPPYWAN_LOOSE_REFERENCE_LIMITS.images);
  }
  if (videos > HAPPYWAN_LOOSE_REFERENCE_LIMITS.videos) {
    throw new HappywanReferenceLimitError('videos', videos, HAPPYWAN_LOOSE_REFERENCE_LIMITS.videos);
  }
  if (audios > HAPPYWAN_LOOSE_REFERENCE_LIMITS.audios) {
    throw new HappywanReferenceLimitError('audios', audios, HAPPYWAN_LOOSE_REFERENCE_LIMITS.audios);
  }
  const total = images + videos + audios;
  if (total > HAPPYWAN_LOOSE_REFERENCE_LIMITS.total) {
    throw new HappywanReferenceLimitError('total', total, HAPPYWAN_LOOSE_REFERENCE_LIMITS.total);
  }
}

/**
 * Validate every known reference video/audio duration before dispatch (each 2-45s,
 * total <= 45s per modality). URL-only references may lack local metadata.
 */
export function validateHappywanReferenceDurations(
  modality: 'video' | 'audio',
  durations: ReadonlyArray<number | undefined>,
): void {
  const known = durations.filter(
    (duration): duration is number => typeof duration === 'number' && Number.isFinite(duration),
  );
  for (const duration of known) {
    if (
      duration < HAPPYWAN_REFERENCE_DURATION_LIMITS.minimum ||
      duration > HAPPYWAN_REFERENCE_DURATION_LIMITS.maximum
    ) {
      throw new HappywanReferenceDurationError(
        modality,
        `each clip must be 2-45 seconds; received ${duration.toFixed(2)} seconds`,
      );
    }
  }
  const total = known.reduce((sum, duration) => sum + duration, 0);
  if (total > HAPPYWAN_REFERENCE_DURATION_LIMITS.totalMaximum) {
    throw new HappywanReferenceDurationError(
      modality,
      `all clips together must be at most 45 seconds; received ${total.toFixed(2)} seconds`,
    );
  }
}

export function normalizeHappywanReferenceTaskType(
  value: unknown,
): HappywanReferenceTaskType | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') {
    throw new HappywanReferenceTaskTypeError(
      'HappyWan referenceTaskType must be one of "reference", "edit", or "extend".',
    );
  }
  const normalized = value.trim().toLowerCase();
  if (normalized === 'reference' || normalized === 'edit' || normalized === 'extend') {
    return normalized;
  }
  throw new HappywanReferenceTaskTypeError(
    `HappyWan referenceTaskType must be one of "reference", "edit", or "extend"; received "${value}".`,
  );
}

export interface ResolveHappywanReferenceTaskTypeInput {
  readonly referenceTaskType?: unknown;
  readonly hasFrameAnchor?: boolean;
  readonly imageReferences?: number;
  readonly videoReferences?: number;
  readonly audioReferences?: number;
}

/**
 * Resolve and validate HappyWan's `referenceTaskType`:
 * - T2V and first/last-frame requests omit it (`undefined` -> Alibaba `auto`).
 * - Loose references without an explicit task type default to `'reference'`.
 * - `'edit'` and `'extend'` require at least one reference video and cannot combine with frame anchors.
 */
export function resolveHappywanReferenceTaskType(
  input: ResolveHappywanReferenceTaskTypeInput,
): HappywanReferenceTaskType | undefined {
  const explicit = normalizeHappywanReferenceTaskType(input.referenceTaskType);
  const images = Math.max(0, Math.floor(input.imageReferences ?? 0));
  const videos = Math.max(0, Math.floor(input.videoReferences ?? 0));
  const audios = Math.max(0, Math.floor(input.audioReferences ?? 0));
  const hasLooseReferences = images > 0 || videos > 0 || audios > 0;

  if (input.hasFrameAnchor) {
    if (hasLooseReferences) {
      throw new HappywanReferenceTaskTypeError(
        'HappyWan first/last-frame anchors cannot be combined with loose image, video, or audio references.',
      );
    }
    if (explicit) {
      throw new HappywanReferenceTaskTypeError(
        `HappyWan referenceTaskType="${explicit}" cannot be combined with first/last-frame anchors.`,
      );
    }
    return undefined;
  }

  if (explicit === 'edit' || explicit === 'extend') {
    if (videos < 1) {
      throw new HappywanReferenceTaskTypeError(
        `HappyWan referenceTaskType="${explicit}" requires at least one reference video.`,
      );
    }
    return explicit;
  }

  if (explicit === 'reference') {
    if (!hasLooseReferences) {
      throw new HappywanReferenceTaskTypeError(
        'HappyWan referenceTaskType="reference" requires at least one loose image, video, or audio reference.',
      );
    }
    return 'reference';
  }

  return hasLooseReferences ? 'reference' : undefined;
}
