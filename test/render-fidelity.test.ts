import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import {
  FIDELITY_VERIFIER_MODEL,
  FidelityInputError,
  FidelityReviewRequired,
  FidelityUnsupportedModelError,
  assertFidelityPayload,
  buildFidelityVerifierRequest,
  checkFidelityDraft,
  fidelityRewriteInstruction,
  fidelitySourceSegments,
  freezeFidelityRequest,
  readFidelityVerdict,
  runFidelityCheckedRewrite,
  type FidelityCompletion,
  type FidelityDraft,
  type FidelityIssueClass,
  type FidelityRequest,
  type FidelitySlot,
  type FrozenFidelity,
} from '../src/contracts/index.js';

const image = (id: string, role: FidelitySlot['role'] = 'reference', subject?: string): FidelitySlot =>
  ({ id, kind: 'image', role, ...(subject ? { subject } : {}) });

interface Family {
  model: string;
  operation: FidelityRequest['operation'];
  slots: FidelitySlot[];
  /** A faithful draft that binds every labelled slot. */
  prompt: string;
  negative?: string;
}

// One representative request per declared family and operation, image and video.
const FAMILIES: Family[] = [
  { model: 'wan3', operation: 'video', slots: [image('a'), image('b'), { id: 'v', kind: 'video', role: 'reference' }, { id: 's', kind: 'audio', role: 'reference' }],
    prompt: 'Image 1 hands the map to Image 2 while Video 1 sets the pace and Audio 1 plays.' },
  { model: 'wan3', operation: 'video', slots: [image('f', 'first_frame'), image('l', 'last_frame')], prompt: 'The harbor fills with fog.' },
  { model: 'wan3.0-spicy-video', operation: 'video', slots: [image('l', 'last_frame')], prompt: 'She walks toward the camera and stops.' },
  { model: 'seedance2-5', operation: 'video', slots: [image('a'), image('b'), { id: 'v', kind: 'video', role: 'reference' }, { id: 's', kind: 'audio', role: 'reference' }],
    prompt: '@Image1 dances with @Image2, moving like @Video1, to @Audio1.' },
  { model: 'seedance2-5-flash', operation: 'video', slots: [image('a')], prompt: '@Image1 waves.' },
  { model: 'seedance2', operation: 'video', slots: [image('a'), { id: 's', kind: 'audio', role: 'reference' }], prompt: '@Image1 sings along to @Audio1.' },
  { model: 'minimax-h3-r2v-balanced', operation: 'video',
    slots: [image('a'), { id: 'v', kind: 'video', role: 'reference', soundtrack: true }, { id: 's', kind: 'audio', role: 'reference' }],
    prompt: 'detailed_description: [Shot 1] <Picture 1> walks in, matching <Video 1>, over <Audio 2>.' },
  { model: 'minimax-h3-i2v', operation: 'video', slots: [image('f', 'first_frame'), { id: 'k', kind: 'image', role: 'keyframe', atSeconds: 2.5 }],
    prompt: 'integrated_multimodal_description: [Shot 1] The kite rises.' },
  { model: 'happyhorse-1.1-r2v', operation: 'video', slots: [image('a'), image('b')], prompt: '[Image 1] chases [Image 2] across the yard.' },
  { model: 'happyhorse-1.1-i2v', operation: 'video', slots: [image('f', 'first_frame')], prompt: 'The horse lifts its head.' },
  { model: 'ltx25', operation: 'video', slots: [image('f', 'first_frame')], prompt: 'She smiles at the lens.', negative: 'camera shake' },
  { model: 'ltx23', operation: 'video', slots: [image('f', 'first_frame'), { id: 'voice', kind: 'audio', role: 'voice' }], prompt: 'He says hello.', negative: 'music' },
  { model: 'wan22', operation: 'video', slots: [image('f', 'first_frame')], prompt: 'Leaves fall slowly.', negative: 'people' },
  { model: 'krea-2-identity-edit', operation: 'edit', slots: [image('b', 'base'), image('d', 'donor')], prompt: 'Dress the person in the first image in the jacket from the second.' },
  { model: 'qwen_image_edit_2511_fp8', operation: 'edit', slots: [image('b', 'base'), image('d1', 'donor'), image('d2', 'donor')], prompt: 'Add the sofa and the lamp to the room.' },
  { model: 'flux-3-image-klein', operation: 'edit', slots: [image('b', 'base'), image('d', 'donor')], prompt: 'The pilot stands beside the clock.' },
  { model: 'gpt-image-2.5-flare', operation: 'edit', slots: [image('b', 'base'), image('d', 'donor')], prompt: 'Add the hat from the second image.' },
  { model: 'seedream-5-5', operation: 'edit', slots: [image('b', 'base')], prompt: 'Make the car matte black.' },
  { model: 'krea-2', operation: 'generate', slots: [], prompt: 'A lighthouse at dusk.' },
  { model: 'qwen-image-2512', operation: 'generate', slots: [], prompt: 'A lighthouse at dusk.', negative: 'boats' },
  { model: 'moss-image', operation: 'generate', slots: [], prompt: 'A sign that reads "OPEN".' },
  { model: 'z-image', operation: 'generate', slots: [], prompt: 'A fisherman.', negative: 'beard' },
  { model: 'z-image-turbo', operation: 'generate', slots: [], prompt: 'A fisherman.' },
  { model: 'sdxl', operation: 'generate', slots: [], prompt: 'A red fox in snow.', negative: 'trees' },
  { model: 'chroma1-hd', operation: 'generate', slots: [], prompt: 'A red fox in snow.' },
  { model: 'flux1-schnell', operation: 'generate', slots: [], prompt: 'Three green apples.' },
  { model: 'sd15', operation: 'generate', slots: [], prompt: 'A red fox in snow.', negative: 'trees' },
];

