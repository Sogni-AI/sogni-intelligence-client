import {
  HAPPYWAN_DIMENSIONS,
  HAPPYWAN_PRIME_UNCENSORED_VIDEO_MODEL_ID,
  HAPPYWAN_PRIME_VIDEO_MODEL_ID,
  HAPPYWAN_REFERENCE_LIMITS,
  HAPPYWAN_RESOLUTIONS,
  HAPPYWAN_SUPPORTED_RATIOS,
  HAPPYWAN_UNCENSORED_VIDEO_MODEL_ID,
  HAPPYWAN_VIDEO_MODEL_ID,
  HAPPYWAN_VIDEO_MODELS,
  calculateVideoDimensions,
  getHappywanModelSettings,
  getVideoModelConfig,
  isHappywanUncensoredVideoModelId,
  isHappywanVideoModelId,
  resolveHappywanResolution,
  resolveHappywanVideoModelId,
} from '../src/media/videoSettings.js';
import {
  HAPPYWAN_PRIME_UNCENSORED_WORKFLOW_MODEL,
  HAPPYWAN_PRIME_WORKFLOW_MODEL,
  HAPPYWAN_UNCENSORED_WORKFLOW_MODEL,
  HAPPYWAN_WORKFLOW_MODEL,
  compileForModel,
  formatModelRef,
  getBuiltinVideoModelConfig,
  inferDefaultVideoSteps,
  isHappywanModel,
  isHappywanModelSelection,
  resolveVideoModelAlias,
  storyboardAdapterRegistry,
} from '../src/public-skill-runtime/index.js';
import { getModelRefFormatResolution } from '../src/skills/asset_reference_management/modelRefRegistry.js';
import { MODELS_BY_TOOL } from '../src/tools/shared/modelRegistry.js';
import { definition as generateVideoDefinition } from '../src/tools/definitions/generate-video/definition.js';
import { definition as animatePhotoDefinition } from '../src/tools/definitions/animate-photo/definition.js';
import { definition as soundToVideoDefinition } from '../src/tools/definitions/sound-to-video/definition.js';
import { definition as videoToVideoDefinition } from '../src/tools/definitions/video-to-video/definition.js';
import { definition as extendVideoDefinition } from '../src/tools/definitions/extend-video/definition.js';
import { definition as replaceVideoSegmentDefinition } from '../src/tools/definitions/replace-video-segment/definition.js';
import { HAPPYWAN_PROMPT_GUIDES } from '../src/prompt-guides/happywan.js';
import { PROMPT_CONTRACTS } from '../src/contracts/data/promptContracts.js';
import {
  HAPPYWAN_LOOSE_REFERENCE_LIMITS,
  HAPPYWAN_REFERENCE_DURATION_LIMITS,
  HappywanReferenceDurationError,
  HappywanReferenceLimitError,
  HappywanReferenceTaskTypeError,
  resolveHappywanReferenceTaskType,
  validateHappywanReferenceCounts,
  validateHappywanReferenceDurations,
} from '../src/tools/shared/happywanReferences.js';
import {
  getVideoDimensionRules,
  isHappywanVideoModel,
  validateProjectConfig,
} from '../src/utils/helpers.js';
import { textRequiresVendorModelPremiumSpark } from '../src/media/vendorModelPremium.js';
import { resolveFidelityCapabilities } from '../src/contracts/fidelityCapabilities.js';

let testsPassed = 0;
let testsFailed = 0;

