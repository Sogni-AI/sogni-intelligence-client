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

export const PIXVERSE_SCRIPT_GUIDANCE = `SCRIPT: Describe what is seen, in time order. Replace vague wording with visible detail (position, distance, direction, order, end state) and keep the scale and intensity the artist asked for. If a live-action scene has no place or light, choose ones that suit the subject. Leave abstract, graphic and animated ideas as they are. Keep style words, but leave out quality tags such as "masterpiece" or "4K". Describe only what the chosen shot size and angle can show, and put a small detail in a close-up. Put words that must appear on screen in double quotes, and say where they appear. Match the length to the idea: one simple action needs a few plain sentences, with no times and no shot list.
A request that already has its own times, shots or finished wording keeps them exactly. A request to use the text as it is comes back unchanged. A request to fix one thing changes only the sentences that control it.`;

export const PIXVERSE_TIMELINE_GUIDANCE = `TIMELINE: When several things happen, put them on one clock that runs from 0 to the end of the clip. Use the format that fits, with times that suit this clip.
Several shots (a story, a conversation, an ad, a scene with changing views). Every shot label is a cut:
Begin with a few plain sentences on the style, who is where and the light. Then:
shot1 | 0–4 s: the shot size and camera position, what happens in order, and the end state.
shot2 | 4–8.5 s: Cut to the new shot size and camera position, what is seen first, what happens, and the end state.
One unbroken shot (when the artist asks for one, or for one performance):
Begin the same way and say that it is one continuous take. Then:
0–4 s: what happens, and how the camera moves.
4–9 s: what changes next.
The ranges follow on from each other and end exactly at the clip length. Give each range one main change and enough time to finish it. Mark an exact moment to a tenth of a second when it matters. Let the idea set how many shots there are and how long each one lasts: fast cuts are short and uneven, a quiet moment is longer.
In every shot, use the same name and identifying details for each person or product, with any lettering on it in double quotes. When the camera moves, say where it travels, where it points and where the subject sits in frame. End on the final composition or a hold.`;

export const PIXVERSE_SOUND_GUIDANCE = `SOUND: Name any music or ambience in the opening sentences, and say when it starts, fades and ends. Put each short sound beside the action that makes it. For each spoken line, write the speaker, the language, the tone and the exact words in double quotes, next to what the speaker is doing (she says softly in French, "Encore une fois."). State pauses and overlaps. Write no speech the artist did not ask for. Never write that there is no music, speech or captions unless the artist asked for that.`;

export const PIXVERSE_FIRST_FRAME_GUIDANCE = `STARTING FRAME: The supplied image is the first frame. Name its subjects so they can be told apart, but do not describe the image again. Start from the existing pose and write what changes next. Never call it @Image1 .`;

export const PIXVERSE_REFERENCE_GRAMMAR_GUIDANCE = `REFERENCES: Name each attached file @Image1 , @Video1 or @Audio1 , numbered by type in the order attached, with a space after every label and no brackets. Use every attached file the artist has not ruled out, and never a number that is not attached. Give each one a job and say what to keep or change. Identify several people in one image by position or appearance. Describe only what the artist tells you about a file, and do not claim to know what a video or audio file contains.
- Change part of a video: "Replace the woman's coat in @Video1 with the red coat from @Image1 . Keep her movement, the camera and everything else."
- Borrow one thing: "Use the slow push-in from @Video1 for the final shot." The rest of the clip keeps its own timeline.
- Copy a whole performance: "The cat from @Image1 performs the dance from @Video1 . Take only the movement and rhythm from @Video1 ." Here the video already holds the moves, cuts and timing. Unless the artist gives times, write one short paragraph on who performs it, where, and what to take from each file, and no times of your own.
- Sound: "Use the voice in @Audio1 for the woman" or "Match the cuts to the rhythm of @Audio1 ."`;

export const PIXVERSE_AUDIO_ONLY_GUIDANCE = `AUDIO ONLY: No picture or video is attached, so the words must carry the people, the place and the look. Tie visible actions and cuts to the cues the artist names in @Audio1 . Do not invent the time of a cue you have not been given.`;

export const PIXVERSE_OUTPUT_CONTRACT_GUIDANCE = `OUTPUT: Return only the final video prompt, with no title, preamble, markdown or explanation. Write the whole prompt in the language the artist wrote in (a German request gets a German prompt), and keep quoted words in their own language. Do not add characters, dialogue or plot turns the artist did not ask for. PixVerse V7 takes no separate negative prompt: state what the artist wants left out in the shot where it applies, or in one short sentence if it applies throughout, and leave out nothing they did not mention. PixVerse accepts safe-for-work content only.`;

const PIXVERSE_NOTES: readonly string[] = [
  'PixVerse V7 is SFW-only. Its moderation applies regardless of the Sogni filter setting. There is no uncensored variant. Never switch models automatically.',
  'Use 3-60 whole seconds (default 5) at 24 fps. Choose 480p, 720p (default), 1080p or 2K and a fixed ratio of 21:9, 16:9, 3:2, 4:3, 1:1, 3:4, 2:3 or 9:16. Seed range is 0-2147483647.',
  'One render can hold many timed shots, with speech in several languages, sound effects, music and readable on-screen text. Times can be given to a tenth of a second, but cuts can drift on a long script. PixVerse calls lengths over 30 seconds a beta.',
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
    a2v: pixverseGuide('a2v', 'audio-only Fusion', [PIXVERSE_REFERENCE_GRAMMAR_GUIDANCE, PIXVERSE_AUDIO_ONLY_GUIDANCE], PIXVERSE_FUSION_LIMITS),
  },
};