function requestOf(family: Family): FidelityRequest {
  return { model: family.model, operation: family.operation, source: 'The artist request.', slots: family.slots,
    ...(family.negative ? { negative: family.negative } : {}), settings: { duration: 5, width: 1024 } };
}

function draftOf(record: FrozenFidelity, family: Family): FidelityDraft {
  return { prompt: family.prompt, finishReason: 'stop',
    ...(record.capabilities.negativeField ? { negativePrompt: `${family.negative ?? ''}, blurry` } : {}) };
}

const classes = (issues: readonly { class: FidelityIssueClass }[]) => issues.map(issue => issue.class).sort();

for (const family of FAMILIES) {
  const name = `${family.model} ${family.operation} [${family.slots.map(slot => slot.role).join(',') || 'text'}]`;

  test(`${name}: the declared contract holds a faithful draft and catches A, B, C and D`, () => {
    const request = requestOf(family);
    const record = freezeFidelityRequest(request);
    const draft = draftOf(record, family);
    assert.deepEqual(checkFidelityDraft(record, draft), []);
    const receipt = { record, draft: { prompt: draft.prompt, negativePrompt: draft.negativePrompt }, kind: 'verified' as const };
    assert.doesNotThrow(() => assertFidelityPayload(receipt, request, draft));

    // D: an unfinished or empty reply, and a negative prompt a positive-only destination would drop.
    assert.deepEqual(classes(checkFidelityDraft(record, { ...draft, finishReason: 'length' })), ['D']);
    assert.deepEqual(classes(checkFidelityDraft(record, { prompt: '  ' })), ['D']);
    if (!record.capabilities.negativeField) {
      assert.deepEqual(classes(checkFidelityDraft(record, { ...draft, negativePrompt: 'blurry' })), ['D']);
    }
    // C: the artist's negative field must reach the destination's negative field whole.
    if (record.capabilities.negativeField && family.negative) {
      assert.deepEqual(classes(checkFidelityDraft(record, { ...draft, negativePrompt: 'blurry' })), ['C']);
    }

    const labelled = record.labels.flatMap((label, index) => (label ? [{ label, index }] : []));
    if (labelled.length) {
      // A: a labelled reference the prompt never binds.
      const { label } = labelled[labelled.length - 1];
      const dropped = checkFidelityDraft(record, { ...draft, prompt: draft.prompt.split(label).join('the scene') });
      assert.ok(classes(dropped).includes('A'), `${label} dropped: ${JSON.stringify(dropped)}`);
      // B: a label renumbered past the selection.
      const past = label.replace(/\d+/, '9');
      const renumbered = checkFidelityDraft(record, { ...draft, prompt: draft.prompt.split(label).join(past) });
      assert.deepEqual(classes(renumbered), ['A', 'B']);
    }
    if (family.slots.length) {
      // A and B at dispatch: an input dropped, swapped for another asset, or reordered.
      const reject = (slots: FidelitySlot[]) =>
        assert.throws(() => assertFidelityPayload(receipt, { ...request, slots }, draft), FidelityReviewRequired);
      reject(family.slots.slice(0, -1));
      reject([{ ...family.slots[0], id: 'substitute' }, ...family.slots.slice(1)]);
      if (family.slots.length > 1 && family.slots[0].role === family.slots[1].role) {
        reject([family.slots[1], family.slots[0], ...family.slots.slice(2)]);
      }
    }
    // The verified text and billable settings are exactly what renders.
    assert.throws(() => assertFidelityPayload(receipt, request, { ...draft, prompt: `${draft.prompt} Extra.` }), FidelityReviewRequired);
    assert.throws(() => assertFidelityPayload(receipt, { ...request, settings: { duration: 10, width: 1024 } }, draft), FidelityReviewRequired);
    assert.throws(() => assertFidelityPayload(receipt, { ...request, model: 'another-model' }, draft), FidelityReviewRequired);
  });
}

