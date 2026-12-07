export { sanitizeBatchPrompt } from './shared/promptSanitizer.js';
export {
  classifyError,
  parseResultForError,
} from './shared/errorClassification.js';
export type {
  ClassifiedError,
  ParsedToolResultError,
} from './shared/errorClassification.js';
export {
  GENERATE_IMAGE_MODELS,
  MINIMAX_H3_KEYFRAME_SELECTORS_BY_TOOL,
  MODELS_BY_TOOL,
  getAlternativeModels,
  getMinimaxH3KeyframeSelectors,
  getModelArgKey,
  getModelOptions,
  isQualityTierTool,
  supportsMinimaxH3Keyframes,
} from './shared/modelRegistry.js';
export type { ModelOption } from './shared/modelRegistry.js';
export * from './shared/policyChecks.js';
export * from './shared/seedancePolicyErrors.js';
export * from './shared/happyhorsePolicyErrors.js';
export {
  SEEDANCE_REFERENCE_LIMITS,
  SEEDANCE_REFERENCE_LIMITS_BY_MODEL,
  getSeedanceReferenceLimits,
  SeedanceReferenceLimitError,
  validateSeedanceReferenceCounts,
} from './shared/seedanceReferences.js';
export type {
  SeedanceReferenceLimits,
  SeedanceReferenceLimitKind,
  SeedanceReferenceCounts,
} from './shared/seedanceReferences.js';
export {
  HAPPYHORSE_REFERENCE_LIMITS,
  HappyHorseReferenceLimitError,
  getHappyHorseReferenceLimits,
  validateHappyHorseReferenceCounts,
} from './shared/happyhorseReferences.js';
export type {
  HappyHorseReferenceLimits,
  HappyHorseReferenceLimitKind,
  HappyHorseReferenceCounts,
} from './shared/happyhorseReferences.js';
export {
  WAN3_LOOSE_REFERENCE_LIMITS,
  WAN3_REFERENCE_DURATION_LIMITS,
  Wan3ReferenceDurationError,
  Wan3ReferenceLimitError,
  validateWan3ReferenceCounts,
  validateWan3ReferenceDurations,
} from './shared/wan3References.js';
export type {
  Wan3ReferenceLimits,
  Wan3ReferenceLimitKind,
  Wan3ReferenceCounts,
} from './shared/wan3References.js';
export {
  HAPPYWAN_LOOSE_REFERENCE_LIMITS,
  HAPPYWAN_REFERENCE_DURATION_LIMITS,
  HAPPYWAN_REFERENCE_TASK_TYPES,
  HappywanReferenceDurationError,
  HappywanReferenceLimitError,
  HappywanReferenceTaskTypeError,
  normalizeHappywanReferenceTaskType,
  resolveHappywanReferenceTaskType,
  validateHappywanReferenceCounts,
  validateHappywanReferenceDurations,
} from './shared/happywanReferences.js';
export type {
  HappywanReferenceCounts,
  HappywanReferenceLimitKind,
  HappywanReferenceLimits,
  HappywanReferenceTaskType,
} from './shared/happywanReferences.js';
// HappyHorse 1.1 LLM tool guidance — re-exported from the `./tools` subpath so
// consumers composing the generate_video manifest can pick it up alongside the
// Seedance markers. Authored in contracts/toolPromptMarkers.ts.
export {
  HAPPYHORSE_GENERATE_VIDEO_MODEL_DESCRIPTION,
  HAPPYHORSE_TOOL_REFERENCE_GUIDANCE,
} from '../contracts/toolPromptMarkers.js';
// Seedance 2.5 Uncensored and Seedance 2.0 Mini Uncensored videoModel wording,
// and the Seedream 5.0 Pro Uncensored and Seedream 5.5 Uncensored image model
// wording, re-exported so the creative-agent patch layers quote it exactly.
export {
  SEEDANCE_25_UNCENSORED_MODEL_DESCRIPTION,
  SEEDANCE_MINI_UNCENSORED_MODEL_DESCRIPTION,
  SEEDREAM_5_PRO_UNCENSORED_MODEL_DESCRIPTION,
  SEEDREAM_5_5_UNCENSORED_MODEL_DESCRIPTION,
} from '../contracts/toolPromptMarkers.js';
// MiniMax H3 FastH3 audio-guide sound_to_video guidance, re-exported so the
// creative-agent patch layers reuse the exact wording instead of copying it.
export {
  MINIMAX_H3_AUDIO_GUIDE_SOUND_TO_VIDEO_FUNCTION_DESCRIPTION,
  MINIMAX_H3_AUDIO_GUIDE_SOUND_TO_VIDEO_MODEL_DESCRIPTION,
  MINIMAX_H3_AUDIO_GUIDE_END_IMAGE_INDEX_DESCRIPTION,
  MINIMAX_H3_AUDIO_GUIDE_SOURCE_IMAGE_INDEX_DESCRIPTION,
  MINIMAX_H3_AUDIO_GUIDE_AUDIO_START_DESCRIPTION,
  MINIMAX_H3_AUDIO_GUIDE_DURATION_DESCRIPTION,
  MINIMAX_H3_AUDIO_GUIDE_GENERATE_AUDIO_DESCRIPTION,
  MINIMAX_H3_AUDIO_GUIDE_NEGATIVE_PROMPT_DESCRIPTION,
  MINIMAX_H3_AUDIO_GUIDE_PROMPT_DESCRIPTION,
} from '../contracts/toolPromptMarkers.js';
// MiniMax H3 intermediate keyframes: the `keyframes` argument wording shared by
// animate_photo, sound_to_video and generate_video, re-exported so the
// creative-agent patch layers reuse it instead of copying it.
export {
  MINIMAX_H3_KEYFRAMES_DESCRIPTION,
  MINIMAX_H3_KEYFRAME_IMAGE_INDEX_DESCRIPTION,
  MINIMAX_H3_KEYFRAME_AT_SECONDS_DESCRIPTION,
  MINIMAX_H3_KEYFRAMES_ANIMATE_PHOTO_DESCRIPTION,
  MINIMAX_H3_KEYFRAMES_SOUND_TO_VIDEO_DESCRIPTION,
  MINIMAX_H3_KEYFRAMES_GENERATE_VIDEO_DESCRIPTION,
  MINIMAX_H3_KEYFRAMES_GUIDANCE,
} from '../contracts/toolPromptMarkers.js';
export * from './shared/llmHelpers.js';
export * from './shared/promptRefinementCache.js';
export * from './shared/imageEncoding.js';
export * from './shared/slotFailureSummary.js';
export * from './shared/visionDescriptionCache.js';
export * from './shared/downloadFilename.js';
export {
  addSubtitlesDefinition,
  imageTo3dDefinition,
  removeBackgroundDefinition,
  segmentImageDefinition,
  decomposeImageDefinition,
  decomposeImageModelDefinition,
  segmentVideoDefinition,
  generateAudioDefinition,
  animatePhotoDefinition,
  applyStyleDefinition,
  changeAngleDefinition,
  danceMontageDefinition,
  editImageDefinition,
  extendVideoDefinition,
  generateImageDefinition,
  generateMusicDefinition,
  generateSpeechDefinition,
  generateVideoDefinition,
  generationToolDefinitions,
  orbitVideoDefinition,
  overlayVideoDefinition,
  refineResultDefinition,
  replaceVideoSegmentDefinition,
  restorePhotoDefinition,
  upscaleImageDefinition,
  upscaleVideoDefinition,
  soundToVideoDefinition,
  stitchVideoDefinition,
  videoToVideoDefinition,
  OVERLAY_POSITIONS,
  STITCH_TRANSITION_TYPES,
  SUBTITLE_VERTICAL_POSITIONS,
  DANCE_PRESETS,
  resolveDancePresetForRequest,
} from './definitions/index.js';
export type { DancePreset, ToolDefinition } from './definitions/index.js';
export {
  isToolResultErr,
  isToolResultOk,
  mapLegacyToolErrorCategory,
  toolErr,
  toolOk,
} from './result.js';
export type {
  LegacyToolErrorCategory,
  ToolErrorCode,
  ToolResult,
  ToolResultAsset,
  ToolResultCost,
  ToolResultErr,
  ToolResultOk,
} from './result.js';
export {
  collapseSingleSourceFanOutToDynamicPromptVariations,
  expandSingleSourceFanOutForPerClipPrompts,
} from './normalizeArgs.js';
export {
  type DynamicPromptBranch,
  type SceneDynamicPromptValidation,
  extractDynamicPromptBranches,
  isolateDynamicPromptSlot,
  buildDynamicPromptSlotPrompts,
  validateSceneDynamicPromptBatch,
  validateSingleDynamicPromptBranch,
  promptHasStoryboardBatchLanguage,
  promptHasLinkedVariantBatchLanguage,
  isStoryboardKeyframeBatchPrompt,
} from './shared/dynamicPromptBranches.js';
export { textExplicitlyRequestsMultipleImageOutputs } from './shared/multiImageIntent.js';
export { maybeAlignNumberOfVariationsToDynamicBranchCount } from './shared/numberOfVariationsAlignment.js';
