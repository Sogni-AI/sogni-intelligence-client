import { resolveGptImageGifSize } from '@sogni-ai/sogni-client';
import type { MediaDimensionBounds } from './aspectRatio.js';
import { parseAspectRatio } from './imageDimensions.js';
import { textRequestsProfessionalCharacterSheetImage } from './characterSheet.js';

// Sogni never uses provider-chosen ('auto') quality; it is rejected like any
// unsupported value.
export type GptImageQuality = 'low' | 'medium' | 'high' | 'xhigh' | 'max';
export type GptImageQualityArg = GptImageQuality;
export type ImageOutputFormat = 'png' | 'jpg' | 'webp' | 'gif';

export const GPT_IMAGE_MODEL_KEY = 'gpt-image-2';
export const GPT_IMAGE_MODEL_IDS = ['gpt-image-2', 'gpt-image-2.5-sunburst', 'gpt-image-2.5-flare', 'gpt-image-2.6-sunburst', 'gpt-image-2.6-flare'] as const;
export type GptImageModelId = (typeof GPT_IMAGE_MODEL_IDS)[number];
export const GPT_IMAGE_25_SUNBURST_MODEL_KEY = 'gpt-image-2.5-sunburst';
export const GPT_IMAGE_25_FLARE_MODEL_KEY = 'gpt-image-2.5-flare';
export const GPT_IMAGE_26_SUNBURST_MODEL_KEY = 'gpt-image-2.6-sunburst';
export const GPT_IMAGE_26_FLARE_MODEL_KEY = 'gpt-image-2.6-flare';
/**
 * GPT Image 2 and 2.5 run only when the user names them explicitly. Every
 * default that lands on a GPT image model is GPT Image 2.6: Flare, the
 * speed-optimized variant, for a request that names GPT without a version,
 * and Sunburst, the quality-optimized variant, for complex renders,
 * storyboards, and character sheets.
 */
export const GPT_IMAGE_DEFAULT_MODEL_KEY = GPT_IMAGE_26_FLARE_MODEL_KEY;
export const GPT_IMAGE_DETAIL_DEFAULT_MODEL_KEY = GPT_IMAGE_26_SUNBURST_MODEL_KEY;

export function isGptImageModel(value: unknown): value is GptImageModelId {
  return typeof value === 'string' && (GPT_IMAGE_MODEL_IDS as readonly string[]).includes(value);
}

export function isGptImage25Model(value: unknown): boolean {
  return value === GPT_IMAGE_25_SUNBURST_MODEL_KEY || value === GPT_IMAGE_25_FLARE_MODEL_KEY || isGptImage26Model(value);
}

export function isGptImage26Model(value: unknown): boolean {
  return value === 'gpt-image-2.6-sunburst' || value === 'gpt-image-2.6-flare';
}

/** Concrete GIF frame size. Preserve explicit pixels and fit unspecified sizes to the request budget. */
export function gptImageGifDimensions(width?: number, height?: number, frameCount = 9, aspectRatio?: string): { width: number; height: number } {
  const parsed = parseAspectRatio(aspectRatio);
  if (width === undefined && height === undefined && parsed?.type === 'exact') {
    return resolveGptImageGifSize(parsed.width, parsed.height, frameCount);
  }
  const ratio = parsed?.type === 'ratio' ? parsed.ratioW / parsed.ratioH
    : parsed?.type === 'exact' ? parsed.width / parsed.height : 1;
  return resolveGptImageGifSize(width, height, frameCount, ratio);
}

/** Sogni capabilities based on provider docs (2026-09-10); retain the 2.0 integration defaults. */
export function getGptImageCapabilities(modelId: GptImageModelId) {
  const is25 = isGptImage25Model(modelId);
  return {
    modelId,
    qualities: (is25 ? ['low', 'medium', 'high', 'xhigh', 'max'] : ['low', 'medium', 'high']) as readonly GptImageQuality[],
    defaultQuality: 'medium' as const,
    supportsTransparency: is25,
    outputFormats: (isGptImage26Model(modelId) ? ['png', 'jpg', 'webp', 'gif'] : ['png', 'jpg', 'webp']) as readonly ImageOutputFormat[],
    supportsMarkup: isGptImage26Model(modelId),
    complexities: isGptImage26Model(modelId) ? ['low', 'medium', 'high'] as const : [],
    dimensionStep: 16,
    experimentalAbovePixels: 3_686_400,
  };
}
export const GPT_IMAGE_MIN_PIXELS = 655_360;
export const GPT_IMAGE_MAX_PIXELS = 8_294_400;

export const GPT_IMAGE_DIMENSION_BOUNDS: MediaDimensionBounds = {
  minDimension: 256,
  maxDimension: 3840,
  maxAspectRatio: 3,
  minPixels: GPT_IMAGE_MIN_PIXELS,
  maxPixels: GPT_IMAGE_MAX_PIXELS,
  label: 'GPT Image',
};