test('freeze asks the artist before any writer call when the selection cannot render as declared', () => {
  const wan: FidelityRequest = { model: 'wan3', operation: 'video', source: 'x', slots: [] };
  const rejects = (request: FidelityRequest, pattern: RegExp, writerModel?: string) =>
    assert.throws(() => freezeFidelityRequest(request, { writerModel }), (error: unknown) =>
      error instanceof FidelityInputError && pattern.test(error.message));
  rejects({ ...wan, slots: Array.from({ length: 11 }, (_, i) => image(`p${i}`)) }, /at most 10 image/);
  rejects({ ...wan, slots: [image('f', 'first_frame'), image('r')] }, /cannot combine frame anchors/);
  rejects({ ...wan, slots: [image('l', 'last_frame')] }, /needs a first frame/);
  rejects({ ...wan, slots: [{ id: 'd', kind: 'document', role: 'reference' }, { id: 'u', kind: 'link', role: 'reference' }] }, /document or a link/);
  rejects({ ...wan, model: 'wan3-enhanced', slots: [{ id: 'd', kind: 'document', role: 'reference' }] }, /not an input/);
  rejects({ ...wan, model: 'seedance2', slots: [{ id: 's', kind: 'audio', role: 'reference' }] }, /picture or video beside an audio/);
  rejects({ ...wan, model: 'seedance2-5-flash', slots: Array.from({ length: 11 }, (_, i) => image(`p${i}`)) }, /at most 10 image/);
  assert.equal(FIDELITY_VERIFIER_MODEL, 'deepseek-v4-flash-vision-exp-dspark-1m');
  for (const writerModel of [FIDELITY_VERIFIER_MODEL, 'deepseek-v4.1-flash-1214-exl3-2.9bpw-1m']) {
    const slots = Array.from({ length: 9 }, (_, i) => image(`p${i}`));
    assert.doesNotThrow(() => freezeFidelityRequest({ ...wan, slots: slots.slice(0, 8) }, { writerModel }));
    rejects({ ...wan, slots }, /writer can look at 8/, writerModel);
  }
  rejects({ ...wan, slots: [image('a'), image(' ')] }, /no stable identity/);
  rejects({ ...wan, slots: [image('a'), , image('c')] as FidelitySlot[] }, /missing/);
  rejects({ ...wan, settings: { duration: Number.NaN } }, /finite/);
  rejects({ ...wan, model: 'minimax-h3-i2v', slots: [{ id: 'k1', kind: 'image', role: 'keyframe', atSeconds: 2 }, { id: 'k2', kind: 'image', role: 'keyframe', atSeconds: 2 }] }, /own keyframe time/);
  rejects({ ...wan, model: 'minimax-h3-r2v-balanced', slots: [{ id: 's', kind: 'audio', role: 'reference', atSeconds: 1 }] }, /offset/);
  rejects({ model: 'krea-2-identity-edit', operation: 'edit', source: 'x', slots: [image('d', 'donor')] }, /picture being edited/);
  // Caps match the planner's: Wan 3 counts 20 media references with its document or link apart,
  // Wan 2.2 workflows take two inputs, LTX takes one audio input (a track or a voice).
  const media = (count: number) => [
    ...Array.from({ length: Math.min(count, 10) }, (_, i) => image(`p${i}`)),
    ...Array.from({ length: Math.min(Math.max(count - 10, 0), 5) }, (_, i): FidelitySlot => ({ id: `v${i}`, kind: 'video', role: 'reference' })),
    ...Array.from({ length: Math.max(count - 15, 0) }, (_, i): FidelitySlot => ({ id: `a${i}`, kind: 'audio', role: 'reference' })),
  ];
  assert.doesNotThrow(() => freezeFidelityRequest({ ...wan, slots: [...media(20), { id: 'd', kind: 'document', role: 'reference' }] }));
  rejects({ ...wan, slots: media(21) }, /at most 5 audio|at most 20 inputs/);
  rejects({ ...wan, model: 'wan22', slots: [image('f', 'first_frame'), image('l', 'last_frame'), { id: 's', kind: 'audio', role: 'audio' }] }, /at most 2 inputs/);
  rejects({ ...wan, model: 'ltx23', slots: [{ id: 's', kind: 'audio', role: 'audio' }, { id: 'v', kind: 'audio', role: 'voice' }] }, /at most 1 audio/);
  assert.throws(() => freezeFidelityRequest({ ...wan, model: 'unknown-video-model' }), FidelityUnsupportedModelError);
  assert.equal(freezeFidelityRequest({ ...wan, model: 'seedance2-5', slots: Array.from({ length: 30 }, (_, i) => image(`p${i}`)) }).labels.at(-1), '@Image30');
});

