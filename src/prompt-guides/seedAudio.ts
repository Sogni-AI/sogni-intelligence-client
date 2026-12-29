import { modelPromptGuide, type ModelPromptGuide, type ModelPromptGuideRegistry } from './types.js';

/**
 * Official BytePlus Seed Audio 1.5 prompt authoring rules.
 * Sources:
 * - https://docs.byteplus.com/en/docs/modelark/seed-audio-1-5-prompt-guide
 * - https://docs.byteplus.com/en/docs/modelark/seed-audio-1-5
 * - BytePlus official `seedaudio15-pe-noninteractive` v1.7.0 skill
 */
export const SEED_AUDIO_REFERENCE_GRAMMAR_GUIDANCE = `REFERENCE GRAMMAR: Bind attached reference voice clips in attachment order as @Audio 1 through @Audio 6 (with a space before the number), for example: Emma (@Audio 1, urgent, slightly breathless): "Give me the drive." When @Audio N is bound to a speaker, do NOT invent or guess inherent age, gender, register, rasp, or accent traits that could fight the cloned reference timbre; keep only explicitly supplied traits and @Audio N inside the speaker's parentheses, and for multi-speaker cloning state that each character preserves their own reference voice print. Never write @Video in the prompt—Seed Audio 1.5 reads an attached reference video's frames automatically. A reference image matches a single speaker's voice timbre only and cannot be combined with audio or video references.`;

export const SEED_AUDIO_VOICE_AND_DIALOGUE_GUIDANCE = `VOICE DESIGN AND VERBATIM DIALOGUE:
- Lock every supplied spoken or sung word, speaker ownership, order, number, name, foreign spelling, and language verbatim inside double quotation marks ("..."). Put delivery notes, pauses, and emphasis instructions outside the quotes—never inside spoken words. Seed Audio 1.5 never invents dialogue on its own, so any requested narration or character speech must have its exact words in quotes.
- Consistent character line format: Character (stable vocal profile or @Audio N) + current-line delivery/channel/breath + precise vocal verb: "exact spoken line". Order first-appearance parentheses as: perceived age & gender -> vocal register & body -> vocal texture -> stable demeanor -> accent / @Audio N. Keep temporary emotions, whispering, crying, phone distortion, distance, and pace outside parentheses.
- Pure text-to-audio without @Audio N references: conservatively fill a grounded, natural baseline vocal profile (age/gender, register, 1-2 texture/demeanor traits) on each speaker's first appearance, giving multiple speakers clearly distinct registers/timbres. Avoid vague adjectives like "pleasant" or "sophisticated".
- Nonverbal vocals: describe performer, position, and intensity naturally (or use brief angle-bracket cues like <soft breath> or <soft throat clearing> in timeline scripts) without duplicating them as spoken onomatopoeia.
- Distinguish background/radio vocal songs (music layer) from on-scene character singing (voice layer: Character (...) sings: "lyrics"), never duplicating lyrics across both.`;

export const SEED_AUDIO_MUSIC_DESIGN_GUIDANCE = `MUSIC SCORING AND LAYER BALANCE:
- For any newly composed or expanded music cue, state genre/atmosphere, instruments and their roles (melody/bass/harmony/rhythm), performance technique, melodic/harmonic character, key or mode, meter and rhythmic pattern, approximate BPM with beat unit, and how the cue enters, ducks beneath speech, and resolves. Define a continuous cue once near the top (after any recording constraints or total duration) and describe only local changes or endings later.
- CRITICAL SCOPE RULE: Whenever the prompt contains any spoken dialogue, narration, or character singing, NEVER write "no voices" in the music description—always write "purely instrumental score with no singing or lyrics". Reserve "no voices" strictly for completely voice-free works.
- Keep underscore low and spacious in the midrange beneath dialogue; state explicitly when a preceding musical cue stops before introducing a new cue with different key/meter/BPM. Respect no-music, dry-voice, and silence constraints strictly.`;