export const GPT_IMAGE_QUALITY_BY_TIER: Record<string, GptImageQuality> = {
  fast: 'low',
  hq: 'medium',
  pro: 'high',
};

/** Names that ask for a GPT image model without a version: the 2.6 default. */
const GPT_IMAGE_GENERIC_ALIAS_VALUES = [
  'chatgpt',
  'chatgpt-image',
  'chat-gpt',
  'chat-gpt-image',
  'openai',
  'openai-image',
  'open-ai',
  'open-ai-image',
  'gpt',
  'gpt-image',
] as const;

/** Names that ask for GPT Image 2 itself. */
const GPT_IMAGE_2_ALIAS_VALUES = [
  'gpt2',
  'gpt-2',
  'gpt2-image',
  'gpt-2-image',
  'gptimage2',
  'gpt-image2',
  'gpt-image-2.0',
  GPT_IMAGE_MODEL_KEY,
] as const;

const GPT_IMAGE_GENERIC_ALIASES: ReadonlySet<string> = new Set(GPT_IMAGE_GENERIC_ALIAS_VALUES);

export const GPT_IMAGE_MODEL_ALIASES: ReadonlySet<string> = new Set([
  ...GPT_IMAGE_GENERIC_ALIAS_VALUES,
  ...GPT_IMAGE_2_ALIAS_VALUES,
]);

const GPT_IMAGE_25_ALIASES: Readonly<Record<string, GptImageModelId>> = {
  'gpt-image-2.6-sunburst': GPT_IMAGE_26_SUNBURST_MODEL_KEY,
  'gpt-image-2.6-flare': GPT_IMAGE_26_FLARE_MODEL_KEY,
  'gpt-image-2.6': GPT_IMAGE_26_FLARE_MODEL_KEY,
  'gpt-image2.6': GPT_IMAGE_26_FLARE_MODEL_KEY,
  'gpt-image-2.5-sunburst': GPT_IMAGE_25_SUNBURST_MODEL_KEY,
  'gpt-image-2.5-flare': GPT_IMAGE_25_FLARE_MODEL_KEY,
  'gpt-image-2.5': GPT_IMAGE_25_FLARE_MODEL_KEY,
  'gpt-image2.5': GPT_IMAGE_25_FLARE_MODEL_KEY,
  sunburst: GPT_IMAGE_26_SUNBURST_MODEL_KEY,
  flare: GPT_IMAGE_26_FLARE_MODEL_KEY,
};

const VERSIONED_NON_GPT_IMAGE_MODEL_NAME_PATTERN = String.raw`(?:flux(?:[\s.-]?(?:1|2|one|two|krea))|qwen(?:[\s.-]?(?:image|2512|edit|lightning))|krea(?:[\s.-]?(?:2|two))?(?:[\s.-]?(?:turbo|identity|edit|lora|v?1\.?2))*|dark[\s.-]?beast(?:[\s.-]?(?:krea(?:[\s.-]?2|2)?|z(?:[-\s]?image)?|identity|edit|turbo))*|z[-\s]?image|z[-\s]?turbo|chroma[-\s]?(?:1[-\s]?hd|detail|flash|v?\.?46)|one[-\s]?obsession(?:[-\s]?v?2\.?2)?|pony[-\s]?v?\d+|sdxl|albedo(?:[-\s]?xl)?|animagine(?:[-\s]?xl)?|anima\s*pencil(?:[-\s]?xl)?|art\s*universe(?:[-\s]?xl)?|hyphoria|analog\s*madness(?:[-\s]?xl)?|cyberrealistic(?:[-\s]?xl)?|real\s*dream(?:[-\s]?xl)?|faetastic(?:[-\s]?xl)?|zavychroma(?:[-\s]?xl)?|pony[-\s]?faetality|dreamshaper(?:[-\s]?xl)?)`;
const FAMILY_NON_GPT_IMAGE_MODEL_NAME_PATTERN = String.raw`(?:flux|qwen|chroma|krea|dark[\s.-]?beast)`;
const EXPLICIT_ADULT_IMAGE_REQUEST_PATTERN = /\b(?:nude|nudity|naked|topless|porn|pornographic|explicit\s+sex|hardcore|nsfw)\b/i;
const GPT_IMAGE_TOOL_NAMES = new Set(['generate_image', 'edit_image']);

export function normalizeGptImageModelAlias(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim().toLowerCase().replace(/[_\s]+/g, '-')
    .replace(/^gpt-?(2\.[56])(?=-|$)/, 'gpt-image-$1');
  if (Object.prototype.hasOwnProperty.call(GPT_IMAGE_25_ALIASES, normalized)) return GPT_IMAGE_25_ALIASES[normalized];
  if (GPT_IMAGE_GENERIC_ALIASES.has(normalized)) return GPT_IMAGE_DEFAULT_MODEL_KEY;
  if (GPT_IMAGE_MODEL_ALIASES.has(normalized)) return GPT_IMAGE_MODEL_KEY;
  return value;
}

