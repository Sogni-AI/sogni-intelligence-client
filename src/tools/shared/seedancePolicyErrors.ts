/**
 * Seedance-specific terminal policy & generation-failure error taxonomy.
 *
 * Pure logic — used by browser chat, hosted chat in sogni-api, and the skill
 * runtime so all three speak the same Seedance error contract.
 */
import {
  modelConsentRequiredPayloadFromError,
  modelNotYetAvailablePayloadFromError,
  vendorModelPremiumPayloadFromError,
  type ModelConsentRequiredPayload,
  type ModelNotYetAvailablePayload,
  type VendorModelPremiumRequiredPayload,
} from '../../media/index.js';
import { isSeedanceVideoModelId } from '../../utils/seedanceModelIds.js';

export const SEEDANCE_INPUT_IMAGE_PRIVACY_POLICY_CODE =
  'InputImageSensitiveContentDetected.PrivacyInformation';

// A real-person rejection from a raw vendor error that never passed through
// the socket. The package cannot see whether the uncensored Seedance models
// run where the user is, so it names only MiniMax H3, which runs everywhere;
// the socket's own sentence (seedanceSocketContentRefusalMessage) names the
// uncensored counterpart where it is released.
export const SEEDANCE_REAL_PERSON_PRIVACY_MESSAGE =
  'Seedance rejected the input image because it may contain a real person. Try MiniMax H3 instead.';

export const SEEDANCE_PROVIDER_CONTENT_POLICY_MESSAGE =
  "Seedance's content check didn't pass this one, so no video came back this time. We can adjust the prompt or try a different look and give it another go.";

export const SEEDANCE_VENDOR_GENERATION_FAILED_MESSAGE =
  "Seedance hit a snag partway through this one, so no media was generated. The provider did not return a specific reason — a quick retry usually clears it up. If it happens again, you can report the issue right from this message.";
export const SEEDANCE_VENDOR_TIMEOUT_MESSAGE =
  "Seedance took a bit too long on this one and timed out, so no media was generated. A quick retry usually does the trick; if it times out again, you can report the issue right from this message.";

export const SEEDANCE_REFERENCE_AUDIO_TOO_LONG_MESSAGE =
  "That reference audio is a little longer than this Seedance mode allows. Trim it to the mode's limit (or pick a shorter clip) and we'll give it another go.";

export interface SeedanceTerminalPolicyPayload {
  error: 'seedance_input_image_privacy_policy' | 'seedance_content_policy';
  /**
   * The socket's own refusal when the error carries it (see
   * seedanceSocketContentRefusalMessage), with its gated "Try … instead."
   * suggestion; otherwise SEEDANCE_PROVIDER_CONTENT_POLICY_MESSAGE (content
   * policy) or SEEDANCE_REAL_PERSON_PRIVACY_MESSAGE (real person).
   */
  message: string;
  retryPolicy: 'manual_user_confirmation';
  nextAction: 'wait_for_user';
  vendorCode?: 5061;
  vendorErrorCode: typeof SEEDANCE_INPUT_IMAGE_PRIVACY_POLICY_CODE | string;
}

export interface SeedanceTerminalGenerationFailurePayload {
  error: 'seedance_generation_failed' | 'seedance_reference_audio_too_long';
  message: string;
  retryPolicy: 'manual_user_confirmation';
  nextAction: 'wait_for_user';
  reportIssue?: true;
  reportIssueReason?: string;
  vendorError?: string;
  vendorErrorCode?: string;
  maxAudioDurationSeconds?: number;
}

export class SeedanceTerminalPolicyError extends Error {
  readonly payload: SeedanceTerminalPolicyPayload;

  constructor(payload: SeedanceTerminalPolicyPayload) {
    super(payload.message);
    this.name = 'SeedanceTerminalPolicyError';
    this.payload = payload;
  }
}

function collectErrorText(value: unknown, seen = new WeakSet<object>()): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (value instanceof Error) {
    const cause = (value as { cause?: unknown }).cause;
    return [
      value.name,
      value.message,
      cause ? collectErrorText(cause, seen) : '',
    ].filter(Boolean).join(' ');
  }
  if (typeof value !== 'object') return String(value);
  if (seen.has(value)) return '';
  seen.add(value);

  const record = value as Record<string, unknown>;
  const nested = Object.values(record)
    .map((nestedValue) => collectErrorText(nestedValue, seen))
    .filter(Boolean)
    .join(' ');

  try {
    return `${JSON.stringify(value)} ${nested}`.trim();
  } catch {
    return nested;
  }
}