export const SEED_AUDIO_FOLEY_AND_SPACE_GUIDANCE = `AMBIENCE, SPACE, AND FOLEY:
- Open with one concrete spatial acoustic bed per physical setting (specific room/environment, wet/dry reverb and mic proximity, continuous background bed, and duration scope). For clean dry voice-overs, use an explicit [Recording Constraints] block locking dry close-miked speech with an ultra-low studio noise floor.
- Anchor action/Foley sounds onto dialogue and scene beats using clear relational timing ("right at the start of the line", "beneath speech", "during the brief pause", "immediately after the line") with source, physical material/mechanism, acoustic texture, distance, and clean decay—limit each scene to 3-5 focused effects rather than cluttered lists.
- Never stretch ending-only or local ambience across the entire piece. For 2-6 minute pieces without locked dense timelines, leave natural ambience/action breathing room between lines to avoid late-piece rushing.`;

export const SEED_AUDIO_TIMING_GUIDANCE = `STRUCTURE AND TIMING AUTHORIZATION:
- Choose the prompt structure that matches the control needed: (1) Simple description (with optional [Recording Constraints]) for short voice-overs or clean beds; (2) Chronological audio script with [BGM] and [SFX] blocks for dramatic scenes; or (3) Timeline script with [General Requirements], [Speakers], and [Timeline] using [start s:end s] or 00:00-00:05 ranges when exact synchronization is requested.
- Do not fabricate segmented timestamps if the artist only gave a total duration—use chronological cues ("first", "then", "at the end") instead. When the artist supplies explicit multi-segment timestamps or a target total duration, treat those timestamps as hard sync anchors and preserve them without shifting boundaries.
- When timecodes, speaker labels, or on-screen titles appear, include: "Speak only the lines inside quotation marks aloud; do not read speaker labels, timecodes, or stage directions."`;

export const SEED_AUDIO_VIDEO_GUIDANCE = `VIDEO-TO-AUDIO AND RECASTING (TV2A / TAV2A):
- Translate audio-relevant visual cues into sound while stripping purely visual instructions (4K/8K, lens focal length, depth of field, color grading, aspect ratio, clothing colors): (1) map shot distance (close-up, medium, wide) to close-mic, mid-distance, or far-field perspective and reverb; (2) keep physical materials, spatial layout, and directional motions (approaching, receding, turning); (3) preserve deliberate audio-visual contrast (such as sudden silence during continuing visual action).
- Never invent camera whooshes for camera moves, falling rain merely from wet ground, or unspoken lines for silent mouths. Keep display-only on-screen text silent unless reading it aloud was requested.
- For character recasting against video, pair the video with up to 6 reference voice clips (@Audio 1..@Audio 6), specify which character speaks each exact quoted line, and keep diegetic room acoustics and Foley locked to the picture.
- Audio-first / lip-sync expectation: Seed Audio 1.5 generates and muxes audio only—it never edits video pixels or re-animates mouth movements. Video to Audio replaces the entire audio track, and same-script ADR or voice recasting tracks filmed lips closely; Dub Video (operation="translate") swaps only EN/ZH speech across 30 target languages/locales with studio-dub timing while keeping original Foley, music, and ambience intact. When newly animated mouth shapes are required for rewritten or translated close-up dialogue, pair the generated audio as @Audio1 with the source video as @Video1 in Seedance 2.6 Edit.`;

export const SEED_AUDIO_SEPARATE_GUIDANCE = `AUDIO TRACK SEPARATION (STEM EXTRACTION):
- State the exact track count and define every track positively by what to KEEP using numbered labels ("Separate the audio into N tracks: Track 1: ...; Track 2: ...")—never define a track only by what to exclude. Up to 6 output tracks are supported (max 360s source audio, up to 2,160 combined track-seconds).
- NEVER use visual cues or unseen video context ("man in blue shirt", "person on the left"). Identify targets strictly by audible traits (gender, age group, pitch/timbre, acoustic mechanism) or exact quoted lines.
- Complex or same-gender multi-speaker clips (gold standard): quote 1-3 distinctive verbatim utterances (or all lines for long audio) spoken by the target speaker so the model locks onto the right voice across volume/emotion shifts. Preserve quote anchors verbatim without adding performance directions.
- Music and composite tracks: explicitly state whether singing/vocals belong inside the music track ("background music including the male singing") vs pure instrumental BGM, and state explicit merged stems when requested ("voice and BGM combined in Track 1").
- Sound effects: name the exact sound and its acoustic mechanism/texture ("metallic sword-clashing", "liquid pouring gurgle", "sneakers squeaking on hardwood") rather than vague nouns ("ambient sound", "the knife").
- Do NOT invent new music, key, BPM, Foley, timing slices, or reperformance instructions in a separation prompt.`;

