/**
 * The shared render-fidelity contract. Every surface that lets a writer rewrite an
 * artist's prompt before a paid image or video render uses these functions:
 *
 * 1. `freezeFidelityRequest` before the writer runs: the selected assets (stable ids,
 *    order, roles), the artist's own words, negative field, typed literals and
 *    billable settings, checked against the model's declared capabilities.
 * 2. `checkFidelityDraft` on each draft: structural checks against the frozen record
 *    (finished reply, output shape, every labelled slot bound, no renumbered or
 *    invented label, negative field kept whole, typed literals present).
 * 3. `runFidelityCheckedRewrite`: structure, then one independent model comparison
 *    (fidelityVerifier.ts); a failure goes back to the writer once with the reasons,
 *    then to the artist for review. Nothing here submits a render.
 * 4. `assertFidelityPayload` on the final billable payload: the same inputs, model,
 *    settings and the exact verified text, or the render stops.
 *
 * Family differences come only from `fidelityCapabilities.ts`. Meaning (who does
 * what, what is excluded, what must appear) is never read from the artist's words by
 * code: the independent verifier decides it, and code checks only machine syntax and
 * exact identity.
 */
import {
  FIDELITY_MEDIA_KINDS,
  FIDELITY_WRITER_IMAGE_CAPACITY,
  resolveFidelityCapabilities,
  type FidelityCapabilities,
  type FidelityKind,
  type FidelityOperation,
  type FidelityRole,
} from './fidelityCapabilities.js';
import {
  buildFidelityVerifierRequest,
  fidelitySourceSegments,
  FidelityVerdictError,
  readFidelityVerdict,
  type FidelityCompletion,
  type FidelityVerifierRequest,
} from './fidelityVerifier.js';

export * from './fidelityCapabilities.js';
export * from './fidelityVerifier.js';

/**
 * What one independent check can judge whole: the verifier answers one row per sentence,
 * input and negative field within its output budget (the row cap keeps it under 8,192 tokens).
 * Surfaces send the request being rendered, not a whole conversation (prior turns go in `brief`).
 */
export const FIDELITY_LIMITS = Object.freeze({
  sourceCharacters: 8_000,
  briefCharacters: 4_000,
  draftCharacters: 24_000,
  verdictRows: 48,
});

export interface FidelitySlot {
  /** Stable identity of the selected asset (upload id, content hash or URL), the same at capture and dispatch. */
  readonly id: string;
  readonly kind: FidelityKind;
  readonly role: FidelityRole;
  /** The artist's name or description for this asset (persona name, typed subject), if any. */
  readonly subject?: string;
  /** Keyframe time, or an audio guide's start offset, in seconds. */
  readonly atSeconds?: number;
  /** A video whose soundtrack is also used (H3 numbers it as an Audio reference). */
  readonly soundtrack?: boolean;
}

export interface FidelityRequest {
  readonly model: string;
  readonly operation: FidelityOperation;
  /**
   * The artist's own words, exactly as typed. In a conversation, every artist turn in order,
   * joined by a blank line. Never host-generated labels, notes, an agent's paraphrase or earlier drafts.
   */
  readonly source: string;
  /** What an assistant asked the writer for (an agent's tool prompt): context for the verifier, never the request itself. */
  readonly brief?: string;
  /**
   * The artist turns `source` is made of, in order; `source` must equal `turns.join('\n\n')`.
   * "Send my prompt as typed" may send the whole source or exactly one of these turns.
   */
  readonly turns?: readonly string[];
  /** Selected assets in the order the renderer receives them. */
  readonly slots: readonly FidelitySlot[];
  /** The artist's negative-field text, exactly as typed. */
  readonly negative?: string;
  /** Text from a typed field that must render verbatim (a MOSS text item, a lettering field). Never parsed from prose. */
  readonly requiredLiterals?: readonly string[];
  /** Billable settings that must not change between the check and submission. */
  readonly settings?: Readonly<Record<string, unknown>>;
}

/** A writer's draft. `finishReason` is the completion's, when the surface has it. */
export interface FidelityDraft {
  readonly prompt: string;
  readonly negativePrompt?: string;
  readonly finishReason?: string | null;
}

