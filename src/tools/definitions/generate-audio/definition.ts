import type { ToolDefinition } from '../types.js';

export const definition: ToolDefinition = {
  type: 'function',
  function: {
    name: 'generate_audio',
    description:
      'Score a video with synced scenes and Foley, translate/dub a video performance, or separate an audio track into speech, music, and sound-effects stems using ByteDance Seed Audio 1.5 (Premium Spark). Use only when the user asks for Seed Audio 1.5, video soundtracking/Foley, video dubbing/translation, or audio stem separation; use generate_music for standalone songs and generate_speech for plain TTS. Audio-only (video frames stay unchanged): same-script ADR tracks filmed lips closely; translate swaps EN/ZH speech across 30 languages with studio-dub timing and original Foley/music intact. For newly animated mouth shapes, use Seedance 2.6 Edit with @Video1 + @Audio1.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        operation: {
          type: 'string',
          enum: ['generate', 'separate', 'translate'],
          description:
            '"generate" (default): create synced scenes, dialogue, ambience, and Foley from text and optional video/audio/image references. "separate": split one audio track into clean stems (speech, music, SFX) named in prompt. "translate": dub/translate a reference video into dubbing.targetLanguage (omit prompt).',
        },
        model: {
          type: 'string',
          enum: ['seed-audio-1-5', 'seed-audio-1-5-uncensored'],
          description:
            '"seed-audio-1-5" (default) or "seed-audio-1-5-uncensored" (opt-in mature edition, same price; use only when the user asks for uncensored Seed Audio with the Sensitive Content Filter off).',
        },
        prompt: {
          type: 'string',
          maxLength: 10000,
          description:
            'Scene/soundtrack script for "generate" (quote spoken lines; bind voice refs with @Audio 1..@Audio 6; omit @Video), or numbered target stems for "separate". Omit for "translate".',
        },
        videoSourceIndex: {
          type: 'integer',
          description:
            'Source video index (negative for uploads, 0-based for generated). Required for "translate"; optional for "generate" video scoring.',
        },
        reference_video_url: {
          type: 'string',
          description: 'REST alternative to videoSourceIndex: retrievable video URL.',
        },
        audioSourceIndices: {
          type: 'array',
          maxItems: 6,
          items: { type: 'integer' },
          description:
            'Audio reference indices (up to 6 voice/audio clips for "generate", or exactly 1 track for "separate").',
        },
        reference_audio_urls: {
          type: 'array',
          maxItems: 6,
          items: { type: 'string' },
          description: 'REST alternative to audioSourceIndices: retrievable audio URLs.',
        },
        imageSourceIndex: {
          type: 'integer',
          description:
            'Optional single image reference for "generate" (mutually exclusive with video/audio references).',
        },
        reference_image_url: {
          type: 'string',
          description: 'REST alternative to imageSourceIndex: retrievable image URL.',
        },
        include: {
          type: 'array',
          items: {
            type: 'string',
            enum: [
              'video_url',
              'subtitles.srt',
              'subtitles.jsonl',
              'subtitles_source.srt',
              'subtitles_source.jsonl',
            ],
          },
          description:
            'Extra deliverables: "video_url" (muxed MP4, requires video input), target subtitles, or source subtitles ("translate" only). Not accepted with "separate".',
        },
        dubbing: {
          type: 'object',
          additionalProperties: false,
          description:
            'Required for operation="translate": target dubbing language and optional glossary/subtitle controls.',
          properties: {
            targetLanguage: { type: 'string', minLength: 1 },
            glossaries: {
              type: 'array',
              maxItems: 20,
              items: {
                type: 'object',
                additionalProperties: false,
                properties: {
                  source: { type: 'string', minLength: 1 },
                  target: { type: 'string' },
                },
                required: ['source'],
              },
            },
            customSubtitleUrl: { type: 'string' },
            dialogueEnhancement: {
              type: 'string',
              enum: ['off', 'low', 'medium', 'high'],
            },
          },
          required: ['targetLanguage'],
        },
        maxBilledSeconds: {
          type: 'integer',
          minimum: 1,
          maximum: 2160,
          description: 'Max billed seconds cap: 1-360 for "generate", or 1-2160 combined across up to 6 stems for "separate".',
        },
        outputFormat: {
          type: 'string',
          enum: ['mp3', 'wav', 'ogg', 'pcm'],
          description: 'Audio file format; default wav.',
        },
        sampleRate: {
          type: 'integer',
          enum: [8000, 16000, 24000, 32000, 44100, 48000],
          description: 'Output sample rate in Hz (ogg requires 48000).',
        },
        speechRate: {
          type: 'integer',
          minimum: -50,
          maximum: 100,
          description: 'generate only: speech rate offset (-50 to 100).',
        },
        pitchRate: {
          type: 'integer',
          minimum: -12,
          maximum: 12,
          description: 'generate only: pitch offset in semitones (-12 to 12).',
        },
        loudnessRate: {
          type: 'integer',
          minimum: -50,
          maximum: 100,
          description: 'generate only: loudness offset (-50 to 100).',
        },
      },
      required: [],
    },
  },
};