function hasVendorCode5061(value: unknown, seen = new WeakSet<object>()): boolean {
  if (value === null || value === undefined) return false;
  if (typeof value === 'number') return value === 5061;
  if (typeof value === 'string') return value.trim() === '5061';
  if (value instanceof Error) {
    const cause = (value as { cause?: unknown }).cause;
    return cause ? hasVendorCode5061(cause, seen) : false;
  }
  if (typeof value !== 'object') return false;
  if (seen.has(value)) return false;
  seen.add(value);

  const record = value as Record<string, unknown>;
  if (record.code === 5061 || record.code === '5061') return true;
  return Object.values(record).some((nestedValue) =>
    hasVendorCode5061(nestedValue, seen),
  );
}

function textHasSeedanceRealPersonPrivacySignal(text: string): boolean {
  return (
    /\bmay\s+contain\s+(?:a\s+)?real\s+person\b/i.test(text) ||
    /\bcontains?\s+(?:a\s+)?real\s+person\b/i.test(text) ||
    /\bphotographic\s+depictions?\s+of\s+real\s+people\b/i.test(text)
  );
}

function textHasSeedanceContentPolicySignal(text: string): boolean {
  return (
    /\bcontent[_\s-]?policy\b/i.test(text) ||
    /\bmoderation\b/i.test(text) ||
    /\bsafety\s+(?:system|review|violation|violations)\b/i.test(text) ||
    /\bsafety[_\s-]?violations?\b/i.test(text) ||
    /\bSensitiveContentDetected\b/i.test(text) ||
    /\bsensitive\s+content\b/i.test(text) ||
    /\bnsfw\b/i.test(text)
  );
}

// The socket's own text for a Seedance vendor content-policy failure (5061,
// vendorFailureCategory content_policy). For a regular Seedance model it ends
// with a "Try … instead." sentence that names only models the network runs, so
// held models never appear where they are held; packages cannot see that switch
// and must pass the text through rather than write their own suggestion. A
// regular Seedance real-person refusal for an account without the likeness
// agreement starts that sentence with "Try again after accepting the one-time
// likeness agreement at <link>, or try …", which the lazy match keeps whole.
// A refusal of the soundtrack Seedance generated (the provider's own audio check, mostly copyright) adds what was
// flagged and what to change, ending "…with sound turned off." (socket, 2026-10-31).
const SOCKET_SEEDANCE_CONTENT_REFUSAL_PATTERNS: readonly RegExp[] = [
  /Seedance blocked this video because it did not pass the provider's content policy\. No video was returned\.(?: Its generated soundtrack .+? with sound turned off\.)?(?: Try .+? instead\.)?/,
  /Seedance rejected the input image because it may contain a real person\.(?: Try .+? instead\.)?/,
];

/**
 * The socket's own sentence for a Seedance content-policy or real-person
 * rejection found anywhere in the error (SDK ErrorData, socket jobError, or a
 * wrapper's text), including its gated "Try … instead." suggestion; null when
 * the error does not carry it.
 */
export function seedanceSocketContentRefusalMessage(error: unknown): string | null {
  const text = collectErrorText(error);
  for (const pattern of SOCKET_SEEDANCE_CONTENT_REFUSAL_PATTERNS) {
    const match = text.match(pattern);
    if (match) return match[0];
  }
  return null;
}

function vendorErrorCodeFromText(text: string): string | null {
  const jsonCode = text.match(/"code"\s*:\s*"([^"]+)"/i)?.[1];
  return jsonCode ?? null;
}