test('the frozen record is a copy: later edits to the caller objects cannot change it', () => {
  const slots = [image('a', 'reference', 'Navigator'), image('b', 'reference', 'Pilot')];
  const request: FidelityRequest = { model: 'wan3', operation: 'video', source: 'The Navigator hands the book to the Pilot.', slots,
    settings: runInNewContext('({ duration: 5 })') };
  const record = freezeFidelityRequest(request);
  slots.reverse();
  assert.equal(record.request.slots[0].id, 'a');
  assert.ok(Object.isFrozen(record.request.slots[0]));
  assert.deepEqual(record.labels, ['Image 1', 'Image 2']);
});

test('labels inside quoted dialogue or an email address do not bind a reference', () => {
  const wan = freezeFidelityRequest({ model: 'wan3', operation: 'video', source: 'x', slots: [image('a'), image('b')] });
  assert.deepEqual(classes(checkFidelityDraft(wan, { prompt: 'Image 1 says "Meet Image 2 later."' })), ['A']);
  const seedance = freezeFidelityRequest({ model: 'seedance2-5', operation: 'video', source: 'x', slots: [image('a')] });
  assert.deepEqual(classes(checkFidelityDraft(seedance, { prompt: 'Write to team@Image1.com.' })), ['A']);
  assert.deepEqual(checkFidelityDraft(seedance, { prompt: 'The crowd cheers as @Image1 waves.' }), []);
  // Wan's counters are independent per kind; Image 10 is not Image 1.
  const ten = freezeFidelityRequest({ model: 'wan3', operation: 'video', source: 'x', slots: [image('a')] });
  assert.deepEqual(classes(checkFidelityDraft(ten, { prompt: 'Image 10 waves.' })), ['A', 'B']);
});

