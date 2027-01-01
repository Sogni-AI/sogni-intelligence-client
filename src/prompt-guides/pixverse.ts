import { CREATIVE_INTENT_FIDELITY_GUIDANCE } from './shared.js';
import { modelPromptGuide, type ModelPromptGuideRegistry } from './types.js';

const grammar = 'Name each attached Fusion reference in order by type, starting at 1. Put a space after each label. For example, “Keep the jacket from @Image1 and follow the camera move in @Video1 to the rhythm of @Audio1 ”. Assign each file a role such as identity, wardrobe, setting, motion or sound. Never invent indices or wrap labels in brackets.';

function guide(mode: 't2v' | 'i2v' | 'r2v' | 'a2v', title: string, direction: string) {
  const referenceGrammar = mode === 'r2v' || mode === 'a2v' ? grammar : null;
  return modelPromptGuide({
    family: 'pixverse-v7',
    models: ['pixverse-v7'],
    mode,
    title: 'PixVerse V7 ' + title,
    referenceGrammar,
    rules: [
      direction,
      ...(referenceGrammar ? [referenceGrammar] : []),
      CREATIVE_INTENT_FIDELITY_GUIDANCE,
      'Return only the final video prompt. Describe concrete subject action, setting, camera framing and movement, lighting and pacing. Write spoken dialogue verbatim in double quotes when audio is enabled. Express exclusions positively. No titles, preambles, markdown fences or explanations.',
    ],
    notes: [
      'PixVerse V7 is SFW-only. Its moderation applies regardless of the Sogni filter setting. There is no uncensored variant. Never switch models automatically.',
      'Use 3-60 whole seconds (default 5) at 24 fps. Choose 480p, 720p (default), 1080p or 2K and a fixed ratio of 21:9, 16:9, 3:2, 4:3, 1:1, 3:4, 2:3 or 9:16. Seed range is 0-2147483647.',
      'Native audio is on by default at no extra charge. Premium Spark is billed for output seconds plus the sum of reference video seconds rounded up once.',
      'Keep the prompt within 20,000 characters. MP4 only. No end frame, edit, extension, last-frame export, task type, LoRAs, negative prompt or prompt extend.',
    ],
  });
}

export const PIXVERSE_PROMPT_GUIDES: Pick<ModelPromptGuideRegistry, 'pixverse-v7'> = {
  'pixverse-v7': {
    t2v: guide('t2v', 'text-to-video', 'Use generate_video. Turn the request into a sequence of visible actions that fits the running time.'),
    i2v: guide('i2v', 'image-to-video', 'Use animate_photo with one opening image and no other references. Describe how that frame comes to life and how the subject and camera move.'),
    r2v: guide('r2v', 'Fusion reference-to-video', 'Use generate_video with up to 30 images, 5 videos and 5 audio clips (40 total). Each clip must run 3-30 seconds, with at most 30 seconds combined per type. Audio-only Fusion is allowed.'),
    a2v: guide('a2v', 'audio-only Fusion', 'Use generate_video with 1-5 audio clips, 3-30 seconds each and 30 seconds total. Time visible actions and cuts to specific cues in @Audio1 and subsequent tracks.'),
  },
};