export interface FrozenFidelity {
  readonly request: FidelityRequest;
  readonly capabilities: FidelityCapabilities;
  /** Native label of each slot, in slot order; null where the slot is bound by position or prose. */
  readonly labels: readonly (string | null)[];
  /** Canonical serialization of the request, for exact comparison at dispatch. */
  readonly key: string;
  /**
   * Why the independent check cannot judge this request whole (FIDELITY_LIMITS). Such a request
   * renders as it did before the check existed: one writer call, no verifier, an 'unchecked' receipt.
   */
  readonly overLimits?: readonly string[];
}

/**
 * A, B, C and D are the audit's failure classes: a dropped reference, a renumbered or
 * substituted reference (including swapped roles), a lost or inverted exclusion, and a
 * malformed or unfinished reply. R is a requirement of the request lost or contradicted.
 * `unverified` means the independent comparison returned no usable verdict.
 */
export type FidelityIssueClass = 'A' | 'B' | 'C' | 'D' | 'R' | 'unverified';

export interface FidelityIssue {
  readonly class: FidelityIssueClass;
  /** `structure` for this module's checks, `verifier` for the independent comparison. */
  readonly by: 'structure' | 'verifier';
  readonly message: string;
  /** Exact draft text the finding points at, when there is one. */
  readonly evidence?: string;
}

/** The selected inputs cannot render as declared; ask the artist before any writer or render runs. */
export class FidelityInputError extends Error {
  readonly code = 'fidelity_input_invalid' as const;
  constructor(readonly issues: readonly FidelityIssue[]) {
    super(issues.map(issue => issue.message).join(' '));
    this.name = 'FidelityInputError';
  }
}

/** The draft or payload no longer matches what the artist asked for; hold for the artist before any charge. */
export class FidelityReviewRequired extends Error {
  readonly code = 'fidelity_review_required' as const;
  constructor(readonly issues: readonly FidelityIssue[], readonly draft?: FidelityDraft) {
    super(`The rewritten prompt needs the artist's review before rendering. ${issues.map(issue => issue.message).join(' ')}`);
    this.name = 'FidelityReviewRequired';
  }
}

// Canonical JSON makes holes, NaN, functions and class instances an explicit error instead of silent loss.
function canonical(value: unknown, path = 'request'): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new FidelityInputError([inputIssue(`${path} is not a finite number.`)]);
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    const items: string[] = [];
    for (let index = 0; index < value.length; index++) {
      if (!(index in value)) throw new FidelityInputError([inputIssue(`${path}[${index}] is missing.`)]);
      items.push(canonical(value[index], `${path}[${index}]`));
    }
    return `[${items.join(',')}]`;
  }
  if (value && typeof value === 'object' && Object.prototype.toString.call(value) === '[object Object]') {
    const prototype = Object.getPrototypeOf(value);
    // Plain objects only; one made in another realm (an iframe, a VM context) has a different Object.prototype.
    if (prototype === null || Object.getPrototypeOf(prototype) === null) {
      const entries = Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item !== undefined)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonical(item, `${path}.${key}`)}`).join(',')}}`;
    }
  }
  throw new FidelityInputError([inputIssue(`${path} cannot be recorded without loss.`)]);
}

function inputIssue(message: string, kind: FidelityIssueClass = 'A'): FidelityIssue {
  return { class: kind, by: 'structure', message };
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const item of Object.values(value)) deepFreeze(item);
    Object.freeze(value);
  }
  return value;
}

function nativeLabel(template: string | undefined, ordinal: number): string | null {
  return template ? template.replace('{n}', String(ordinal)) : null;
}

/**
 * Freezes the artist's request before any writer runs. Throws `FidelityInputError`
 * when the selection cannot render as declared, so the surface can ask the artist
 * without spending a writer call.
 */