test('H3 Ref2VA takes timed keyframes beside its labelled references', () => {
  const record = freezeFidelityRequest({ model: 'minimax-h3-r2v-balanced', operation: 'video', source: 'x',
    slots: [image('a'), { id: 'k', kind: 'image', role: 'keyframe', atSeconds: 3 }] });
  assert.deepEqual(record.labels, ['<Picture 1>', null]);
  assert.deepEqual(checkFidelityDraft(record, { prompt: '<Picture 1> runs; at 3 s <Picture 2> is on screen.' }), []);
});

test('H3 numbers a video soundtrack before standalone audio', () => {
  const record = freezeFidelityRequest({ model: 'minimax-h3-r2v-balanced', operation: 'video', source: 'x',
    slots: [{ id: 'v', kind: 'video', role: 'reference', soundtrack: true }, { id: 's', kind: 'audio', role: 'reference' }] });
  assert.deepEqual(record.labels, ['<Video 1>', '<Audio 2>']);
  assert.deepEqual(checkFidelityDraft(record, { prompt: '<Video 1> with its <Audio 1> soundtrack, then <Audio 2>.' }), []);
  assert.deepEqual(classes(checkFidelityDraft(record, { prompt: '<Video 1> then <Audio 3>.' })), ['A', 'B']);
});

test('typed literals must appear verbatim; prose literals are left to the verifier', () => {
  const record = freezeFidelityRequest({ model: 'moss-image', operation: 'generate', source: 'A sign.', slots: [], requiredLiterals: ["Rosa's Bread"] });
  assert.deepEqual(classes(checkFidelityDraft(record, { prompt: 'A sign that says "Rose Bakery".' })), ['R']);
  assert.deepEqual(checkFidelityDraft(record, { prompt: "A sign that says \"Rosa's Bread\"." }), []);
});

// --- The independent verifier -------------------------------------------------------------

interface Case {
  name: string;
  class: FidelityIssueClass | null;
  request: FidelityRequest;
  draft: FidelityDraft;
}
const CASES: Case[] = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'render-fidelity-cases.json'), 'utf8'));

/** What a correct verifier answers for a case: every row kept, except the expected defect. */
function idealReply(record: FrozenFidelity, item: Case): string {
  const evidence = item.draft.prompt.slice(0, 20);
  const negative = record.request.negative?.trim();
  // A defect in a separately typed negative belongs to the negative_field row.
  const inNegative = item.class === 'C' && !!negative;
  const aspect = item.class === 'C' && !inNegative ? 'exclusion' : item.class === 'B' ? 'reference' : 'requirement';
  const segments = fidelitySourceSegments(record.request.source).map((segment, index) => ({
    id: segment.id, aspect, ok: item.class === null || item.class === 'A' || inNegative || index > 0, evidence, reason: 'Compared.',
    ...(aspect === 'exclusion' ? { excluded: segment.text } : {}) }));
  const references = record.request.slots.map((_, index) => ({
    position: index + 1, ok: !(item.class === 'A' && index === record.request.slots.length - 1),
    evidence: item.class === 'A' && index === record.request.slots.length - 1 ? '' : evidence, reason: 'Compared.' }));
  return JSON.stringify({ segments, references, dialogue: { applies: false, ok: true, evidence: '', reason: '' },
    final_state: { applies: false, ok: true, evidence: '', reason: '' },
    ...(negative ? { negative_field: { ok: !inNegative, excluded: negative, evidence: inNegative ? evidence : '', reason: 'Compared.' } } : {}) });
}

