import { CREATIVE_INTENT_FIDELITY_GUIDANCE } from './shared.js';
import { modelPromptGuide, type ModelPromptGuideRegistry } from './types.js';

// The rules are the ones sogni-creative-agent's PixVerse V7 writer reads
// (src/prompts/video/pixverse.ts), word for word. Its tests compare the two.
const REFERENCE_GRAMMAR =
  'Bind attached Fusion references with exact PixVerse labels followed by a trailing space: @Image1 , @Video1 , @Audio1 . Never invent unattached indices, never use brackets or angle brackets, and assign every attached reference a clear role (character, wardrobe, setting, motion, or audio).';

const OUTPUT_CONTRACT =
  'Return ONLY the final video prompt text with no titles, preambles, markdown fences, or explanations. Describe concrete subject action, setting, camera framing and movement, lighting, and pacing. Express exclusions positively because PixVerse V7 accepts no separate negative prompt. Write spoken dialogue verbatim in double quotes when native audio is enabled.';

const FUSION_LIMITS =
  'Fusion takes up to 30 images, 5 videos and 5 audio clips (40 total). Each clip must run 3-30 seconds, with at most 30 seconds combined per type. Audio-only Fusion is allowed.';

function guide(
  mode: 't2v' | 'i2v' | 'r2v' | 'a2v',
  title: string,
  { direction, limits }: { direction?: string; limits?: string },
) {
  const referenceGrammar = mode === 'r2v' || mode === 'a2v' ? REFERENCE_GRAMMAR : null;
  return modelPromptGuide({
    family: 'pixverse-v7',
    models: ['pixverse-v7'],
    mode,
    title: 'PixVerse V7 ' + title,
    referenceGrammar,
    rules: [
      ...(direction ? [direction] : []),
      ...(referenceGrammar ? [referenceGrammar] : []),
      CREATIVE_INTENT_FIDELITY_GUIDANCE,
      OUTPUT_CONTRACT,
    ],
    notes: [
      ...(limits ? [limits] : []),
      'PixVerse V7 is SFW-only. Its moderation applies regardless of the Sogni filter setting. There is no uncensored variant. Never switch models automatically.',
      'Use 3-60 whole seconds (default 5) at 24 fps. Choose 480p, 720p (default), 1080p or 2K and a fixed ratio of 21:9, 16:9, 3:2, 4:3, 1:1, 3:4, 2:3 or 9:16. Seed range is 0-2147483647.',
      'Native audio is on by default at no extra charge. Premium Spark is billed for output seconds plus the sum of reference video seconds rounded up once.',
      'Keep the prompt within 20,000 characters. MP4 only. No end frame, edit, extension, last-frame export, task type, LoRAs or negative prompt.',
    ],
  });
}

export const PIXVERSE_PROMPT_GUIDES: Pick<ModelPromptGuideRegistry, 'pixverse-v7'> = {
  'pixverse-v7': {
    t2v: guide('t2v', 'text-to-video', {
      direction: 'Expand the request into a precise, production-ready video direction.',
    }),
    i2v: guide('i2v', 'image-to-video', {
      direction: 'Describe how the supplied starting image comes to life with clear subject motion, camera movement, lighting, and pacing.',
      limits: 'Use one opening image and no other references.',
    }),
    r2v: guide('r2v', 'Fusion reference-to-video', { limits: FUSION_LIMITS }),
    a2v: guide('a2v', 'audio-only Fusion', { limits: FUSION_LIMITS }),
  },
};