function seedanceAudioDurationLimitFromText(text: string): number | null {
  const match = text.match(
    /\baudio\s+duration\b[\s\S]{0,180}\b(?:less than or equal to|<=|no more than|maximum(?:\s+of)?)\s+(\d+(?:\.\d+)?)\b/i,
  );
  if (!match?.[1]) return null;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

/** Every JSON object written out in `text`, outermost first (the socket embeds upstream error bodies after its own prefix). */
function jsonObjectsIn(text: string): unknown[] {
  const objects: unknown[] = [];
  for (let start = text.indexOf('{'); start >= 0; start = text.indexOf('{', start + 1)) {
    let depth = 0;
    let inString = false;
    for (let index = start; index < text.length; index++) {
      const char = text[index];
      if (inString) {
        if (char === '\\') index++;
        else if (char === '"') inString = false;
      } else if (char === '"') inString = true;
      else if (char === '{') depth++;
      else if (char === '}' && --depth === 0) {
        try {
          objects.push(JSON.parse(text.slice(start, index + 1)));
          start = index;
        } catch {
          /* not JSON from here; try the next brace */
        }
        break;
      }
    }
  }
  return objects;
}

/** The message of the first error object in `value` whose code is InvalidParameter or InvalidParameter.*. */
function invalidParameterMessageIn(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null;
  const { code, message } = value as { code?: unknown; message?: unknown };
  if (typeof code === 'string' && /^InvalidParameter(?:\.|$)/.test(code) && typeof message === 'string') {
    return message;
  }
  for (const child of Object.values(value)) {
    const found = invalidParameterMessageIn(child);
    if (found !== null) return found;
  }
  return null;
}

/** Longest provider reason shown, as in Sogni Web; Seedance error messages run to about 200 characters. */
const SEEDANCE_VENDOR_REASON_MAX_LENGTH = 300;

/**
 * Seedance's reason for refusing an input: the `message` of the error
 * object whose `code` is InvalidParameter or InvalidParameter.* (the artist's
 * input, such as an image's aspect ratio or a task type), from a submit's
 * `400 {"error":{…}}` body or a failed task's response. Every other code, such
 * as AccessDenied or AccountOverdue, describes Sogni's own hosted service
 * account, and a message outside such an object has no code to vouch for it;
 * neither is ever shown. Request ids and links are dropped. Sogni Web applies
 * the same gate (errorMessages.ts, seedanceInputRefusalReason).
 */
function seedanceInvalidParameterMessageFromText(text: string): string | null {
  if (!text) return null;
  for (const object of jsonObjectsIn(text)) {
    const raw = invalidParameterMessageIn(object);
    if (raw === null) continue;
    const reason = raw
      .replace(/\s*Request id:\s*\S+/gi, '')
      .replace(/https?:\/\/\S+/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!reason) return null;
    if (reason.length <= SEEDANCE_VENDOR_REASON_MAX_LENGTH) return reason;
    const cut = reason.slice(0, SEEDANCE_VENDOR_REASON_MAX_LENGTH);
    const lastSpace = cut.lastIndexOf(' ');
    return `${lastSpace > 0 ? cut.slice(0, lastSpace) : cut}…`;
  }
  return null;
}

interface SeedanceInvalidParameterShape {
  /** The raw vendor-facing message (already stripped of request ids). */
  vendorMessage: string;
  /** A plain-language summary the chat UI can show to the user. */
  userMessage: string;
}

const SEEDANCE_FRAME_REFERENCE_CONFLICT_PATTERN =
  /\bfirst\/last frame content cannot be mixed with reference media content\b/i;

// sogni-socket rejects any request that combines first/last-frame parameter
// images with reference media (audio, video, or extra image references)
// pre-flight. The dispatcher does not silently adapt — the prompt format
// differs between the two Seedance image modes, so collapsing one into the other
// would leave the prompt mismatched with the dispatch and degrade results.
// The socket's rejection text already names both modes and the recommended
// next steps, so we treat it as the canonical user-facing explanation.
const SEEDANCE_SOCKET_MIXED_MODE_PATTERN =
  /\bSeedance rejects requests that combine first\/last-frame images with reference media\b/i;

/**
 * Map a recognised Seedance `InvalidParameter` message onto a user-facing
 * explanation. Falls back to surfacing the vendor text verbatim.
 */
function shapeSeedanceInvalidParameterMessage(
  vendorMessage: string,
): SeedanceInvalidParameterShape {
  if (SEEDANCE_SOCKET_MIXED_MODE_PATTERN.test(vendorMessage)) {
    // The socket's pre-flight rejection already lists both modes and the
    // recommended next steps; pass it through verbatim.
    return { vendorMessage, userMessage: vendorMessage };
  }
  if (SEEDANCE_FRAME_REFERENCE_CONFLICT_PATTERN.test(vendorMessage)) {
    return {
      vendorMessage,
      userMessage:
        "Seedance can't mix a locked first/last-frame image with audio, video, or extra image references in one request. Send that image as a reference instead of a frame anchor, or drop the extra audio/video reference, and we'll try again.",
    };
  }
  return {
    vendorMessage,
    userMessage: `Seedance rejected the request: ${vendorMessage}`,
  };
}

const NON_SEEDANCE_VENDOR_MODEL_PATTERN =
  /\b(?:pixverse|happywan|happy[\s-]*wan|happyhorse|happy[\s-]*horse|wan[\s-]*3(?:\.0)?|seedream|openai|gpt[\s-]*image|seed[\s-]*(?:audio|tts))\b/i;
const SEEDANCE_VENDOR_BRAND_PATTERN = /\b(?:seedance|byteplus|bytedance)\b/i;

export function seedanceTerminalPolicyPayloadFromError(
  error: unknown,
  options?: { modelId?: string },
): SeedanceTerminalPolicyPayload | null {
  if (error instanceof SeedanceTerminalPolicyError) return error.payload;

  const normalizedModelId = options?.modelId?.trim();
  if (
    normalizedModelId
    && normalizedModelId.toLowerCase() !== 'seedance'
    && !isSeedanceVideoModelId(normalizedModelId)
  ) {
    return null;
  }

  const text = collectErrorText(error);
  if (
    !normalizedModelId
    && NON_SEEDANCE_VENDOR_MODEL_PATTERN.test(text)
    && !SEEDANCE_VENDOR_BRAND_PATTERN.test(text)
  ) {
    return null;
  }

  const hasVendorPrivacyCode = text.includes(SEEDANCE_INPUT_IMAGE_PRIVACY_POLICY_CODE);
  const hasRealPersonPrivacySignal = textHasSeedanceRealPersonPrivacySignal(text);
  const hasContentPolicySignal = textHasSeedanceContentPolicySignal(text);
  if (!hasVendorPrivacyCode && !hasRealPersonPrivacySignal && !hasContentPolicySignal) return null;

  const isSeedanceError = /\bseedance\b/i.test(text);
  const hasExpectedVendorCode = hasVendorCode5061(error) || /\b5061\b/.test(text);
  if (!isSeedanceError && !hasExpectedVendorCode) return null;

  // Keep the socket's wording, with the counterpart it suggests, when it
  // reached us; the package text covers raw vendor errors only.
  const socketMessage = seedanceSocketContentRefusalMessage(error);
  if (!hasVendorPrivacyCode && !hasRealPersonPrivacySignal) {
    return {
      error: 'seedance_content_policy',
      message: socketMessage ?? SEEDANCE_PROVIDER_CONTENT_POLICY_MESSAGE,
      retryPolicy: 'manual_user_confirmation',
      nextAction: 'wait_for_user',
      ...(hasExpectedVendorCode ? { vendorCode: 5061 } : {}),
      vendorErrorCode: vendorErrorCodeFromText(text) ?? 'SEEDANCE_CONTENT_POLICY',
    };
  }

  return {
    error: 'seedance_input_image_privacy_policy',
    message: socketMessage ?? SEEDANCE_REAL_PERSON_PRIVACY_MESSAGE,
    retryPolicy: 'manual_user_confirmation',
    nextAction: 'wait_for_user',
    ...(hasExpectedVendorCode ? { vendorCode: 5061 } : {}),
    vendorErrorCode: SEEDANCE_INPUT_IMAGE_PRIVACY_POLICY_CODE,
  };
}

export function seedanceTerminalPolicyErrorFromError(
  error: unknown,
  options?: { modelId?: string },
): SeedanceTerminalPolicyError | null {
  const payload = seedanceTerminalPolicyPayloadFromError(error, options);
  return payload ? new SeedanceTerminalPolicyError(payload) : null;
}

export function seedanceTerminalGenerationFailurePayloadFromError(
  error: unknown,
  options?: { modelId?: string },
):
  | SeedanceTerminalGenerationFailurePayload
  | VendorModelPremiumRequiredPayload
  | ModelConsentRequiredPayload
  | ModelNotYetAvailablePayload
  | null {
  // Seedance 2.6, 2.6 Flash, 2.5 and 2.0 Mini Uncensored refuse with 4103
  // until the account accepts their shared likeness and consent agreement in
  // the Sogni app; never a retryable failure.
  const consentPayload = modelConsentRequiredPayloadFromError(error);
  if (consentPayload) return consentPayload;

  // 4104: the network holds the model. The socket's message names models to
  // try instead; never a retryable failure.
  const notYetAvailablePayload = modelNotYetAvailablePayloadFromError(error);
  if (notYetAvailablePayload) return notYetAvailablePayload;

  const premiumPayload = vendorModelPremiumPayloadFromError(error);
  if (premiumPayload) return premiumPayload;

  const normalizedModelId = options?.modelId?.trim();
  if (
    normalizedModelId
    && normalizedModelId.toLowerCase() !== 'seedance'
    && !isSeedanceVideoModelId(normalizedModelId)
  ) {
    return null;
  }

  const text = collectErrorText(error);
  if (
    !normalizedModelId
    && NON_SEEDANCE_VENDOR_MODEL_PATTERN.test(text)
    && !SEEDANCE_VENDOR_BRAND_PATTERN.test(text)
  ) {
    return null;
  }
  if (
    !/\bAll\s+\d+\s+(?:video generation|sound-to-video|video-to-video)\s+jobs failed\b/i.test(text)
    && !/\bVendor task\b[\s\S]{0,140}\bstatus=failed\b/i.test(text)
    && !/\bVendor (?:job|dispatch) failed\b/i.test(text)
    && !SEEDANCE_SOCKET_MIXED_MODE_PATTERN.test(text)
  ) {
    return null;
  }

  if (SEEDANCE_SOCKET_MIXED_MODE_PATTERN.test(text)) {
    // Surface the socket's pre-flight rejection verbatim — it already names
    // both modes and the recommended next steps. Trim to the start of the
    // mode-naming sentence so any upstream wrapper prose doesn't bury it.
    const start = text.search(/\bSeedance rejects requests that combine first\/last-frame images with reference media\b/i);
    const message = start >= 0 ? text.slice(start, start + 1500).trim() : text.slice(0, 1500).trim();
    return {
      error: 'seedance_generation_failed',
      message,
      retryPolicy: 'manual_user_confirmation',
      nextAction: 'wait_for_user',
      vendorErrorCode: 'SEEDANCE_MIXED_MODE_REJECTED',
      vendorError: text.slice(0, 500),
    };
  }
  const audioDurationLimit = seedanceAudioDurationLimitFromText(text);
  if (audioDurationLimit !== null) {
    return {
      error: 'seedance_reference_audio_too_long',
      message: `That reference audio is a bit long — this Seedance mode allows up to ${audioDurationLimit}s. Trim it to ${audioDurationLimit}s or shorter and we'll give it another go.`,
      retryPolicy: 'manual_user_confirmation',
      nextAction: 'wait_for_user',
      vendorErrorCode: 'InvalidParameter',
      maxAudioDurationSeconds: audioDurationLimit,
      ...(text ? { vendorError: text.slice(0, 500) } : {}),
    };
  }
  const invalidParameterMessage = seedanceInvalidParameterMessageFromText(text);
  if (invalidParameterMessage) {
    if (textHasSeedanceRealPersonPrivacySignal(invalidParameterMessage)) {
      return {
        error: 'seedance_generation_failed',
        message: SEEDANCE_VENDOR_GENERATION_FAILED_MESSAGE,
        retryPolicy: 'manual_user_confirmation',
        nextAction: 'wait_for_user',
        reportIssue: true,
        reportIssueReason: 'Seedance provider job failed after starting with a privacy-related provider detail.',
        vendorErrorCode: text.includes(SEEDANCE_INPUT_IMAGE_PRIVACY_POLICY_CODE)
          ? SEEDANCE_INPUT_IMAGE_PRIVACY_POLICY_CODE
          : 'SEEDANCE_PRIVACY_DETAIL',
        vendorError: text.slice(0, 500),
      };
    }
    const shaped = shapeSeedanceInvalidParameterMessage(invalidParameterMessage);
    return {
      error: 'seedance_generation_failed',
      message: shaped.userMessage,
      retryPolicy: 'manual_user_confirmation',
      nextAction: 'wait_for_user',
      vendorErrorCode: 'InvalidParameter',
      vendorError: shaped.vendorMessage.slice(0, 500),
    };
  }
  if (/\b(?:timed?\s*out|timeout|deadline\s+exceeded)\b/i.test(text)) {
    return {
      error: 'seedance_generation_failed',
      message: SEEDANCE_VENDOR_TIMEOUT_MESSAGE,
      retryPolicy: 'manual_user_confirmation',
      nextAction: 'wait_for_user',
      reportIssue: true,
      reportIssueReason: 'Seedance provider job timed out after starting.',
      vendorErrorCode: 'PROVIDER_TIMEOUT',
      ...(text ? { vendorError: text.slice(0, 500) } : {}),
    };
  }
  return {
    error: 'seedance_generation_failed',
    message: SEEDANCE_VENDOR_GENERATION_FAILED_MESSAGE,
    retryPolicy: 'manual_user_confirmation',
    nextAction: 'wait_for_user',
    reportIssue: true,
    reportIssueReason: 'Seedance provider job failed after starting without a specific provider reason.',
    ...(text ? { vendorError: text.slice(0, 500) } : {}),
  };
}