export function freezeFidelityRequest(
  request: FidelityRequest,
  options: { writerModel?: string } = {},
): FrozenFidelity {
  const key = canonical(request);
  const snapshot = JSON.parse(key) as FidelityRequest;
  const issues: FidelityIssue[] = [];
  if (typeof snapshot.source !== 'string') issues.push(inputIssue('The artist request is missing.', 'D'));
  if (!Array.isArray(snapshot.slots)) throw new FidelityInputError([inputIssue('The selected inputs are missing.')]);
  const capabilities = resolveFidelityCapabilities(snapshot.model, snapshot.operation);
  const counts: Partial<Record<FidelityKind, number>> = {};
  const labelOrdinals: Partial<Record<FidelityKind, number>> = {};
  const anchors = new Set<FidelityRole>();
  const keyframeFrames = new Set<number>();
  let references = 0;
  const soundtracks = capabilities.soundtracksTakeAudioOrdinals
    ? snapshot.slots.filter(slot => slot?.kind === 'video' && slot.soundtrack === true).length
    : 0;

  const labels = snapshot.slots.map((slot: FidelitySlot, index: number): string | null => {
    const position = `Input ${index + 1}`;
    const declared = slot && capabilities.kinds[slot.kind];
    if (!slot || typeof slot.id !== 'string' || !slot.id.trim()) {
      issues.push(inputIssue(`${position} has no stable identity, so it could be lost or substituted.`));
      return null;
    }
    if (!declared || !declared.roles.includes(slot.role)) {
      issues.push(inputIssue(`${position} (${slot.kind} as ${slot.role}) is not an input ${capabilities.displayName} accepts.`, 'B'));
      return null;
    }
    if (slot.role === 'keyframe') {
      const frame = Math.round((slot.atSeconds ?? Number.NaN) * 24);
      if (!Number.isSafeInteger(frame) || frame <= 0 || keyframeFrames.has(frame)) {
        issues.push(inputIssue(`${position} needs its own keyframe time after the start.`, 'B'));
      }
      keyframeFrames.add(frame);
      return null;
    }
    counts[slot.kind] = (counts[slot.kind] ?? 0) + 1;
    if (counts[slot.kind]! > declared.max) {
      issues.push(inputIssue(`${capabilities.displayName} accepts at most ${declared.max} ${slot.kind} input(s); input ${index + 1} would be dropped.`));
    }
    if (slot.atSeconds !== undefined && !(slot.kind === 'audio' && capabilities.audioOffsets
      && Number.isFinite(slot.atSeconds) && slot.atSeconds >= 0)) {
      issues.push(inputIssue(`${position} carries an offset ${capabilities.displayName} cannot apply.`, 'B'));
    }
    if (slot.role === 'first_frame' || slot.role === 'last_frame') {
      if (anchors.has(slot.role)) issues.push(inputIssue(`Two inputs claim the ${slot.role.replace('_', ' ')}.`, 'B'));
      anchors.add(slot.role);
    }
    if (slot.role === 'reference') references++;
    if (!capabilities.labelledRoles.includes(slot.role)) return null;
    const ordinal = (labelOrdinals[slot.kind] ?? 0) + 1;
    labelOrdinals[slot.kind] = ordinal;
    return nativeLabel(declared.label, ordinal + (slot.kind === 'audio' ? soundtracks : 0));
  });

  const inputs = FIDELITY_MEDIA_KINDS.reduce((sum, kind) => sum + (counts[kind] ?? 0), 0);
  if (inputs > capabilities.maxTotal) {
    issues.push(inputIssue(`${capabilities.displayName} accepts at most ${capabilities.maxTotal} inputs together; ${inputs} were selected.`));
  }
  if (keyframeFrames.size > capabilities.maxKeyframes) {
    issues.push(inputIssue(`${capabilities.displayName} accepts at most ${capabilities.maxKeyframes} keyframes.`));
  }
  if (capabilities.anchorsExcludeReferences && anchors.size && references) {
    issues.push(inputIssue(`${capabilities.displayName} cannot combine frame anchors with loose references.`, 'B'));
  }
  if (capabilities.lastFrameNeedsFirst && anchors.has('last_frame') && !anchors.has('first_frame')) {
    issues.push(inputIssue(`${capabilities.displayName} needs a first frame with a last frame.`, 'B'));
  }
  for (const [a, b] of capabilities.exclusiveKinds) {
    if (counts[a] && counts[b]) issues.push(inputIssue(`${capabilities.displayName} takes a ${a} or a ${b}, not both.`));
  }
  if (capabilities.audioNeedsVisual && counts.audio && !counts.image && !counts.video) {
    issues.push(inputIssue(`${capabilities.displayName} needs a picture or video beside an audio reference.`));
  }
  if (snapshot.operation === 'edit' && !snapshot.slots.some(slot => slot?.role === 'base')) {
    issues.push(inputIssue('An image edit needs the picture being edited.'));
  }
  const writerCapacity = options.writerModel ? FIDELITY_WRITER_IMAGE_CAPACITY[options.writerModel] : undefined;
  const pictures = counts.image ?? 0;
  if (writerCapacity !== undefined && pictures > writerCapacity) {
    issues.push(inputIssue(`The writer can look at ${writerCapacity} pictures; ${pictures} were selected, so some would go unseen.`));
  }
  if (snapshot.turns !== undefined && (!Array.isArray(snapshot.turns) || snapshot.turns.join('\n\n') !== snapshot.source)) {
    issues.push(inputIssue("The artist's turns do not make up the request.", 'D'));
  }
  if (issues.length) throw new FidelityInputError(issues);
  // The verifier answers one row per sentence, input and negative field within a fixed output budget.
  // A request beyond these limits cannot be judged whole; it is not refused (it rendered before the
  // check existed): the run renders it as today, without the check, and says why.
  const rows = fidelitySourceSegments(snapshot.source ?? '').length + snapshot.slots.length + (snapshot.negative?.trim() ? 1 : 0);
  const overLimits: string[] = [];
  for (const [value, limit, name] of [
    [snapshot.source, FIDELITY_LIMITS.sourceCharacters, 'request'],
    [snapshot.brief, FIDELITY_LIMITS.briefCharacters, 'assistant brief'],
    [snapshot.negative, FIDELITY_LIMITS.sourceCharacters, 'negative field'],
  ] as const) {
    if (typeof value === 'string' && value.length > limit) overLimits.push(`${name} over ${limit} characters`);
  }
  if (rows > FIDELITY_LIMITS.verdictRows) overLimits.push(`${rows} verdict rows over ${FIDELITY_LIMITS.verdictRows}`);
  return deepFreeze({ request: snapshot, capabilities, labels, key, ...(overLimits.length ? { overLimits } : {}) });
}