function expect(name: string, actual: unknown, expected: unknown): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    console.error(`FAIL: ${name}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    testsFailed += 1;
    return;
  }
  testsPassed += 1;
}

export function runHappywanVideoTests(): { passed: number; failed: number } {
  expect('canonical standard model id', HAPPYWAN_VIDEO_MODEL_ID, 'happywan');
  expect('canonical prime model id', HAPPYWAN_PRIME_VIDEO_MODEL_ID, 'happywan-prime');
  expect('canonical uncensored model id', HAPPYWAN_UNCENSORED_VIDEO_MODEL_ID, 'happywan-uncensored');
  expect('canonical prime uncensored model id', HAPPYWAN_PRIME_UNCENSORED_VIDEO_MODEL_ID, 'happywan-prime-uncensored');
  expect('runtime standard model id', HAPPYWAN_WORKFLOW_MODEL, 'happywan');
  expect('runtime prime model id', HAPPYWAN_PRIME_WORKFLOW_MODEL, 'happywan-prime');
  expect('runtime uncensored model id', HAPPYWAN_UNCENSORED_WORKFLOW_MODEL, 'happywan-uncensored');
  expect('runtime prime uncensored model id', HAPPYWAN_PRIME_UNCENSORED_WORKFLOW_MODEL, 'happywan-prime-uncensored');

  // Alias resolution
  expect('happy-wan alias', resolveVideoModelAlias('happy-wan'), 'happywan');
  expect('happywan-1.0 alias', resolveVideoModelAlias('happywan-1.0'), 'happywan');
  expect('happywan-standard alias', resolveVideoModelAlias('happywan-standard'), 'happywan');
  expect('happywan-fast alias', resolveVideoModelAlias('happywan-fast'), 'happywan-prime');
  expect('happy-wan-prime alias', resolveVideoModelAlias('happy-wan-prime'), 'happywan-prime');
  expect('happywan-uncensored alias', resolveVideoModelAlias('happywan-uncensored'), 'happywan-uncensored');
  expect('happywan-spicy alias', resolveVideoModelAlias('happywan-spicy'), 'happywan-uncensored');
  expect('happy-wan-uncensored alias', resolveVideoModelAlias('happy-wan-uncensored'), 'happywan-uncensored');
  expect('happywan-prime-uncensored alias', resolveVideoModelAlias('happywan-prime-uncensored'), 'happywan-prime-uncensored');
  expect('happywan-prime-spicy alias', resolveVideoModelAlias('happywan-prime-spicy'), 'happywan-prime-uncensored');
  expect('happywan-turbo-uncensored alias', resolveVideoModelAlias('happywan-turbo-uncensored'), 'happywan-prime-uncensored');
  expect('isHappywanModel', isHappywanModel('happywan-prime'), true);
  expect('isHappywanModel uncensored', isHappywanModel('happywan-uncensored'), true);
  expect('isHappywanModel prime uncensored', isHappywanModel('happywan-prime-uncensored'), true);
  expect('isHappywanModelSelection', isHappywanModelSelection('happywan-fast'), true);
  expect('isHappywanVideoModel helper', isHappywanVideoModel('happywan'), true);
  expect('isHappywanVideoModel helper uncensored', isHappywanVideoModel('happywan-uncensored'), true);
  expect('isHappywanVideoModelId', isHappywanVideoModelId('happywan-prime'), true);
  expect('isHappywanUncensoredVideoModelId true', isHappywanUncensoredVideoModelId('happywan-spicy'), true);
  expect('isHappywanUncensoredVideoModelId false', isHappywanUncensoredVideoModelId('happywan'), false);
  expect('resolveHappywanVideoModelId', resolveHappywanVideoModelId('happywan-fast'), 'happywan-prime');
  expect('resolveHappywanVideoModelId uncensored', resolveHappywanVideoModelId('happywan-prime-spicy'), 'happywan-prime-uncensored');

  // Runtime & media settings
  const runtime = getBuiltinVideoModelConfig('happywan-prime');
  expect('runtime family', runtime?.family, 'happywan');
  expect('runtime fixed fps', runtime?.fps, 24);
  expect('runtime duration frame bounds', [runtime?.minFrames, runtime?.maxFrames], [49, 1081]);
  expect('runtime dimension bounds', [runtime?.minDimension, runtime?.maxDimension], [432, 2206]);

  const media = getVideoModelConfig('happywan');
  expect('media fixed fps', media.fps, 24);
  expect('media native audio', [media.nativeAudio, media.supportsAudioToggle], [true, true]);
  expect('media doc/web unsupported', [media.supportsDocumentReference, media.supportsWebpageReference], [false, false]);

  const primeSettings = getHappywanModelSettings('happywan-prime');
  expect('prime settings tier', primeSettings?.tier, 'prime');
  expect('prime settings duration', [primeSettings?.minDuration, primeSettings?.maxDuration], [2, 45]);
  expect('catalog keys', Object.keys(HAPPYWAN_VIDEO_MODELS), [
    'happywan',
    'happywan-prime',
    'happywan-uncensored',
    'happywan-prime-uncensored',
  ]);

  // Dimensions & resolution buckets
  expect('resolutions', HAPPYWAN_RESOLUTIONS, ['480p', '720p', '1080p']);
  expect('ratios', HAPPYWAN_SUPPORTED_RATIOS, ['adaptive', '21:9', '16:9', '4:3', '1:1', '3:4', '9:16']);
  expect('480p 21:9 exact pixels', HAPPYWAN_DIMENSIONS['480p']['21:9'], { width: 992, height: 432 });
  expect('720p 4:3 exact pixels', HAPPYWAN_DIMENSIONS['720p']['4:3'], { width: 1112, height: 834 });
  expect('1080p 21:9 exact pixels', HAPPYWAN_DIMENSIONS['1080p']['21:9'], { width: 2206, height: 946 });
  expect('resolveHappywanResolution 480p', resolveHappywanResolution(854, 480), '480p');
  expect('resolveHappywanResolution 720p', resolveHappywanResolution(1280, 720), '720p');
  expect('resolveHappywanResolution 1080p', resolveHappywanResolution(2206, 946), '1080p');
  expect('resolveHappywanResolution default', resolveHappywanResolution(undefined, undefined), '1080p');
  expect('dimension rules allow 2206x946', getVideoDimensionRules('happywan'), {
    minDimension: 432,
    maxDimension: 2206,
    dimensionMultiple: 1,
  });

  // Reference limits & task types
  expect('reference limits', HAPPYWAN_REFERENCE_LIMITS, {
    firstFrames: 1,
    lastFrames: 1,
    images: 50,
    videos: 10,
    audios: 10,
    files: 0,
    links: 0,
    totalAssets: 70,
  });
  expect('loose reference limits', HAPPYWAN_LOOSE_REFERENCE_LIMITS, {
    images: 50,
    videos: 10,
    audios: 10,
    files: 0,
    links: 0,
    total: 70,
  });
  expect('reference duration limits', HAPPYWAN_REFERENCE_DURATION_LIMITS, {
    minimum: 2,
    maximum: 45,
    totalMaximum: 45,
  });

  validateHappywanReferenceCounts({ images: 50, videos: 10, audios: 10 });
  let imageOverflow: unknown;
  try {
    validateHappywanReferenceCounts({ images: 51, videos: 0, audios: 0 });
  } catch (error) {
    imageOverflow = error;
  }
  expect('image limit overflow is typed', imageOverflow instanceof HappywanReferenceLimitError, true);

  let fileRejected: unknown;
  try {
    validateHappywanReferenceCounts({ images: 0, videos: 0, audios: 0, files: 1 });
  } catch (error) {
    fileRejected = error;
  }
  expect('document reference rejected', fileRejected instanceof HappywanReferenceLimitError, true);

  validateHappywanReferenceDurations('video', [20, 25, undefined]);
  let durationOverflow: unknown;
  try {
    validateHappywanReferenceDurations('audio', [25, 21]);
  } catch (error) {
    durationOverflow = error;
  }
  expect('duration overflow is typed', durationOverflow instanceof HappywanReferenceDurationError, true);

  expect('t2v taskType omitted', resolveHappywanReferenceTaskType({}), undefined);
  expect('loose refs default to reference', resolveHappywanReferenceTaskType({ imageReferences: 2 }), 'reference');
  expect('edit taskType with video', resolveHappywanReferenceTaskType({ referenceTaskType: 'edit', videoReferences: 1 }), 'edit');
  expect('extend taskType with video', resolveHappywanReferenceTaskType({ referenceTaskType: 'extend', videoReferences: 1 }), 'extend');
  let editWithoutVideo: unknown;
  try {
    resolveHappywanReferenceTaskType({ referenceTaskType: 'edit', imageReferences: 1 });
  } catch (error) {
    editWithoutVideo = error;
  }
  expect('edit without video throws', editWithoutVideo instanceof HappywanReferenceTaskTypeError, true);

  // Project config validation (MOV + 2206x946 + 45s + 24fps)
  validateProjectConfig({
    type: 'video',
    modelId: 'happywan-prime',
    positivePrompt: 'A calm mountain lake at sunrise.',
    width: 2206,
    height: 946,
    duration: 45,
    fps: 24,
    outputFormat: 'mov',
    returnLastFrame: true,
  });
  let badDuration: unknown;
  try {
    validateProjectConfig({
      type: 'video',
      modelId: 'happywan',
      positivePrompt: 'Too long.',
      duration: 46,
    });
  } catch (error) {
    badDuration = error;
  }
  expect('validateProjectConfig rejects >45s', Boolean(badDuration), true);

  // Reference formatting
  expect('image prompt reference', formatModelRef('happywan', 2, 'image'), 'Image 2');
  expect('video prompt reference', formatModelRef('happywan-prime', 3, 'video'), 'Video 3');
  expect('audio prompt reference', formatModelRef('happywan', 1, 'audio'), 'Audio 1');
  expect('reference registry does not fall back', getModelRefFormatResolution('happywan-prime').fell_back, false);

  // Premium Spark detection & fidelity capabilities
  expect(
    'premium spark detection recognizes HappyWan',
    textRequiresVendorModelPremiumSpark('HappyWan requires Premium Spark Points'),
    true,
  );
  const fidelity = resolveFidelityCapabilities('happywan-prime', 'video');
  expect('fidelity capabilities family, lastFrameNeedsFirst, and maxTotal', [fidelity.family, fidelity.displayName, fidelity.lastFrameNeedsFirst, fidelity.maxTotal, fidelity.maxPromptCharacters], [
    'happywan',
    'HappyWan Prime',
    false,
    70,
    25_000,
  ]);
  expect('fidelity displayName uncensored', resolveFidelityCapabilities('happywan-uncensored', 'video').displayName, 'HappyWan Uncensored');
  expect('fidelity displayName prime uncensored', resolveFidelityCapabilities('happywan-prime-uncensored', 'video').displayName, 'HappyWan Prime Uncensored');

  // Constant-area calculateVideoDimensions buckets (prevents 1:1 1080p->720p & 720p->480p downgrades)
  expect('calculateVideoDimensions 1:1 1080p -> 1440x1440', calculateVideoDimensions(1024, 1024, 1080, 'happywan', '1:1'), { width: 1440, height: 1440 });
  expect('calculateVideoDimensions 1:1 720p -> 960x960', calculateVideoDimensions(1024, 1024, 720, 'happywan', '1:1'), { width: 960, height: 960 });
  expect('calculateVideoDimensions 1:1 480p -> 640x640', calculateVideoDimensions(1024, 1024, 480, 'happywan-prime', '1:1'), { width: 640, height: 640 });
  expect('calculateVideoDimensions 21:9 1080p -> 2206x946', calculateVideoDimensions(1920, 1080, 1080, 'happywan', '21:9'), { width: 2206, height: 946 });
  expect('calculateVideoDimensions 4:3 1080p -> 1664x1248', calculateVideoDimensions(1920, 1080, 1080, 'happywan-prime', '4:3'), { width: 1664, height: 1248 });
  expect('calculateVideoDimensions 9:16 720p -> 720x1280', calculateVideoDimensions(1080, 1920, 720, 'happywan', '9:16'), { width: 720, height: 1280 });
  expect('calculateVideoDimensions explicit exact size bypasses bucket', calculateVideoDimensions(1280, 720, undefined, 'happywan', '1000x1000'), { width: 1000, height: 1000 });

  // Vendor step-free models return undefined from inferDefaultVideoSteps
  expect('inferDefaultVideoSteps happywan is undefined', inferDefaultVideoSteps('happywan'), undefined);
  expect('inferDefaultVideoSteps happywan-prime is undefined', inferDefaultVideoSteps('happywan-prime'), undefined);
  expect('inferDefaultVideoSteps wan3.0-video is undefined', inferDefaultVideoSteps('wan3.0-video'), undefined);

  // Public storyboard adapter registration
  expect('storyboardAdapterRegistry resolves happywan', storyboardAdapterRegistry.getAdapter('happywan')?.modelId, 'happywan');
  expect('storyboardAdapterRegistry resolves happywan-prime', storyboardAdapterRegistry.getAdapter('happywan-prime')?.modelId, 'happywan');
  const demoScene = {
    id: 's1',
    index: 1,
    title: 'Opening',
    durationSec: 12,
    purpose: 'Hook',
    visual: 'Rainy street',
    action: 'Courier sprints',
    camera: 'Low tracking shot',
    lighting: 'Neon reflections',
    dialogue: '',
    voiceoverLines: [],
    audioSfx: [],
    music: '',
    referenceUsage: [],
    textInImage: [],
    visibleText: [],
    mustAvoid: [],
  };
  const compiled = compileForModel('happywan-prime', {
    title: 'Demo',
    durationSec: 12,
    outputAspectRatio: '21:9',
    frameAspectRatio: '21:9',
    targetVideoAspectRatio: '21:9',
    creativeBrief: {
      concept: 'Neon city',
      visualQualityBar: 'cinematic',
      mustInclude: [],
      mustAvoid: [],
      brandRules: [],
    },
    references: [],
    voiceover: { fullScript: '', lines: [] },
    scenes: [demoScene],
    transitions: [],
    audio: { musicArc: '', globalSfxPalette: [] },
  } as unknown as Parameters<typeof compileForModel>[1], {
    stage: 'scene_clip',
    scene: demoScene as unknown as Parameters<typeof compileForModel>[2]['scene'],
  });
  expect('compileForModel happywan-prime args', [compiled.args.videoModel, compiled.args.duration, compiled.args.aspectRatio], ['happywan-prime', 12, '21:9']);

  // Tool registry & definitions
  for (const toolName of ['generate_video', 'animate_photo', 'sound_to_video', 'video_to_video']) {
    expect(
      `${toolName} exposes all four happywan variants`,
      MODELS_BY_TOOL[toolName]?.some(option => option.key === 'happywan') &&
        MODELS_BY_TOOL[toolName]?.some(option => option.key === 'happywan-prime') &&
        MODELS_BY_TOOL[toolName]?.some(option => option.key === 'happywan-uncensored') &&
        MODELS_BY_TOOL[toolName]?.some(option => option.key === 'happywan-prime-uncensored'),
      true,
    );
  }
  for (const def of [
    generateVideoDefinition,
    animatePhotoDefinition,
    soundToVideoDefinition,
    videoToVideoDefinition,
    extendVideoDefinition,
    replaceVideoSegmentDefinition,
  ]) {
    const props = def.function.parameters.properties as Record<string, { enum?: string[] }>;
    const enumValues = props.videoModel?.enum ?? [];
    expect(
      `${def.function.name} definition includes all four happywan variants`,
      enumValues.includes('happywan') &&
        enumValues.includes('happywan-prime') &&
        enumValues.includes('happywan-uncensored') &&
        enumValues.includes('happywan-prime-uncensored'),
      true,
    );
  }

  // Prompt guide & prompt contract recommend happywan-uncensored before wan3.0-spicy-video and never leak upstream vendor names
  const happywanGuideNotes = HAPPYWAN_PROMPT_GUIDES.happywan.t2v.notes.join(' ');
  expect(
    'prompt guide recommends happywan-uncensored before wan3.0-spicy-video',
    happywanGuideNotes.indexOf('happywan-uncensored') > -1 &&
      happywanGuideNotes.indexOf('happywan-uncensored') < happywanGuideNotes.indexOf('wan3.0-spicy-video'),
    true,
  );
  expect(
    'prompt guide omits upstream vendor names',
    !/MioRouter|mtree|Strawberry1\.0/i.test(happywanGuideNotes),
    true,
  );
  const genContract = PROMPT_CONTRACTS.find(c => c.toolName === 'generate_video')?.baseDescription ?? '';
  expect(
    'generate_video prompt contract recommends happywan-uncensored before wan3.0-spicy-video',
    genContract.indexOf('happywan-uncensored') > -1 &&
      genContract.indexOf('happywan-uncensored') < genContract.indexOf('wan3.0-spicy-video'),
    true,
  );
  expect(
    'generate_video prompt contract omits upstream vendor names',
    !/MioRouter|mtree|Strawberry1\.0/i.test(genContract),
    true,
  );
  const genProps = generateVideoDefinition.function.parameters.properties as Record<string, { enum?: string[] }>;
  expect('generate_video exposes referenceTaskType enum', genProps.referenceTaskType?.enum, ['reference', 'edit', 'extend']);

  console.log(`\nhappywan video: ${testsPassed} passed, ${testsFailed} failed`);
  return { passed: testsPassed, failed: testsFailed };
}