const SEED_AUDIO_MODELS = [
  'seed-audio-1-5',
  'seed-audio-1.5',
  'seed-audio',
  'seed-audio-1-5-uncensored',
  'seed-audio-1.5-uncensored',
  'seed-audio-uncensored',
] as const;

const SEED_AUDIO_NOTES = [
  'Unified multimodal scene-audio model (up to 6 minutes / 10,000 prompt characters): text-to-audio, multimodal reference-to-audio (up to 6 voice clips @Audio 1..@Audio 6, or 1 video + up to 6 voice clips, or 1 standalone character image), video translation/dubbing (30 languages, no prompt), and stem separation (up to 6 tracks, 2,160 combined track-seconds).',
  'Never write @Video in a prompt; Seed Audio 1.5 reads attached reference video frames automatically. Reference images cannot be combined with audio or video references.',
  'Audio-first (never alters video pixels): Video to Audio replaces the full soundtrack and same-script ADR tracks filmed lips closely; Dub Video swaps EN/ZH speech across 30 target languages/locales with studio-dub timing and original Foley/music intact; newly animated mouth shapes require Seedance 2.6 Edit (@Video1 + @Audio1).',
  'Generation supports speechRate (-50..100), loudnessRate (-50..100), and pitchRate (-12..12); output formats are wav, mp3, pcm (8-48 kHz) and ogg_opus (48 kHz).',
] as const;

export const SEED_AUDIO_PROMPT_GUIDES: Pick<ModelPromptGuideRegistry, 'seed-audio-1.5'> = Object.freeze({
  'seed-audio-1.5': Object.freeze({
    scene: modelPromptGuide({
      family: 'seed-audio-1.5',
      mode: 'scene',
      title: 'Seed Audio 1.5 scene & soundtrack generation',
      models: SEED_AUDIO_MODELS,
      referenceGrammar: SEED_AUDIO_REFERENCE_GRAMMAR_GUIDANCE,
      rules: [
        SEED_AUDIO_REFERENCE_GRAMMAR_GUIDANCE,
        SEED_AUDIO_VOICE_AND_DIALOGUE_GUIDANCE,
        SEED_AUDIO_FOLEY_AND_SPACE_GUIDANCE,
        SEED_AUDIO_MUSIC_DESIGN_GUIDANCE,
        SEED_AUDIO_TIMING_GUIDANCE,
      ],
      notes: SEED_AUDIO_NOTES,
    }),
    video: modelPromptGuide({
      family: 'seed-audio-1.5',
      mode: 'video',
      title: 'Seed Audio 1.5 video scoring, Foley & character recast',
      models: SEED_AUDIO_MODELS,
      referenceGrammar: SEED_AUDIO_REFERENCE_GRAMMAR_GUIDANCE,
      rules: [
        SEED_AUDIO_REFERENCE_GRAMMAR_GUIDANCE,
        SEED_AUDIO_VIDEO_GUIDANCE,
        SEED_AUDIO_VOICE_AND_DIALOGUE_GUIDANCE,
        SEED_AUDIO_FOLEY_AND_SPACE_GUIDANCE,
        SEED_AUDIO_MUSIC_DESIGN_GUIDANCE,
        SEED_AUDIO_TIMING_GUIDANCE,
      ],
      notes: SEED_AUDIO_NOTES,
    }),
    separate: modelPromptGuide({
      family: 'seed-audio-1.5',
      mode: 'separate',
      title: 'Seed Audio 1.5 audio track separation',
      models: SEED_AUDIO_MODELS,
      referenceGrammar: null,
      rules: [SEED_AUDIO_SEPARATE_GUIDANCE],
      notes: SEED_AUDIO_NOTES,
    }),
  }),
});