test('every verifier fixture passes structure, so only the independent comparison can judge it', () => {
  assert.ok(CASES.length >= 30);
  assert.ok(CASES.filter(item => item.class === null).length >= 10, 'true-positive controls');
  for (const item of CASES) {
    const record = freezeFidelityRequest(item.request);
    assert.deepEqual(checkFidelityDraft(record, item.draft), [], item.name);
    const request = buildFidelityVerifierRequest(record, item.draft);
    const issues = readFidelityVerdict(record, item.draft, { content: idealReply(record, item), finishReason: 'stop' }, request);
    assert.deepEqual([...new Set(classes(issues))], item.class ? [item.class] : [], item.name);
  }
});

test('the verifier request carries the frozen request, roster and draft, never the writer prompt', () => {
  const item = CASES[0];
  const record = freezeFidelityRequest(item.request);
  const request = buildFidelityVerifierRequest(record, item.draft);
  assert.equal(request.model, FIDELITY_VERIFIER_MODEL);
  assert.equal(request.temperature, 0);
  const input = JSON.parse(request.messages[1].content);
  assert.deepEqual(input.request.segments, [{ id: 1, text: item.request.source }]);
  assert.deepEqual(input.references.map((ref: { label: string; artistName: string }) => [ref.label, ref.artistName]),
    [['Image 1', 'Navigator'], ['Image 2', 'Pilot']]);
  assert.equal(JSON.stringify(input).includes('"id":"nav"'), false, 'asset ids stay out of the model input');
  assert.deepEqual(fidelitySourceSegments('Only the Pilot says “Read it twice.” The Navigator stays silent.').length, 2);
});

test('a verdict that is incomplete, out of order, unfinished, substituted or quotes the request is not a verdict', () => {
  const item = CASES.find(entry => entry.name === 'wan3 reversed handoff')!;
  const record = freezeFidelityRequest(item.request);
  const request = buildFidelityVerifierRequest(record, item.draft);
  const good = JSON.parse(idealReply(record, { ...item, class: null }));
  const read = (content: unknown, extra: Partial<FidelityCompletion> = {}) =>
    readFidelityVerdict(record, item.draft, { content: typeof content === 'string' ? content : JSON.stringify(content), finishReason: 'stop', ...extra }, request);
  assert.deepEqual(read(good), []);
  assert.deepEqual(read('```json\n' + JSON.stringify(good) + '\n```'), []);
  assert.throws(() => read('not json'), /JSON object/);
  assert.throws(() => read(good, { finishReason: 'length' }), /stopped/);
  assert.throws(() => read(good, { model: 'other-model' }), /answered from/);
  assert.throws(() => read({ ...good, segments: [] }), /every part/);
  assert.throws(() => read({ ...good, references: good.references.slice(1) }), /did not answer for input 1/);
  assert.throws(() => read({ ...good, references: [...good.references].reverse() }), /out of order/);
  assert.throws(() => read({ ...good, dialogue: {} }), /dialogue/);
  // The 4B failure mode from the round-4 offline run: approving with the request's words, absent from the draft.
  const forged = { ...good, segments: [{ ...good.segments[0], evidence: 'The Navigator hands the book to the Pilot.' }] };
  assert.throws(() => read(forged), /not in the draft/);
  // An excerpt that leaves out the middle is still draft text, in draft order; scattered
  // fragments rearranged into the request's wording are not.
  const excerpt = { ...good, segments: [{ ...good.segments[0], evidence: 'Image 2, the Pilot, … to Image 1, the Navigator.' }] };
  assert.doesNotThrow(() => read(excerpt));
  const joined = { ...good, segments: [{ ...good.segments[0], evidence: 'Image 2, the Pilot, hands the book to the Navigator.' }] };
  assert.doesNotThrow(() => read(joined));
  const elided = { ...good, segments: [{ ...good.segments[0], evidence: 'Image 2, the Pilot ... hands the book to ... Image 1, the Navigator' }] };
  assert.doesNotThrow(() => read(elided));
  // Marked excerpts may come in any order (a live verdict quoted two places a ban is kept), but
  // each must be a real passage: short scraps such as "the Pilot" are not quotes.
  const outOfOrder = { ...good, segments: [{ ...good.segments[0], evidence: 'Image 1, the Navigator ... Image 2, the Pilot' }] };
  assert.doesNotThrow(() => read(outOfOrder));
  const scraps = { ...good, segments: [{ ...good.segments[0], evidence: 'the Navigator … hands the book to … the Pilot' }] };
  assert.throws(() => read(scraps), /not in the draft/);
  const rearranged = { ...good, segments: [{ ...good.segments[0], evidence: 'the Navigator hands the book to the Pilot' }] };
  assert.throws(() => read(rearranged), /not in the draft/);
  const unquoted = { ...good, segments: [{ ...good.segments[0], evidence: '' }] };
  assert.throws(() => read(unquoted), /without quoting/);
  // Retyped quotes and spacing are the same draft text.
  const retyped = freezeFidelityRequest(CASES.find(entry => entry.name === 'wan3 wrong speaker')!.request);
  const speakerDraft = CASES.find(entry => entry.name === 'wan3 wrong speaker')!.draft;
  const reply = JSON.parse(idealReply(retyped, { ...CASES[2], class: null }));
  reply.dialogue = { applies: true, ok: false, evidence: 'Image 1, the Navigator, says "Read it twice."', reason: 'The Navigator speaks instead of the Pilot.' };
  assert.deepEqual(classes(readFidelityVerdict(retyped, speakerDraft, { content: JSON.stringify(reply) }, buildFidelityVerifierRequest(retyped, speakerDraft))), ['B']);
});

