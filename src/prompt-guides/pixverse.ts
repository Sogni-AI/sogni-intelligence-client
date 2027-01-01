/**
 * PixVerse V7 prompt rules.
 *
 * Canonical source of truth imported by @sogni/creative-agent and published prompt guides. They follow
 * PixVerse's own V7 prompting skill (github.com/PixVerseAI/skills, pixverse-v7-prompting, 2026-12-23).
 * Sogni submits each reference under the case-sensitive name Image1, Video1 or Audio1.
 */

import { CREATIVE_INTENT_FIDELITY_GUIDANCE } from './shared.js';
import {
  modelPromptGuide,
  type ModelPromptGuide,
  type ModelPromptGuideRegistry,
} from './types.js';

export const PIXVERSE_SCRIPT_GUIDANCE = `SCRIPT: Describe what is seen and heard, in time order. Replace vague wording with visible detail (position, distance, direction, order, end state) and keep the scale and intensity the artist asked for. When the artist leaves the look open, choose a real place and time of day that suit the subject, and say where the light comes from. Keep style words, but leave out quality tags such as "masterpiece" or "4K". Describe only what the chosen shot size and angle can show. Put words that must appear on screen in double quotes, and say where they appear. Match the length to the idea: one simple action needs a few sentences, not a shot list.`;

export const PIXVERSE_TIMELINE_GUIDANCE = `TIMELINE: One clock runs from 0 to the end of the clip. Use the format that fits.
Several shots (a story, a conversation, an ad, a scene with changing views). Every shot label is a cut:
Begin with a few plain sentences on the style, who is where, the light, and music or ambience that runs throughout. Then:
shot1 | 0–4 s: the shot size and camera position, what happens in order with speech and sounds beside the action, and the end state.
shot2 | 4–8.5 s: Cut to the new shot size and camera position, what happens, and the end state.
One unbroken shot (when the artist asks for one, or for one simple action or performance):
Begin the same way and include the words "one continuous take". Then:
0–4 s: what happens, and how the camera moves.
4–9 s: what changes next.
The ranges follow on from each other and end exactly at the clip length. Give each range one main change, and leave room for speech and pauses. Mark an exact moment to a tenth of a second when it matters ("2.4 s: the base hits the bar with a crisp knock"). Let the idea set the pace and vary the shot lengths: fast cuts need shots of one or two seconds, a quiet moment needs longer. As a guide, use one to three shots up to 15 seconds, four to eight for 30 seconds and eight to ten for 60 seconds, and more when the artist wants fast cuts.
In every shot, use the same name and identifying details for each person or product, with any lettering on it in double quotes. At each camera turn, say where the camera travels, where it points and where the subject sits in frame. End on the final composition, a hold or a fading sound.
A request that already has its own times, shots or finished script keeps them. Fix only what this model needs.`;

export const PIXVERSE_SOUND_GUIDANCE = `SOUND: Put each short sound beside the action that makes it, and say when music or ambience starts, fades and ends. Never write that there is no music, speech or captions unless the artist asked for that. For each spoken line, write the speaker, the language, the tone and the exact words in double quotes, next to what the speaker is doing (she says softly in French, "Encore une fois.").`;

export const PIXVERSE_FIRST_FRAME_GUIDANCE = `STARTING FRAME: The supplied image is the first frame. Name its subjects so they can be told apart, but do not describe the image again. Start from the existing pose and write what changes next. Never call it @Image1 .`;

export const PIXVERSE_REFERENCE_GRAMMAR_GUIDANCE = `REFERENCES: Name each attached file @Image1 , @Video1 or @Audio1 , numbered by type in the order attached, with a space after every label and no brackets. Use every attached file, and never a number that is not attached. Give each one a job and say what to keep or change. Identify several people in one image by position or appearance.
- Motion: "The cat from @Image1 performs the dance from @Video1 . Take only the movement and rhythm from @Video1 ." When a video drives the whole clip, that video is the timeline: write one short paragraph on who performs it, where, and what to take from each file, from its first frame to its last. It already holds the moves, cuts and timing, so write none of your own.
- Sound: "Use the voice in @Audio1 for the woman" or "Match the cuts to the rhythm of @Audio1 ." Do not claim to know what a video or audio file contains beyond what the artist says.`;