// Paired quotation marks delimit literal dialogue and lettering; a label inside them is spoken text, not a binding.
// The same pairs and apostrophe rule as creative-agent's quotedLiterals, so both read a draft alike.
const QUOTE_PAIRS: Readonly<Record<string, string>> = { '"': '"', '“': '”', '‘': '’', "'": "'", '「': '」', '『': '』', '«': '»' };
const WORD_CHARACTER = /[\p{L}\p{N}]/u;

function maskQuoted(text: string): string {
  let masked = '';
  for (let index = 0; index < text.length; index++) {
    const close = QUOTE_PAIRS[text[index]];
    // An apostrophe inside a word (it's, the artist's) opens nothing.
    const opens = close && !(text[index] === "'" && WORD_CHARACTER.test(text[index - 1] ?? ''));
    let end = opens ? text.indexOf(close, index + 1) : -1;
    while (end >= 0 && close === "'" && WORD_CHARACTER.test(text[end + 1] ?? '')) end = text.indexOf(close, end + 1);
    if (end < 0) {
      masked += text[index];
      continue;
    }
    masked += ' '.repeat(end + 1 - index);
    index = end;
  }
  return masked;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Every native label in `text` for one kind, as ordinals, read with the declared grammar only. */
function labelOrdinalsIn(text: string, template: string): number[] {
  const [before, after] = template.split('{n}').map(escapeRegExp);
  // PixVerse labels end in a space, and the next word may be a number ("@Image1 2027 edition").
  const end = after?.trim() ? `${after}(?!\\d)` : `(?!\\d)${after}`;
  const pattern = new RegExp(`${before}(\\d+)${end}`, 'gu');
  // A label glued to a preceding letter or digit is part of another word; an @-handle
  // inside an email address or a longer handle is not a label either.
  const joined = template.startsWith('@') ? /[\w.%+-]/u : /[\p{L}\p{N}]/u;
  return [...text.matchAll(pattern)]
    .filter(match => !joined.test(text[match.index! - 1] ?? ''))
    .map(match => Number(match[1]));
}

function labelPresent(text: string, template: string, label: string): boolean {
  return labelOrdinalsIn(text, template).some(ordinal => nativeLabel(template, ordinal) === label);
}

function normalizeSpace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Upper bounds of a verifier request shared by the local and HTTP transports. */
export function fidelityDraftOverLimit(record: FrozenFidelity, draft: FidelityDraft): string | undefined {
  if (draft.prompt.length + (draft.negativePrompt?.length ?? 0) > FIDELITY_LIMITS.draftCharacters) {
    return 'draft exceeds verifier character limit';
  }
  const body = JSON.stringify({
    request: record.request,
    draft: { prompt: draft.prompt, ...(draft.negativePrompt ? { negativePrompt: draft.negativePrompt } : {}) },
  });
  return new TextEncoder().encode(body).byteLength > 64 * 1024 ? 'verification body exceeds 64 KiB' : undefined;
}

/** Structural checks of one draft against the frozen record. An empty list means the structure holds. */
export function checkFidelityDraft(record: FrozenFidelity, draft: FidelityDraft): FidelityIssue[] {
  const issues: FidelityIssue[] = [];
  const issue = (kind: FidelityIssueClass, message: string, evidence?: string) =>
    issues.push({ class: kind, by: 'structure', message, ...(evidence ? { evidence } : {}) });
  const { capabilities, request } = record;
  if (draft.finishReason != null && draft.finishReason !== 'stop') {
    issue('D', `The writer stopped before finishing (${draft.finishReason}).`);
  }
  if (typeof draft.prompt !== 'string' || !draft.prompt.trim()) {
    issue('D', 'The writer returned no prompt.');
    return issues;
  }
  if (draft.prompt.length + (draft.negativePrompt?.length ?? 0) > FIDELITY_LIMITS.draftCharacters) {
    issue('D', `The draft is longer than the independent check can judge (${FIDELITY_LIMITS.draftCharacters} characters).`);
  }
  if (capabilities.maxPromptCharacters && draft.prompt.length > capabilities.maxPromptCharacters) {
    issue('D', `The prompt is longer than ${capabilities.displayName} accepts (${capabilities.maxPromptCharacters} characters).`);
  }
  const negative = draft.negativePrompt?.trim() ?? '';
  if (!capabilities.negativeField && negative) {
    issue('D', `${capabilities.displayName} has no negative field, so a negative prompt would be dropped.`);
  }
  if (capabilities.negativeField && request.negative?.trim()
    && !normalizeSpace(negative).includes(normalizeSpace(request.negative))) {
    issue('C', "The negative field lost the artist's exclusions.", negative || undefined);
  }

  const unquoted = maskQuoted(draft.prompt);
  record.labels.forEach((label, index) => {
    const template = capabilities.kinds[request.slots[index].kind]?.label;
    if (label && template && !labelPresent(unquoted, template, label)) {
      issue('A', `Input ${index + 1} (${label}) is never bound in the prompt.`);
    }
  });
  for (const kind of Object.keys(capabilities.kinds) as FidelityKind[]) {
    const template = capabilities.kinds[kind]?.label;
    // A kind bound by position here (a first frame, a keyframe) may be named in prose; only labels are counted.
    const ofKind = request.slots.filter(slot => slot.kind === kind);
    if (!template || ofKind.some(slot => !capabilities.labelledRoles.includes(slot.role))) continue;
    const selected = new Set(record.labels.filter((label, index) => label && request.slots[index].kind === kind));
    // H3 numbers a video's soundtrack as an Audio reference; that label is selected too.
    if (kind === 'audio' && capabilities.soundtracksTakeAudioOrdinals) {
      const soundtracks = request.slots.filter(slot => slot.kind === 'video' && slot.soundtrack === true).length;
      for (let ordinal = 1; ordinal <= soundtracks; ordinal++) selected.add(nativeLabel(template, ordinal));
    }
    for (const ordinal of new Set(labelOrdinalsIn(unquoted, template))) {
      const label = nativeLabel(template, ordinal)!;
      if (!selected.has(label)) issue('B', `${label} names a ${kind} that was not selected.`, label);
    }
  }
  for (const literal of request.requiredLiterals ?? []) {
    if (literal && !draft.prompt.includes(literal)) issue('R', `The required text "${literal}" is missing.`);
  }
  return issues;
}

export interface FidelityAttempt {
  readonly draft: FidelityDraft;
  readonly issues: readonly FidelityIssue[];
  /** The independent comparison, when the structure held and it ran. */
  readonly verifier?: {
    readonly model: string;
    readonly latencyMs: number;
    readonly usage?: FidelityCompletion['usage'];
  };
}

export interface FidelityReceipt {
  readonly record: FrozenFidelity;
  readonly draft: Readonly<Pick<FidelityDraft, 'prompt' | 'negativePrompt'>>;
  /**
   * `verified`: a draft the independent check accepted. `as-typed`: the artist chose to send their own
   * words. `unchecked`: the request was beyond what one check can judge (record.overLimits), so it
   * renders as it did before the check existed; surfaces log it.
   */
  readonly kind: 'verified' | 'as-typed' | 'unchecked';
}

export type FidelityRunResult<T extends FidelityDraft> =
  | { readonly status: 'accepted'; readonly draft: T; readonly receipt: FidelityReceipt; readonly attempts: readonly FidelityAttempt[] }
  | {
      readonly status: 'review';
      readonly draft?: T;
      readonly issues: readonly FidelityIssue[];
      readonly attempts: readonly FidelityAttempt[];
      /** Says how many writer and verifier calls ran before the hold, which may already have used credits. */
      readonly notice: string;
    };

export interface FidelityRunOptions<T extends FidelityDraft> {
  readonly record: FrozenFidelity;
  /** Writes a draft. `feedback` is empty first, then carries the issues to correct on the single retry. */
  readonly write: (feedback: readonly FidelityIssue[]) => Promise<T>;
  /**
   * Where the verdict is read: exactly one of `verify` (this process sends the request to
   * FIDELITY_VERIFIER_MODEL and reads the raw completion, as the server does) or `judge` (a
   * client hands the frozen record and draft to the server route, which returns parsed issues).
   */
  readonly verify?: (request: FidelityVerifierRequest, signal?: AbortSignal) => Promise<FidelityCompletion>;
  readonly judge?: (record: FrozenFidelity, draft: Readonly<Pick<FidelityDraft, 'prompt' | 'negativePrompt'>>, signal?: AbortSignal) =>
    Promise<{ readonly issues: readonly FidelityIssue[]; readonly usage?: FidelityCompletion['usage'] }>;
  /** Cancels an in-flight check when the artist cancels; the surface's passThrough decides how it surfaces. */
  readonly signal?: AbortSignal;
  /**
   * Errors from `verify` that are not a missing verdict and must reach the caller as themselves:
   * the artist cancelled, or their payment was refused. Anything else holds the draft for the artist.
   */
  readonly passThrough?: (error: unknown) => boolean;
  readonly now?: () => number;
}

/** The sentence every hold shows: what ran before it, which may already have been billed. */
export function fidelityHoldNotice(attempts: readonly FidelityAttempt[]): string {
  const writers = attempts.length;
  const verifiers = attempts.filter(attempt => attempt.verifier).length;
  const times = (count: number) => (count === 1 ? 'once' : `${count} times`);
  return `Before this hold the writer ran ${times(writers)} and the independent check ${verifiers ? times(verifiers) : 'did not run'}; `
    + 'those calls may already have used credits.';
}

/**
 * Write, check structure, compare independently; on failure rewrite once with the
 * reasons, then hand the artist a review. It never renders and never throws for a
 * fidelity failure: the result says `accepted` or `review`. Writer errors propagate.
 */
export async function runFidelityCheckedRewrite<T extends FidelityDraft>(
  options: FidelityRunOptions<T>,
): Promise<FidelityRunResult<T>> {
  const now = options.now ?? (() => Date.now());
  const attempts: FidelityAttempt[] = [];
  let feedback: readonly FidelityIssue[] = [];
  let draft: T | undefined;
  for (let attempt = 0; attempt < 2; attempt++) {
    options.signal?.throwIfAborted();
    draft = await options.write(feedback);
    options.signal?.throwIfAborted();
    const overLimit = fidelityDraftOverLimit(options.record, draft);
    if (options.record.overLimits?.length || overLimit) {
      attempts.push({ draft, issues: [] });
      const record = overLimit ? { ...options.record, overLimits: [...(options.record.overLimits ?? []), overLimit] } : options.record;
      const receipt: FidelityReceipt = deepFreeze({ record, draft: { prompt: draft.prompt, negativePrompt: draft.negativePrompt }, kind: 'unchecked' });
      return { status: 'accepted', draft, receipt, attempts };
    }
    const structural = checkFidelityDraft(options.record, draft);
    if (structural.length) {
      attempts.push({ draft, issues: structural });
      feedback = structural;
      continue;
    }
    const request = buildFidelityVerifierRequest(options.record, draft);
    const started = now();
    let issues: FidelityIssue[];
    let usage: FidelityCompletion['usage'];
    try {
      if (options.judge) {
        const judged = await options.judge(options.record, { prompt: draft.prompt, negativePrompt: draft.negativePrompt }, options.signal);
        usage = judged.usage;
        issues = [...judged.issues];
      } else if (options.verify) {
        const completion = await options.verify(request, options.signal);
        usage = completion.usage;
        issues = readFidelityVerdict(options.record, draft, completion, request);
      } else {
        throw new Error('No independent check is configured.');
      }
    } catch (error) {
      if (options.passThrough?.(error)) throw error;
      // No usable verdict is not a draft defect: the artist reviews it rather than the writer guessing.
      const cause = error instanceof FidelityVerdictError
        ? `its answer was not a usable verdict (${error.message})`
        : `it could not run (${error instanceof Error ? error.message : String(error)})`;
      issues = [{ class: 'unverified', by: 'verifier', message: `The independent check did not judge this draft: ${cause}.` }];
      attempts.push({ draft, issues, verifier: { model: request.model, latencyMs: now() - started, usage } });
      return { status: 'review', draft, issues, attempts, notice: fidelityHoldNotice(attempts) };
    }
    options.signal?.throwIfAborted();
    attempts.push({ draft, issues, verifier: { model: request.model, latencyMs: now() - started, usage } });
    if (!issues.length) {
      const receipt: FidelityReceipt = deepFreeze({ record: options.record, draft: { prompt: draft.prompt, negativePrompt: draft.negativePrompt }, kind: 'verified' });
      return { status: 'accepted', draft, receipt, attempts };
    }
    feedback = issues;
  }
  return { status: 'review', draft, issues: feedback, attempts, notice: fidelityHoldNotice(attempts) };
}

/**
 * The receipt for "send my prompt as typed": the artist's own words, untouched, offered
 * beside every hold. `prompt` defaults to the frozen source and must be an exact part of it
 * (a surface whose source holds several turns sends the words that asked for this render).
 * The payload check still holds the inputs, model and settings to the frozen request.
 */
export function asTypedReceipt(record: FrozenFidelity, prompt: string = record.request.source): FidelityReceipt {
  // A whole turn, never a fragment: half a sentence could drop "No umbrellas."
  const whole = prompt === record.request.source || (record.request.turns ?? []).includes(prompt);
  if (!prompt.trim() || !whole) {
    throw new FidelityReviewRequired([{ class: 'D', by: 'structure', message: "Only the artist's own words can be sent as typed." }]);
  }
  const negativePrompt = record.capabilities.negativeField ? record.request.negative : undefined;
  return deepFreeze({ record, draft: { prompt, ...(negativePrompt ? { negativePrompt } : {}) }, kind: 'as-typed' });
}

/** Text a surface appends to its writer's request on the single retry. */
export function fidelityRewriteInstruction(feedback: readonly FidelityIssue[]): string {
  if (!feedback.length) return '';
  return [
    "An independent check compared your draft with the artist's request and found these problems. Write the draft again so it keeps 100% of the request, and change nothing else:",
    ...feedback.map(item => `- ${item.message}${item.evidence ? ` (draft: "${item.evidence}")` : ''}`),
  ].join('\n');
}

/**
 * Checks the final billable payload against the receipt: the same model, operation,
 * inputs in the same order, settings and artist words, and exactly the verified text.
 * Throws `FidelityReviewRequired` otherwise.
 */
export function assertFidelityPayload(
  receipt: FidelityReceipt,
  current: FidelityRequest,
  fields: Pick<FidelityDraft, 'prompt' | 'negativePrompt'>,
): void {
  // Only a verified draft must hold the draft structure: as-typed is the artist's choice and unchecked
  // renders as before the check existed. Inputs, model, settings and exact text are held for all three.
  const issues = receipt.kind === 'verified' ? checkFidelityDraft(receipt.record, fields) : [];
  let currentKey: string;
  try {
    currentKey = canonical(current);
  } catch (error) {
    throw new FidelityReviewRequired(error instanceof FidelityInputError ? [...error.issues] : [inputIssue('The payload cannot be compared.')]);
  }
  if (currentKey !== receipt.record.key) {
    issues.push({ class: 'B', by: 'structure', message: 'The inputs, model or settings changed after the check.' });
  }
  if (fields.prompt !== receipt.draft.prompt || (fields.negativePrompt || undefined) !== (receipt.draft.negativePrompt || undefined)) {
    issues.push({ class: 'D', by: 'structure', message: 'The prompt changed after the check.' });
  }
  if (issues.length) throw new FidelityReviewRequired(issues, fields);
}