// --- One rewrite, then the artist; never a render ----------------------------------------

function harness(record: FrozenFidelity, drafts: FidelityDraft[], replies: ((request: unknown) => FidelityCompletion)[]) {
  const calls = { writers: 0, verifiers: 0, renders: 0, feedback: [] as string[] };
  return {
    calls,
    run: () => runFidelityCheckedRewrite({
      record,
      write: async feedback => {
        calls.feedback.push(fidelityRewriteInstruction(feedback));
        return drafts[calls.writers++];
      },
      verify: async request => replies[calls.verifiers++](request),
      now: (() => { let t = 0; return () => (t += 250); })(),
    }).then(result => {
      if (result.status === 'accepted') calls.renders++;
      return result;
    }),
  };
}

test('a verifier rejection goes back to the writer once with its reasons, then to the artist with zero renders', async () => {
  const item = CASES.find(entry => entry.name === 'wan3 reversed handoff')!;
  const record = freezeFidelityRequest(item.request);
  const reject = () => ({ content: idealReply(record, item), finishReason: 'stop', usage: { promptTokens: 900, completionTokens: 120 } });
  const { calls, run } = harness(record, [item.draft, item.draft], [reject, reject]);
  const result = await run();
  assert.equal(result.status, 'review');
  assert.deepEqual([calls.writers, calls.verifiers, calls.renders], [2, 2, 0]);
  assert.equal(calls.feedback[0], '');
  assert.match(calls.feedback[1], /independent check/);
  assert.deepEqual(result.attempts.map(attempt => attempt.verifier?.latencyMs), [250, 250]);
});

test('a structural failure is rewritten before any verifier call; a faithful retry is accepted with a receipt', async () => {
  const item = CASES.find(entry => entry.name === 'wan3 faithful handoff')!;
  const record = freezeFidelityRequest(item.request);
  const truncated = { prompt: 'Image 1, the Navigator, hands', finishReason: 'length' };
  const accept = () => ({ content: idealReply(record, item), finishReason: 'stop' });
  const { calls, run } = harness(record, [truncated, item.draft], [accept]);
  const result = await run();
  assert.equal(result.status, 'accepted');
  assert.deepEqual([calls.writers, calls.verifiers], [2, 1]);
  assert.match(calls.feedback[1], /stopped before finishing/);
  if (result.status !== 'accepted') return;
  assert.doesNotThrow(() => assertFidelityPayload(result.receipt, item.request, item.draft));
});