export const PIXVERSE_OUTPUT_CONTRACT_GUIDANCE = `OUTPUT: Return only the final video prompt, with no title, preamble, markdown or explanation. Write the whole prompt in the language the artist wrote in (a German request gets a German prompt), and keep each spoken line in its own language. Do not add characters, dialogue or plot turns the artist did not ask for. PixVerse V7 takes no separate negative prompt: put what the artist wants left out in one short closing sentence, and leave out nothing they did not mention. PixVerse accepts safe-for-work content only.`;

const PIXVERSE_NOTES: readonly string[] = [
  'PixVerse V7 is SFW-only. Its moderation applies regardless of the Sogni filter setting. There is no uncensored variant. Never switch models automatically.',
  'Use 3-60 whole seconds (default 5) at 24 fps. Choose 480p, 720p (default), 1080p or 2K and a fixed ratio of 21:9, 16:9, 3:2, 4:3, 1:1, 3:4, 2:3 or 9:16. Seed range is 0-2147483647.',
  'One render can hold many timed shots, with speech in several languages, sound effects, music and readable on-screen text. Cuts usually land within a tenth of a second. PixVerse calls lengths over 30 seconds a beta.',
  'Native audio is on by default at no extra charge. Premium Spark is billed for output seconds plus the sum of reference video seconds rounded up once.',
  'Keep the prompt within 20,000 characters. MP4 only. No end frame, edit, extension, last-frame export, task type, LoRAs or negative prompt.',
];

const PIXVERSE_FUSION_LIMITS =
  'Fusion takes up to 30 images, 5 videos and 5 audio clips (40 total). Each clip must run 3-30 seconds, with at most 30 seconds combined per type. Audio-only Fusion is allowed.';

function pixverseGuide(
  mode: 't2v' | 'i2v' | 'r2v' | 'a2v',
  title: string,
  modeRules: readonly string[],
  limits?: string,
): ModelPromptGuide {
  return modelPromptGuide({
    family: 'pixverse-v7',
    models: ['pixverse-v7'],
    mode,
    title: `PixVerse V7 ${title}`,
    referenceGrammar: modeRules.includes(PIXVERSE_REFERENCE_GRAMMAR_GUIDANCE) ? PIXVERSE_REFERENCE_GRAMMAR_GUIDANCE : null,
    rules: [
      ...modeRules,
      CREATIVE_INTENT_FIDELITY_GUIDANCE,
      PIXVERSE_SCRIPT_GUIDANCE,
      PIXVERSE_TIMELINE_GUIDANCE,
      PIXVERSE_SOUND_GUIDANCE,
      PIXVERSE_OUTPUT_CONTRACT_GUIDANCE,
    ],
    notes: [...(limits ? [limits] : []), ...PIXVERSE_NOTES],
  });
}

export const PIXVERSE_PROMPT_GUIDES: Pick<ModelPromptGuideRegistry, 'pixverse-v7'> = {
  'pixverse-v7': {
    t2v: pixverseGuide('t2v', 'text-to-video', []),
    i2v: pixverseGuide('i2v', 'image-to-video', [PIXVERSE_FIRST_FRAME_GUIDANCE], 'Use one opening image and no other references.'),
    r2v: pixverseGuide('r2v', 'Fusion reference-to-video', [PIXVERSE_REFERENCE_GRAMMAR_GUIDANCE], PIXVERSE_FUSION_LIMITS),
    a2v: pixverseGuide('a2v', 'audio-only Fusion', [PIXVERSE_REFERENCE_GRAMMAR_GUIDANCE], PIXVERSE_FUSION_LIMITS),
  },
};
