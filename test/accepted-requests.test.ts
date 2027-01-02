/**
 * A video request that the last release accepted must still be accepted, and
 * cleaned the same way. Chat and the API pass every tool call through this
 * check, so a new rule here refuses requests that used to render (4.53.0 did).
 *
 * `previous-release` is the published package named in devDependencies. Move it
 * forward after a release. To refuse something on purpose, say why in
 * INTENDED below, never by moving the baseline first.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { validateAndNormalizeHostedToolArguments as check } from '../src/contracts/hostedToolValidation.js';
import { generationToolDefinitions as tools } from '../src/tools/index.js';

const load = createRequire(import.meta.url);
const previousCheck: typeof check = load('previous-release/contracts').validateAndNormalizeHostedToolArguments;
const previousTools: typeof tools = load('previous-release/tools').generationToolDefinitions;

type Args = Record<string, unknown>;
const INTENDED: ((tool: string, args: Args) => boolean)[] = [];

const FIELDS: Record<string, unknown[]> = {
  prompt: ['Pan', 'Pan', 'Pan', '', null],
  ratio: [undefined, 'adaptive', '16:9', '9:16', '21:9', '3:2', null],
  aspectRatio: [undefined, '720x1280', '16:9', null],
  duration: [undefined, 1, 2, 5, 5.5, 15, 30, 60, '5', null],
  targetResolution: [undefined, 480, 720, 768, 1080, 1440, 2160, null],
  generateAudio: [undefined, true, false, 'false', null],
  outputFormat: [undefined, 'mov', 'mp4'],
  returnLastFrame: [undefined, true, false],
  negativePrompt: [undefined, 'x', ''],
  expandPrompt: [undefined, true, false],
  numberOfVariations: [undefined, 1, 3, 16],
  fps: [undefined, undefined, 24, 30],
  seed: [undefined, undefined, 7, -1],
};
const MEDIA: Record<string, Args[]> = {
  generate_video: [
    {}, { referenceTaskType: 'reference' }, { referenceTaskType: 'edit' }, { referenceVideoIndices: [0] },
    { referenceImageIndices: [0, 1], referenceAudioIndices: [0] }, { referenceImageIndices: [...Array(31).keys()] },
  ],
  animate_photo: [
    { sourceImageIndex: 0 }, { sourceImageIndices: [0, 1, 2] }, { sourceImageIndex: 0, frameRole: 'end' },
    { sourceImageIndex: 0, frameRole: 'both', endImageIndex: 1 },
  ],
};
const OPTIONS = [{}, { stripUnknownProperties: true }, { coercePrimitives: true, stripUnknownProperties: true }];

test('video requests the last release accepted are still accepted and cleaned the same way', () => {
  let state = 20270101;
  const pick = <T>(list: T[]): T => list[(state = (state * 48271) % 2147483647) % list.length];
  let accepted = 0;
  const broken: string[] = [];
  for (const [tool, media] of Object.entries(MEDIA)) {
    const models = previousTools.find((t) => t.function.name === tool)!.function.parameters.properties.videoModel as { enum: string[] };
    for (const videoModel of models.enum) for (const extra of media) for (let i = 0; i < 90; i++) {
      const args: Args = { videoModel, ...extra };
      // Change a few fields at a time: a request with every field odd is refused anyway.
      args.prompt = 'Pan';
      for (let n = 0; n < 4; n++) {
        const field = pick(Object.keys(FIELDS));
        const value = pick(FIELDS[field]);
        if (value === undefined) delete args[field]; else args[field] = value;
      }
      if (INTENDED.some((isIntended) => isIntended(tool, args))) continue;
      const options = pick(OPTIONS);
      const before = previousCheck(previousTools as never, tool, structuredClone(args), options);
      if (!before.ok) continue;
      accepted++;
      const now = check(tools as never, tool, structuredClone(args), options);
      if (!now.ok) broken.push(`refused: ${now.errors[0]} ${JSON.stringify(args)}`);
      else if (JSON.stringify(now.cleaned) !== JSON.stringify(before.cleaned)) broken.push(`changed: ${JSON.stringify(args)}`);
    }
  }
  assert.ok(accepted > 5000, `only ${accepted} requests were accepted before, too few to prove anything`);
  assert.deepEqual(broken.slice(0, 5), [], `${broken.length} of ${accepted} accepted requests broke`);
});