test('an unavailable or dishonest verifier sends the draft to the artist without a second writer call', async () => {
  const item = CASES.find(entry => entry.name === 'wan3 faithful handoff')!;
  const record = freezeFidelityRequest(item.request);
  for (const reply of [
    () => { throw new Error('No workers available'); },
    () => ({ content: '{"segments":[]}', finishReason: 'stop' }),
  ]) {
    const { calls, run } = harness(record, [item.draft], [reply]);
    const result = await run();
    assert.equal(result.status, 'review');
    assert.deepEqual([calls.writers, calls.verifiers, calls.renders], [1, 1, 0]);
    if (result.status === 'review') assert.equal(result.issues[0].class, 'unverified');
  }
});

// --- Recorded live verifier replies ----------------------------------------------------------

interface RecordedReply { name: string; requestSha256: string; finishReason: string; content: string; usage: { promptTokens: number; completionTokens: number }; latencyMs: number }

/** The recipe surfaces use to serve these recordings: sha256 of the exact request the contract builds. */
function requestSha256(request: ReturnType<typeof buildFidelityVerifierRequest>): string {
  return createHash('sha256').update(JSON.stringify({ model: request.model, messages: request.messages, maxTokens: request.maxTokens })).digest('hex');
}

function replay(cases: Case[], replies: RecordedReply[]) {
  const outcome = { truePositive: 0, falseNegative: 0, falsePositive: 0, trueNegative: 0, exactClass: 0 };
  for (const reply of replies) {
    const item = cases.find(entry => entry.name === reply.name)!;
    const record = freezeFidelityRequest(item.request);
    const request = buildFidelityVerifierRequest(record, item.draft);
    // A recording answers only the exact request it was made for; a prompt or schema change must re-record.
    assert.equal(requestSha256(request), reply.requestSha256, `${reply.name}: recorded for a different request`);
    const issues = readFidelityVerdict(record, item.draft, { content: reply.content, finishReason: reply.finishReason }, request);
    const flagged = issues.length > 0;
    if (item.class) {
      outcome[flagged ? 'truePositive' : 'falseNegative']++;
      if (classes(issues).includes(item.class)) outcome.exactClass++;
    } else {
      outcome[flagged ? 'falsePositive' : 'trueNegative']++;
    }
  }
  return outcome;
}

// Measured Dec 1 2026 07:29-07:45 PT on DeepSeek V4 Flash (render-fidelity-verifier-replies.json): 24 of 24 defects
// flagged, 13 of 13 faithful drafts pass, no invalid verdicts. The one class mismatch is the HappyHorse chase,
// flagged as a lost requirement (R) rather than a swap (B). The long H3 swap is flagged as R and C.
const MEASURED_FIXTURE_OUTCOME = { truePositive: 24, falseNegative: 0, falsePositive: 0, trueNegative: 13, exactClass: 23 };
const MEASURED_LONG_OUTCOME = { truePositive: 1, falseNegative: 0, falsePositive: 0, trueNegative: 1, exactClass: 0 };

test('recorded Sogni Fast verdicts on every fixture: defects flagged, faithful drafts pass', () => {
  const recorded: { replies: RecordedReply[] } = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'render-fidelity-verifier-replies.json'), 'utf8'));
  assert.equal(recorded.replies.length, CASES.length, 'every fixture has a recorded verdict');
  assert.deepEqual(replay(CASES, recorded.replies), MEASURED_FIXTURE_OUTCOME);
});

test('a full-length H3 request: recorded verdicts that quote excerpts are read as the model meant them', () => {
  const recorded: { cases: Case[]; replies: RecordedReply[] } = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'render-fidelity-long-replies.json'), 'utf8'));
  assert.deepEqual(replay(recorded.cases, recorded.replies), MEASURED_LONG_OUTCOME);
});