export function textRequestsGptImage2ImageModel(text: string): boolean {
  if (!text || textExplicitlyAvoidsGptImageModel(text)) return false;
  const hasGptImageTerm = /\b(?:chat\s*gpt|chatgpt|open\s*ai|openai|gpt(?:[-\s]?2)?|gpt\s*image(?:\s*2)?|gpt-image-2)\b/i.test(text);
  if (!hasGptImageTerm) return false;
  return textRequestedGptImage26Variant(text) !== null
    || textRequestedGptImage25Variant(text) !== null
    || /\b(?:images?|pictures?|photos?|portraits?|illustrations?|artwork|graphics?|renders?|text[-\s]?to[-\s]?image|generate|create|draw|render|make)\b/i.test(text);
}

// An exclusion word, then at most six words that keep it attached to the model
// name ("don't switch to", "do not switch to any third-party model like",
// "stop using"). Any other word or punctuation ends the exclusion, so "don't
// forget to use X" and "not X but use Y" still request the model that follows.
// Suggestions and double negatives are not exclusions: "why not switch to X",
// "if not switch to X", "no go back to X", "don't stop using X", "why did you
// stop using X", "why don't you switch to X", and "nothing but X".
//
// The words before an exclusion are checked in code rather than with regex
// lookbehind, which older Safari versions cannot compile.
const IMAGE_MODEL_EXCLUSION_WORD_PATTERN = new RegExp(
  String.raw`\b(not|no|never|avoid|without|except|stop|quit|other\s+than|instead\s+of|rather\s+than|don['’]?t|`
    + String.raw`(?:anything|any\s+model|everything)\s+but)(?=\s)`,
  'gi',
);
const IMAGE_MODEL_EXCLUSION_LINK_WORD = [
  String.raw`(?:want|need)\s+(?:you|u)`, 'use', 'using', 'with', 'the', 'a', 'an', 'any', 'ever',
  'model', 'models', 'switch', 'switching', 'change', 'changing', 'go', 'going', 'move', 'moving',
  'fall', 'falling', 'back', 'to', 'into', 'over', 'like', String.raw`such\s+as`,
  String.raw`third[-\s]?party`, 'vendor', 'external', 'other', 'want', 'need', 'let', 'it',
].join('|');
const IMAGE_MODEL_EXCLUSION_TAIL_PATTERN = new RegExp(
  String.raw`^\s+(?:(?:${IMAGE_MODEL_EXCLUSION_LINK_WORD})\s+){0,6}["'“‘(]*$`,
  'i',
);
const SUGGESTION_BEFORE_NOT_PATTERN = /\b(?:why|if|whether|reason)\s+$/i;
const VERB_AFTER_NO_PATTERN = /^\s+(?:switch|go|change|move|let)\b/i;
const NEGATION_BEFORE_STOP_PATTERN =
  /\b(?:don['’]?t|do\s+not|never|not|(?:did|didn['’]?t|why['’]?d)\s+(?:you|u))\s+$/i;
const SUGGESTION_BEFORE_DONT_PATTERN = /\bwhy\s+$/i;
/** Long enough for an exclusion word plus six linking words. */
const IMAGE_MODEL_EXCLUSION_WINDOW = 96;

function isSuggestionOrDoubleNegative(word: string, before: string, after: string): boolean {
  if (word === 'not') return SUGGESTION_BEFORE_NOT_PATTERN.test(before);
  if (word === 'no') return VERB_AFTER_NO_PATTERN.test(after);
  if (word === 'stop' || word === 'quit') return NEGATION_BEFORE_STOP_PATTERN.test(before);
  if (word.startsWith('don')) return SUGGESTION_BEFORE_DONT_PATTERN.test(before);
  return false;
}

/** Bounded exclusion immediately before a literal model name, not turn intent. */
export function isNegatedImageModelMention(text: string, index: number): boolean {
  const window = text.slice(Math.max(0, index - IMAGE_MODEL_EXCLUSION_WINDOW), index);
  for (const match of window.matchAll(IMAGE_MODEL_EXCLUSION_WORD_PATTERN)) {
    const start = match.index ?? 0;
    const before = window.slice(0, start);
    const after = window.slice(start + match[0].length);
    if (!IMAGE_MODEL_EXCLUSION_TAIL_PATTERN.test(after)) continue;
    if (isSuggestionOrDoubleNegative(match[1].toLowerCase(), before, after)) continue;
    return true;
  }
  return false;
}

export function textExplicitlyAvoidsGptImageModel(text: string): boolean {
  if (textRequestedGptImage26Variant(text) !== null || textRequestedGptImage25Variant(text) !== null) return false;
  const mentions = [...text.matchAll(/\b(?:chat\s*gpt|chatgpt|open\s*ai|openai|gpt(?:[-\s]?2)?)\b/gi)];
  return mentions.length > 0 && mentions.every(match => isNegatedImageModelMention(text, match.index!));
}

export function textExplicitlyRequestsNonGptImageModel(text: string): boolean {
  if (!text || textRequestsGptImage2ImageModel(text)) return false;

  const versionedModel = new RegExp(
    String.raw`\b(?:use|using|with|via|through|choose|select|switch\s+to|model|renderer)\b[\s\S]{0,60}\b${VERSIONED_NON_GPT_IMAGE_MODEL_NAME_PATTERN}\b|\b${VERSIONED_NON_GPT_IMAGE_MODEL_NAME_PATTERN}\b[\s\S]{0,40}\b(?:model|renderer)\b`,
    'i',
  );
  if (versionedModel.test(text)) return true;

  const familyModel = new RegExp(
    String.raw`\b(?:use|using|with|via|through|choose|select|switch\s+to)\s+(?:the\s+)?${FAMILY_NON_GPT_IMAGE_MODEL_NAME_PATTERN}\b(?=\s*(?:to|for|as|(?:image\s+)?(?:model|renderer)\b|$|[.,;:]))|\b${FAMILY_NON_GPT_IMAGE_MODEL_NAME_PATTERN}\s+(?:image\s+)?(?:model|renderer)\b`,
    'i',
  );
  if (familyModel.test(text)) return true;

  return /\b(?:use|using|with|via|through|choose|select|switch\s+to)\b[\s\S]{0,80}\b(?:default|standard|regular|usual|current|existing|native|original|legacy|classic|another|different|alternate|non[-\s]?gpt|non[-\s]?openai|not\s+(?:gpt|openai))\s+(?:image\s+)?(?:model|renderer)\b/i.test(text);
}

function textMentionsImageRenderIntent(text: string): boolean {
  return /\b(?:generate|create|make|render|produce|design|build|develop|draw)\b[\s\S]{0,180}\b(?:images?|pictures?|photos?|portraits?|posters?|artwork|illustrations?|graphics?|renders?|story\s*board|storyboard|contact\s*sheet|mood\s*board|moodboard|shot\s*sheet|sequence\s*sheet|panel\s*(?:layout|grid|sheet))\b/i.test(text)
    || /\b(?:images?|pictures?|photos?|portraits?|posters?|artwork|illustrations?|graphics?|renders?|story\s*board|storyboard|contact\s*sheet|mood\s*board|moodboard|shot\s*sheet|sequence\s*sheet|panel\s*(?:layout|grid|sheet))\b[\s\S]{0,120}\b(?:generate|create|make|render|produce|design|build|draw)\b/i.test(text)
    || textRequestsProfessionalCharacterSheetImage(text);
}

function textRequestsVideoFromStoryboardReference(text: string): boolean {
  return /\b(?:generate|create|make|render|produce|turn|animate|convert|transform)\b[\s\S]{0,100}\b(?:videos?|clips?|animations?|movies?|films?)\b[\s\S]{0,140}\b(?:using|with|from|based\s+on|following)\b[\s\S]{0,100}\b(?:story\s*board|storyboard)(?:\s+(?:image|photo|picture|reference))?\b/i.test(text)
    || /\b(?:turn|convert|transform|animate)\b[\s\S]{0,120}\b(?:story\s*board|storyboard)\b[\s\S]{0,80}\b(?:into|to|as)\s+(?:a\s+|the\s+)?(?:videos?|clips?|animations?|movies?|films?)\b/i.test(text);
}

export function textSuggestsGptImage2DefaultImageModel(text: string): boolean {
  if (!text || textRequestsVideoFromStoryboardReference(text)) return false;

  const hasImageIntent = textMentionsImageRenderIntent(text);
  if (!hasImageIntent) return false;

  const asksForStoryboardImage =
    /\b(?:story\s*board|storyboard|shot\s*sheet|sequence\s*sheet|thumbnail\s*sequence|panel\s*(?:layout|grid|sheet)|multi[-\s]?panel|contact\s*sheet|mood\s*board|moodboard)\b/i.test(text)
    && /\b(?:images?|render|sheet|layout|grid|panel|panels|poster|illustration|artwork|design|board|sequence|production[-\s]?ready|timing|shot labels?|foley|captions?|model|first)\b/i.test(text);
  const asksForCharacterSheetImage = textRequestsProfessionalCharacterSheetImage(text);
  const asksForVideoStoryboardImage =
    /\b(?:generate|create|make|render|produce|design|build|develop|draw)\b[\s\S]{0,180}\b(?:video\s+)?(?:story\s*board|storyboard)(?:\s+(?:sequence|sheet|layout|panel|panels|board))?\b/i.test(text)
    || /\b(?:turn|convert|transform)\b[\s\S]{0,80}\binto\b[\s\S]{0,120}\b(?:video\s+)?(?:story\s*board|storyboard)(?:\s+(?:sequence|sheet|layout|panel|panels|board))?\b/i.test(text)
    || /\b(?:story\s*board|storyboard)\b[\s\S]{0,80}\bfirst\b/i.test(text)
    || /\bfirst\b[\s\S]{0,80}\b(?:story\s*board|storyboard)\b/i.test(text);
  const asksForComplexRender =
    /\b(?:very|highly|extremely|especially|super)\s+(?:complex|detailed|intricate|elaborate)\b[\s\S]{0,80}\b(?:images?|renders?|illustrations?|artwork|posters?|graphics?|story\s*boards?|storyboards?|contact\s*sheet|mood\s*board|moodboard|shot\s*sheet|sequence\s*sheet|panel\s*(?:layout|grid|sheet))\b/i.test(text)
    || /\b(?:images?|renders?|illustrations?|artwork|posters?|graphics?|story\s*boards?|storyboards?|contact\s*sheet|mood\s*board|moodboard|shot\s*sheet|sequence\s*sheet|panel\s*(?:layout|grid|sheet))\b[\s\S]{0,80}\b(?:very|highly|extremely|especially|super)\s+(?:complex|detailed|intricate|elaborate)\b/i.test(text);
  const asksForTextOrLayoutPrecision =
    /\b(?:crisp|readable|precise|clean)\s+(?:typography|text|labels?|caption|captions|callouts?)\b/i.test(text)
    || /\b(?:timing labels?|foley notes?|shot labels?|scene labels?|captioned panels?|dense labels?|ui callouts?|infographic|diagram|blueprint|technical poster|product spec sheet)\b/i.test(text);

  return asksForStoryboardImage || asksForCharacterSheetImage || asksForVideoStoryboardImage || asksForComplexRender || asksForTextOrLayoutPrecision;
}

// The variant tail reads `[-\s]*(?:\(\s*)?` before the name. The older
// `[-\s]*\(?\s*` accepted exactly the same text, but without the paren its
// two whitespace runs could split one gap in every possible way, so a long
// run of spaces after "2.5" with no variant name backtracked quadratically
// on every turn's message. Only one span can match from any start, so the
// matches, their positions and the captured variant are unchanged.
const GPT_IMAGE_26_REQUEST_PATTERN = /\bgpt[-\s]*(?:image[-\s]*)?2\.6(?!\d|\.\d)(?:[-\s]*(?:\(\s*)?(sunburst|flare))?\b/i;
const GPT_IMAGE_NAMED_VARIANT_PATTERN = /\b(?:use|using|with)\s+(sunburst|flare)\s+(?:image\s+)?model\b/i;

/**
 * The GPT Image 2.6 variant a message asks for by name: the variant,
 * 'unspecified' when it names GPT Image 2.6 without one, or null when it does
 * not ask for GPT Image 2.6. Bare variant requests ("use Sunburst model") also
 * resolve to GPT Image 2.6 so versionless variant picks match the 2.6 default.
 */
export function textRequestedGptImage26Variant(
  text: string | null | undefined,
): typeof GPT_IMAGE_26_SUNBURST_MODEL_KEY | typeof GPT_IMAGE_26_FLARE_MODEL_KEY | 'unspecified' | null {
  if (!text) return null;
  const positiveMatch = (pattern: RegExp) => [...text.matchAll(new RegExp(pattern.source, 'gi'))]
    .find(match => !isNegatedImageModelMention(text, match.index!));
  const requested = positiveMatch(GPT_IMAGE_26_REQUEST_PATTERN);
  const named = positiveMatch(GPT_IMAGE_NAMED_VARIANT_PATTERN);
  if (!requested && !named) return null;
  const variant = (requested?.[1] ?? named?.[1])?.toLowerCase();
  if (variant === 'sunburst') return GPT_IMAGE_26_SUNBURST_MODEL_KEY;
  if (variant === 'flare') return GPT_IMAGE_26_FLARE_MODEL_KEY;
  return 'unspecified';
}

const GPT_IMAGE_25_REQUEST_PATTERN = /\bgpt[-\s]*(?:image[-\s]*)?2\.5(?!\d|\.\d)(?:[-\s]*(?:\(\s*)?(sunburst|flare))?\b/i;

/**
 * The GPT Image 2.5 variant a message asks for by name: the variant,
 * 'unspecified' when it names GPT Image 2.5 without one, or null when it does
 * not ask for GPT Image 2.5.
 */
export function textRequestedGptImage25Variant(
  text: string | null | undefined,
): typeof GPT_IMAGE_25_SUNBURST_MODEL_KEY | typeof GPT_IMAGE_25_FLARE_MODEL_KEY | 'unspecified' | null {
  if (!text) return null;
  const requested = [...text.matchAll(new RegExp(GPT_IMAGE_25_REQUEST_PATTERN.source, 'gi'))]
    .find(match => !isNegatedImageModelMention(text, match.index!));
  if (!requested) return null;
  const variant = requested[1]?.toLowerCase();
  if (variant === 'sunburst') return GPT_IMAGE_25_SUNBURST_MODEL_KEY;
  if (variant === 'flare') return GPT_IMAGE_25_FLARE_MODEL_KEY;
  return 'unspecified';
}

// "2.5" is a different model; a sentence-ending period after "GPT Image 2" is not.
const GPT_IMAGE_2_REQUEST_PATTERN = /\bgpt[-\s]*(?:image[-\s]*)?2(?:\.0)?(?!\.?\d)\b/gi;

/**
 * Whether a message names GPT Image 2 itself ("GPT Image 2", "GPT-2",
 * gpt-image-2, "GPT Image 2.0"), not GPT Image 2.5 and not a negated mention.
 * This is the only text that selects GPT Image 2.
 */
export function textRequestsGptImage2Version(text: string | null | undefined): boolean {
  if (!text) return false;
  return [...text.matchAll(GPT_IMAGE_2_REQUEST_PATTERN)]
    .some(match => !isNegatedImageModelMention(text, match.index!));
}

/**
 * The GPT Image 2.6 model a default lands on: Sunburst for a complex render,
 * storyboard or sheet, otherwise Flare.
 */
export function defaultGptImageModelForText(
  text: string | null | undefined,
): typeof GPT_IMAGE_DETAIL_DEFAULT_MODEL_KEY | typeof GPT_IMAGE_DEFAULT_MODEL_KEY {
  return text && textSuggestsGptImage2DefaultImageModel(text)
    ? GPT_IMAGE_DETAIL_DEFAULT_MODEL_KEY
    : GPT_IMAGE_DEFAULT_MODEL_KEY;
}

/** Typed signals that choose a GPT Image model for an image call. */
export interface GptImageRoutingSignals {
  /** The planner's grounded image-model pick (an ImageEditModelPreference value). */
  imageModelPreference?: string | null;
  /** The user asked for GPT Image 2 (a typed planner preference or saved choice). */
  gptImage2Requested?: boolean;
  /**
   * The user named GPT Image without a version or variant ("GPT", "ChatGPT").
   * Hosts that ground such a name to a model pick still set this, so the render
   * decides the variant.
   */
  gptImageRequested?: boolean;
  /**
   * The planner judged this a layout or text-precision render (a storyboard or
   * character sheet, an infographic, dense labels) that GPT Image renders. False
   * when the user turned GPT Image down. Routing only: it never labels or rates
   * content.
   */
  layoutPrecisionRender?: boolean;
}

/** The GPT Image 2.6 variant a render defaults to: Sunburst for layout or text precision, Flare otherwise. */
export function defaultGptImageModelForRender(
  layoutPrecisionRender?: boolean,
): typeof GPT_IMAGE_DETAIL_DEFAULT_MODEL_KEY | typeof GPT_IMAGE_DEFAULT_MODEL_KEY {
  return layoutPrecisionRender === true ? GPT_IMAGE_DETAIL_DEFAULT_MODEL_KEY : GPT_IMAGE_DEFAULT_MODEL_KEY;
}

/**
 * The GPT Image model an image call should use, or null to keep the call's own
 * model. It reads typed signals only, never the user's wording:
 * - a GPT Image 2.6 call is kept;
 * - a GPT model the planner grounded is used, unless the user named GPT without a version;
 * - a GPT Image 2 call the user did not ask for renders on GPT Image 2.5;
 * - GPT named without a version renders on the render default (a GPT 2.5 call keeps its variant);
 * - a non-GPT model the planner grounded keeps the call's model;
 * - a layout or text-precision render otherwise defaults to GPT Image 2.5 Sunburst.
 * Hosts pass null for imageModelPreference when no model was named.
 */
export function resolveGptImageModelForCall(
  toolName: string,
  currentModel: unknown,
  signals: GptImageRoutingSignals = {},
): string | null {
  if (!GPT_IMAGE_TOOL_NAMES.has(toolName)) return null;
  if (isGptImage26Model(currentModel)) return null;
  const preferred = normalizeGptImageModelAlias(signals.imageModelPreference ?? undefined);
  if (isGptImageModel(preferred) && signals.gptImageRequested !== true) {
    return currentModel === preferred ? null : preferred;
  }
  const normalizedModel = normalizeGptImageModelAlias(currentModel);
  if (isGptImageModel(normalizedModel)) {
    const target = normalizedModel === GPT_IMAGE_MODEL_KEY && !signals.gptImage2Requested
      ? defaultGptImageModelForRender(signals.layoutPrecisionRender)
      : normalizedModel;
    return currentModel === target ? null : target;
  }
  if (signals.gptImageRequested === true) {
    const target = defaultGptImageModelForRender(signals.layoutPrecisionRender);
    return currentModel === target ? null : target;
  }
  if (signals.imageModelPreference) return null;
  return signals.layoutPrecisionRender === true ? GPT_IMAGE_DETAIL_DEFAULT_MODEL_KEY : null;
}

/**
 * @deprecated Reads the user's wording to choose a model. Sogni hosts use
 * resolveGptImageModelForCall with typed planner signals; this stays unchanged
 * for existing integrations.
 */
export function getGptImage2ModelOverride(
  toolName: string,
  currentModel: unknown,
  latestUserText: string,
  options: {
    /** The user asked for GPT Image 2 earlier (a typed planner preference or saved choice). */
    gptImage2Requested?: boolean;
  } = {},
): string | null {
  if (!GPT_IMAGE_TOOL_NAMES.has(toolName)) return null;
  if (textExplicitlyAvoidsGptImageModel(latestUserText)) return null;

  // Exact version requests take precedence over generic GPT routing and any
  // previously selected model (including switching between 2.6 Flare/Sunburst
  // or opting explicitly into 2.5 or 2.0).
  const requested26 = textRequestedGptImage26Variant(latestUserText);
  if (requested26) {
    if (requested26 === 'unspecified' && isGptImage26Model(currentModel)) return null;
    const requested = requested26 === 'unspecified' ? GPT_IMAGE_26_FLARE_MODEL_KEY : requested26;
    return currentModel === requested ? null : requested;
  }
  const requested25 = textRequestedGptImage25Variant(latestUserText);
  if (requested25) {
    // A variant named elsewhere in the message ("the Sunburst variant of GPT
    // Image 2.5") is left to the model's own 2.5 selection (but never masks a
    // switch off 2.6 when the user explicitly requests GPT Image 2.5).
    const isExact25 = !isGptImage26Model(currentModel) && isGptImage25Model(currentModel);
    if (requested25 === 'unspecified' && isExact25) return null;
    const requested = requested25 === 'unspecified' ? GPT_IMAGE_25_FLARE_MODEL_KEY : requested25;
    return currentModel === requested ? null : requested;
  }
  if (textRequestsGptImage2Version(latestUserText)) {
    return currentModel === GPT_IMAGE_MODEL_KEY ? null : GPT_IMAGE_MODEL_KEY;
  }
  // A concrete 2.6 selection comes from the model or saved typed settings.
  // Legacy text heuristics must not rewrite that selection to an older model.
  if (isGptImage26Model(currentModel)) return null;
  const normalizedModel = normalizeGptImageModelAlias(currentModel);
  if (isGptImageModel(normalizedModel)) {
    // GPT Image 2 is never a default: a call carrying it that the user did not
    // ask for renders on GPT Image 2.6 instead.
    const target = normalizedModel === GPT_IMAGE_MODEL_KEY && !options.gptImage2Requested
      ? defaultGptImageModelForText(latestUserText)
      : normalizedModel;
    return currentModel === target ? null : target;
  }

  const explicitlyRequestedGptImage = textRequestsGptImage2ImageModel(latestUserText);
  const shouldUseComplexRenderDefault =
    !explicitlyRequestedGptImage
    && !textExplicitlyRequestsNonGptImageModel(latestUserText)
    && !EXPLICIT_ADULT_IMAGE_REQUEST_PATTERN.test(latestUserText)
    && textSuggestsGptImage2DefaultImageModel(latestUserText);

  return explicitlyRequestedGptImage || shouldUseComplexRenderDefault
    ? defaultGptImageModelForText(latestUserText)
    : null;
}

export function normalizeGptImageQuality(value: unknown, modelId?: GptImageModelId): GptImageQualityArg | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim().toLowerCase();
  if (['low', 'fast', 'draft', 'quick'].includes(normalized)) return 'low';
  if (['medium', 'standard', 'balanced', 'hq'].includes(normalized)) return 'medium';
  if (['high', 'pro', 'best', 'final'].includes(normalized)) return 'high';
  if (normalized === 'xhigh' || normalized === 'max') {
    if (modelId && !isGptImage25Model(modelId)) {
      throw new RangeError(`${normalized} quality requires GPT Image 2.5 or 2.6 Sunburst or Flare`);
    }
    return normalized;
  }
  return undefined;
}

export function normalizeImageOutputFormat(value: unknown): ImageOutputFormat | undefined {
  if (typeof value !== 'string') return undefined;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'png' || normalized === 'webp' || normalized === 'gif') return normalized;
  if (normalized === 'jpg' || normalized === 'jpeg') return 'jpg';
  return undefined;
}

/** Short-side target (in pixels) for GPT Image 2 high-detail renders. */
export const GPT_IMAGE_HIGH_DETAIL_SHORT_SIDE = 1440;

const HIGH_DETAIL_STORYBOARD_PATTERN =
  /\b(?:story\s*board|storyboard|panel|panels|scene\s+cell|caption|captions|timing labels?|shot labels?|foley notes?|text rendering)\b/i;
const HIGH_DETAIL_SMALL_TYPE_PATTERN =
  /\b(?:small type|readable labels?|concise labels?|visible text|scene number|timing|captions?|brand copy|cta|logo|wordmark)\b/i;

/**
 * Detects prompts that benefit from GPT Image 2's high-detail mode
 * (storyboards, panel sheets, brand cards with small type). Both the
 * chat client and the cloud chat-runs executor call this to bump the
 * short-side dimension when the LLM omits an explicit width/height —
 * keeping cloud renders at parity with client renders for the same
 * prompt shape.
 */
export function promptNeedsHighDetailGptImage(prompt: string | null | undefined): boolean {
  const text = prompt ?? '';
  return HIGH_DETAIL_STORYBOARD_PATTERN.test(text) && HIGH_DETAIL_SMALL_TYPE_PATTERN.test(text);
}

/** Preserve explicit advanced options across tool execution, confirmation and replay. */
export function getGptImageRequestOptions(args: Record<string, unknown>, modelId: string): {
  gptImageBackground?: 'auto' | 'opaque' | 'transparent';
  gptImageOutputCompression?: number;
  gptImageMaskUrl?: string;
  gptImageComplexity?: 'low' | 'medium' | 'high';
  gptImageFrameCount?: number;
  gptImageFrameDurationMs?: number;
  gptImageMarkupUrl?: string;
} {
  const complexity = args.gptImageComplexity ?? args.gpt_image_complexity;
  const frameCount = args.gptImageFrameCount ?? args.gpt_image_frame_count;
  const frameDuration = args.gptImageFrameDurationMs ?? args.gpt_image_frame_duration_ms;
  const markup = args.gptImageMarkupUrl ?? args.markup_image_url;
  const format26 = normalizeImageOutputFormat(args.outputFormat ?? args.output_format);
  const mask = args.mask_image_url ?? args.gptImageMaskUrl;
  const has26 = [complexity, frameCount, frameDuration, markup].some(v => v !== undefined) || format26 === 'gif';
  if (has26 && !isGptImage26Model(modelId)) throw new Error('GIF, complexity and markup require GPT Image 2.6');
  if (format26 === 'gif' && (mask !== undefined || markup !== undefined)) throw new Error('GIF output cannot combine with masks or markup');
  if (complexity !== undefined && !['low', 'medium', 'high'].includes(String(complexity))) throw new Error('Unsupported complexity');
  if (format26 !== 'gif' && (frameCount !== undefined || frameDuration !== undefined)) throw new Error('Frame options require GIF output');
  if (frameCount !== undefined && (typeof frameCount !== 'number' || !Number.isInteger(frameCount) || frameCount < 2 || frameCount > 16)) throw new Error('GIF frame count must be 2–16');
  if (frameDuration !== undefined && (typeof frameDuration !== 'number' || !Number.isInteger(frameDuration) || frameDuration < 20 || frameDuration > 2000)) throw new Error('GIF frame duration must be 20–2000 ms');
  if (markup !== undefined && (typeof markup !== 'string' || !markup.trim())) throw new Error('Markup must be a non-empty image URL');
  const advanced = {
    ...(complexity !== undefined ? { gptImageComplexity: complexity as 'low' | 'medium' | 'high' } : {}),
    ...(frameCount !== undefined ? { gptImageFrameCount: frameCount as number } : {}),
    ...(frameDuration !== undefined ? { gptImageFrameDurationMs: frameDuration as number } : {}),
    ...(markup !== undefined ? { gptImageMarkupUrl: markup as string } : {}),
  };
  const background = args.gptImageBackground ?? args.gpt_image_background;
  const compression = args.gptImageOutputCompression ?? args.gpt_image_output_compression;
  if (background === undefined && compression === undefined && mask === undefined) return advanced;
  if (!isGptImageModel(modelId)) throw new Error('GPT Image options require a GPT Image model');
  const format = normalizeImageOutputFormat(args.outputFormat ?? args.output_format) ?? 'png';
  if (background !== undefined && !['auto', 'opaque', ...(isGptImage25Model(modelId) ? ['transparent'] : [])].includes(String(background))) throw new Error('Unsupported GPT Image background');
  if (background === 'transparent' && !['png', 'webp'].includes(format)) throw new Error('Transparent output requires PNG or WebP');
  if (compression !== undefined && (typeof compression !== 'number' || !Number.isInteger(compression) || compression < 0 || compression > 100 || !['jpg', 'webp'].includes(format))) throw new Error('Output compression requires JPEG/WebP and an integer from 0 to 100');
  if (mask !== undefined && (typeof mask !== 'string' || !mask.trim())) throw new Error('mask_image_url must be a non-empty PNG URL or data URI');
  return {
    ...advanced,
    ...(background !== undefined ? { gptImageBackground: background as 'auto' | 'opaque' | 'transparent' } : {}),
    ...(compression !== undefined ? { gptImageOutputCompression: compression as number } : {}),
    ...(mask !== undefined ? { gptImageMaskUrl: mask as string } : {}),
  };
}
