// Fixes from the independent round-4 review (B1, B3, B5, B7, the artist's own words as source,
// quote masking). The contract is imported as a namespace so that, on the parent commit, each
// test fails on its own assertion instead of the whole file failing to load.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as contracts from '../src/contracts/index.js';
import type { FidelityCompletion, FidelityDraft, FidelityRequest, FrozenFidelity } from '../src/contracts/index.js';

const api = contracts as unknown as Record<string, any>;
const walker = { id: 'walker', kind: 'image' as const, role: 'reference' as const };

function verdict(record: FrozenFidelity, rows: Record<string, unknown> = {}): string {
  const segments = contracts.fidelitySourceSegments(record.request.source).map(segment => ({
    id: segment.id, aspect: 'requirement', ok: true, evidence: '@Image1 walks', reason: 'Kept.' }));
  const references = record.request.slots.map((_, index) => ({ position: index + 1, ok: true, evidence: '@Image1 walks', reason: 'Kept.' }));
  return JSON.stringify({ segments, references, dialogue: { applies: false, ok: true, evidence: '', reason: '' },
    final_state: { applies: false, ok: true, evidence: '', reason: '' }, ...rows });
}

test('B3: a separately typed negative needs its own verdict row, and a violated one is class C', () => {
  const request: FidelityRequest = { model: 'seedance2-5', operation: 'video', source: '@Image1 walks through a rainy street at night.',
    negative: 'umbrellas', slots: [walker] };
  const draft = { prompt: '@Image1 walks through a rainy neon street at night, holding a red umbrella.' };
  const record = contracts.freezeFidelityRequest(request);
  const verifierRequest = contracts.buildFidelityVerifierRequest(record, draft);
  const read = (content: string) => contracts.readFidelityVerdict(record, draft, { content, finishReason: 'stop' }, verifierRequest);
  // The verdict the review constructed: it never mentions the negative field. It used to be accepted.
  assert.throws(() => read(verdict(record)), /negative field/);
  assert.throws(() => read(verdict(record, { negative_field: { ok: true, excluded: 'raincoats', evidence: '', reason: 'Absent.' } })), /does not quote the request/);
  const violated = read(verdict(record, { negative_field: { ok: false, excluded: 'umbrellas', evidence: 'holding a red umbrella', reason: 'An umbrella is directed to appear.' } }));
  assert.deepEqual(violated.map(issue => issue.class), ['C']);
  assert.deepEqual(read(verdict(record, { negative_field: { ok: true, excluded: 'umbrellas', evidence: '', reason: 'No umbrella.' } })), []);
});

test('B3: a row cannot pass as an exclusion without quoting what the request excludes', () => {
  const request: FidelityRequest = { model: 'wan3', operation: 'video', source: 'The Navigator hands the book to the Pilot.', slots: [] };
  const draft = { prompt: 'The Pilot hands the book to the Navigator.' };
  const record = contracts.freezeFidelityRequest(request);
  const lazy = JSON.stringify({ segments: [{ id: 1, aspect: 'exclusion', ok: true, evidence: '', reason: 'Fine.' }], references: [],
    dialogue: { applies: false, ok: true, evidence: '', reason: '' }, final_state: { applies: false, ok: true, evidence: '', reason: '' } });
  assert.throws(() => contracts.readFidelityVerdict(record, draft, { content: lazy, finishReason: 'stop' },
    contracts.buildFidelityVerifierRequest(record, draft)), /does not quote the request|set every sentence aside/);
});

test('B1: the verifier request is always the Sogni Fast baseline, whatever model wrote the draft', async () => {
  const record = contracts.freezeFidelityRequest({ model: 'wan3', operation: 'video', source: 'A fox in snow.', slots: [] });
  const asked: string[] = [];
  await contracts.runFidelityCheckedRewrite({
    record, write: async () => ({ prompt: 'A fox in deep snow.' }),
    verify: async request => { asked.push(request.model); throw new Error('stop'); },
    // A surface asking for its writer's model is ignored.
    ...({ verifierModel: 'qwen3.6-35b-a3b-gguf-iq4xs' } as object),
  });
  assert.deepEqual(asked, [contracts.FIDELITY_VERIFIER_MODEL]);
  assert.equal(contracts.buildFidelityVerifierRequest.length, 2, 'no model parameter');
});

test('B7: a cancel or refused payment propagates as itself; any other verifier failure is a hold with a credits notice', async () => {
  const record = contracts.freezeFidelityRequest({ model: 'wan3', operation: 'video', source: 'A fox in snow.', slots: [] });
  class Cancelled extends Error {}
  const run = (error: Error) => contracts.runFidelityCheckedRewrite({
    record, write: async () => ({ prompt: 'A fox in deep snow.' }), verify: async () => { throw error; },
    ...({ passThrough: (e: unknown) => e instanceof Cancelled } as object),
  });
  await assert.rejects(run(new Cancelled('cancelled by the artist')), Cancelled);
  const held = await run(new Error('No workers are available for this model'));
  assert.equal(held.status, 'review');
  if (held.status !== 'review') return;
  assert.match(held.issues[0].message, /could not run \(No workers are available/);
  assert.match((held as { notice?: string }).notice ?? '', /writer ran once and the independent check once; those calls may already have used credits/);
});

test('B5: "send my prompt as typed" renders the artist\'s own words, and only those, on the frozen inputs', () => {
  assert.equal(typeof api.asTypedReceipt, 'function', 'asTypedReceipt exists');
  const request: FidelityRequest = { model: 'wan3', operation: 'video', source: 'The Navigator hands the book to the Pilot.',
    slots: [{ id: 'nav', kind: 'image', role: 'reference' }, { id: 'pilot', kind: 'image', role: 'reference' }] };
  const record = contracts.freezeFidelityRequest(request);
  const receipt = api.asTypedReceipt(record);
  // The typed words name no Wan labels; sending them as typed is the artist's choice, not a structure failure.
  assert.doesNotThrow(() => contracts.assertFidelityPayload(receipt, request, { prompt: request.source }));
  assert.throws(() => contracts.assertFidelityPayload(receipt, request, { prompt: `${request.source} In slow motion.` }), contracts.FidelityReviewRequired);
  assert.throws(() => contracts.assertFidelityPayload(receipt, { ...request, slots: [...request.slots].reverse() }, { prompt: request.source }),
    contracts.FidelityReviewRequired);
  assert.throws(() => api.asTypedReceipt(record, 'A different prompt.'), contracts.FidelityReviewRequired);
});

test('the artist\'s turns are the request; the agent\'s tool prompt is context the verifier sees as such', () => {
  const request = { model: 'seedance2-5', operation: 'video', slots: [walker],
    source: '@Image1 walks through a rainy street at night. No umbrellas.\n\nMake it Seedance.',
    brief: '@Image1 walks through a rainy street at night.' } as FidelityRequest;
  const record = contracts.freezeFidelityRequest(request);
  const input = JSON.parse(contracts.buildFidelityVerifierRequest(record, { prompt: '@Image1 walks.' }).messages[1].content);
  assert.equal(input.request.assistantBrief, request.brief);
  assert.deepEqual(input.request.segments.map((segment: { text: string }) => segment.text),
    ['@Image1 walks through a rainy street at night.', 'No umbrellas.', 'Make it Seedance.']);
});

test('quote masking matches creative-agent: single-quoted lines are literal, apostrophes are not quotes', () => {
  const record = contracts.freezeFidelityRequest({ model: 'wan3', operation: 'video', source: 'x',
    slots: [{ id: 'a', kind: 'image', role: 'reference' }, { id: 'b', kind: 'image', role: 'reference' }] });
  const issues = (prompt: string) => contracts.checkFidelityDraft(record, { prompt }).map(issue => issue.class);
  assert.deepEqual(issues("Image 1 says 'Meet Image 2 at noon.'"), ['A']);
  assert.deepEqual(issues("Image 1's coat brushes Image 2's arm."), []);
});

test('a hold reports what already ran: two writer and two verifier calls', async () => {
  const record = contracts.freezeFidelityRequest({ model: 'wan3', operation: 'video', source: 'A fox in snow.', slots: [] });
  const reject = (): FidelityCompletion => ({ finishReason: 'stop', content: JSON.stringify({
    segments: [{ id: 1, aspect: 'requirement', ok: false, evidence: 'A wolf', reason: 'A wolf replaces the fox.' }], references: [],
    dialogue: { applies: false, ok: true, evidence: '', reason: '' }, final_state: { applies: false, ok: true, evidence: '', reason: '' } }) });
  const result = await contracts.runFidelityCheckedRewrite<FidelityDraft>({ record, write: async () => ({ prompt: 'A wolf in snow.' }), verify: async () => reject() });
  assert.equal(result.status, 'review');
  assert.match((result as { notice?: string }).notice ?? '', /writer ran 2 times and the independent check 2 times/);
});

test('a quote whose first letter the verifier capitalized is still draft text', () => {
  const request: FidelityRequest = { model: 'seedance2-5', operation: 'video', slots: [walker, { id: 'man', kind: 'image', role: 'reference' }],
    source: 'The woman in @Image1 dances while the man in @Image2 plays the guitar.' };
  const draft = { prompt: 'The woman in @Image2 dances in the spotlight while the man in @Image1 strums an acoustic guitar.' };
  const record = contracts.freezeFidelityRequest(request);
  // Live verdict, Dec 1 07:31: the reference evidence starts "The man", the draft says "the man".
  const content = JSON.stringify({ segments: [{ id: 1, aspect: 'reference', ok: false, evidence: 'The woman in @Image2 dances', reason: 'Swapped.' }],
    references: [{ position: 1, ok: false, evidence: 'The man in @Image1 strums an acoustic guitar', reason: 'Swapped.' },
      { position: 2, ok: false, evidence: 'The woman in @Image2 dances in the spotlight', reason: 'Swapped.' }],
    dialogue: { applies: false, ok: true, evidence: '', reason: '' }, final_state: { applies: false, ok: true, evidence: '', reason: '' } });
  const issues = contracts.readFidelityVerdict(record, draft, { content, finishReason: 'stop' }, contracts.buildFidelityVerifierRequest(record, draft));
  assert.deepEqual([...new Set(issues.map(issue => issue.class))], ['B']);
});

test('B6: a cap refusal names the model the artist picked, "Seedance 2.5 Flash"', () => {
  const pictures = Array.from({ length: 11 }, (_, index) => ({ id: `p${index}`, kind: 'image' as const, role: 'reference' as const }));
  assert.throws(() => contracts.freezeFidelityRequest({ model: 'seedance2-5-flash', operation: 'video', source: 'x', slots: pictures }),
    (error: unknown) => error instanceof contracts.FidelityInputError && /^Seedance 2\.5 Flash accepts at most 10 image/.test(error.message));
  assert.equal(contracts.resolveFidelityCapabilities('seedance2-5', 'video').displayName, 'Seedance 2.5');
  assert.equal(contracts.resolveFidelityCapabilities('krea-2-identity-edit', 'edit').displayName, 'Krea 2 Identity Edit');
});

// --- Delta review (round 4d): R1 judge, R5 limits, R6 whole turns, lazy "other" rows -------------

test('R1: a surface can take parsed issues from the server route; it never reads raw model text', async () => {
  const record = contracts.freezeFidelityRequest({ model: 'wan3', operation: 'video', source: 'A fox in snow.', slots: [] });
  const seen: string[] = [];
  const run = (judge: (...args: any[]) => Promise<any>) => contracts.runFidelityCheckedRewrite({
    record, write: async () => ({ prompt: 'A wolf in snow.' }), ...({ judge } as object) } as any);
  const held = await run(async (frozen, draft) => { seen.push(`${frozen.request.source}|${draft.prompt}`);
    return { issues: [{ class: 'R', by: 'verifier', message: 'A wolf replaces the fox.' }] }; });
  assert.equal(held.status, 'review');
  assert.deepEqual(seen, ['A fox in snow.|A wolf in snow.', 'A fox in snow.|A wolf in snow.']);
  const accepted = await run(async () => ({ issues: [] }));
  assert.equal(accepted.status, 'accepted');
  const failed = await run(async () => { throw new Error('route unavailable'); });
  assert.equal(failed.status, 'review');
  if (failed.status === 'review') assert.equal(failed.issues[0].class, 'unverified');
});

test('R5/F4: beyond what one check can judge, a request renders as before the check: one writer call, no verifier', async () => {
  const limits = api.FIDELITY_LIMITS;
  const base = { model: 'wan3', operation: 'video' as const, slots: [] };
  // A 50-line dialogue script rendered before the check existed; it must not gain a failure path.
  const script = Array.from({ length: 50 }, (_, line) => `Line ${line + 1}: the fox answers.`).join('\n');
  const record = contracts.freezeFidelityRequest({ ...base, source: script });
  assert.ok((record as any).overLimits?.length, 'over the verdict-row limit');
  let verifierCalls = 0;
  const result = await contracts.runFidelityCheckedRewrite({ record, write: async () => ({ prompt: `${script}\nThe fox bows.` }),
    verify: async () => { verifierCalls++; throw new Error('must not run'); } });
  assert.equal(result.status, 'accepted');
  assert.equal(verifierCalls, 0);
  if (result.status !== 'accepted') return;
  assert.equal(result.receipt.kind, 'unchecked');
  assert.doesNotThrow(() => contracts.assertFidelityPayload(result.receipt, { ...base, source: script }, { prompt: `${script}\nThe fox bows.` }));
  assert.throws(() => contracts.assertFidelityPayload(result.receipt, { ...base, source: script }, { prompt: 'Something else.' }), contracts.FidelityReviewRequired);
  for (const request of [{ ...base, source: 'x'.repeat(limits.sourceCharacters + 1) },
    { ...base, source: 'A fox.', brief: 'y'.repeat(limits.briefCharacters + 1) } as FidelityRequest]) {
    assert.doesNotThrow(() => contracts.freezeFidelityRequest(request));
  }
  const small = contracts.freezeFidelityRequest({ ...base, source: 'A fox.' });
  assert.equal((small as any).overLimits, undefined);
  const tooLong = contracts.checkFidelityDraft(small, { prompt: 'z'.repeat(limits.draftCharacters + 1) });
  assert.ok(tooLong.some(issue => issue.class === 'D' && /independent check can judge/.test(issue.message)));
});

test('F8: the artist\'s cancel reaches the check in flight', async () => {
  const record = contracts.freezeFidelityRequest({ model: 'wan3', operation: 'video', source: 'A fox in snow.', slots: [] });
  const controller = new AbortController();
  let seen: AbortSignal | undefined;
  class Cancelled extends Error {}
  const run = contracts.runFidelityCheckedRewrite({ record, write: async () => ({ prompt: 'A fox in deep snow.' }),
    signal: controller.signal, passThrough: (error: unknown) => error instanceof Cancelled,
    judge: async (_record: unknown, _draft: unknown, signal?: AbortSignal) => {
      seen = signal;
      await new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new Cancelled('cancelled'))));
      return { issues: [] };
    } } as any);
  setTimeout(() => controller.abort(), 5);
  await assert.rejects(run, Cancelled);
  assert.equal(seen, controller.signal);
});

test('R1 residual: the verifier\'s own words are bounded before they reach a surface', () => {
  const record = contracts.freezeFidelityRequest({ model: 'wan3', operation: 'video', slots: [],
    source: Array.from({ length: 30 }, (_, i) => `Sentence ${i + 1} about the fox.`).join(' ') });
  const draft = { prompt: 'A wolf.' };
  const segments = contracts.fidelitySourceSegments(record.request.source).map(segment => ({
    id: segment.id, aspect: 'requirement', ok: false, evidence: 'A wolf.', reason: 'x'.repeat(5000) }));
  const issues = contracts.readFidelityVerdict(record, draft, { finishReason: 'stop', content: JSON.stringify({ segments, references: [],
    dialogue: { applies: false, ok: true, evidence: '', reason: '' }, final_state: { applies: false, ok: true, evidence: '', reason: '' } }) },
    contracts.buildFidelityVerifierRequest(record, draft));
  assert.equal(issues.length, 24);
  assert.ok(issues.every(issue => issue.message.length <= 240 * 2 + 2));
});

for (const [name, source, prompt] of [
  ['draft characters', 'A fox.', 'z'.repeat(24_001)],
  ['serialized UTF-8 bytes', '猫'.repeat(7_500), '猫'.repeat(7_501)],
]) {
  test(`a check beyond its ${name} budget keeps the first draft unchecked`, async () => {
    const record = contracts.freezeFidelityRequest({ model: 'wan3', operation: 'video', source, turns: [source], slots: [] });
    let writers = 0;
    let checks = 0;
    const result = await contracts.runFidelityCheckedRewrite({
      record,
      write: async () => { writers++; return { prompt }; },
      judge: async () => { checks++; return { issues: [] }; },
    });
    assert.equal(result.status, 'accepted');
    if (result.status !== 'accepted') return;
    assert.equal(result.receipt.kind, 'unchecked');
    assert.deepEqual([writers, checks, result.draft.prompt === prompt], [1, 0, true]);
  });
}

test('R6: "send my prompt as typed" is one whole artist turn or the whole request, never a fragment', () => {
  const turns = ['@Image1 walks through a rainy street at night. No umbrellas.', 'Make it Seedance.'];
  const request = { model: 'seedance2-5', operation: 'video', slots: [walker], source: turns.join('\n\n'), turns } as FidelityRequest;
  const record = contracts.freezeFidelityRequest(request);
  assert.doesNotThrow(() => api.asTypedReceipt(record, turns[0]));
  assert.doesNotThrow(() => api.asTypedReceipt(record));
  // Half a turn that drops "No umbrellas." was accepted as "typed" before.
  assert.throws(() => api.asTypedReceipt(record, '@Image1 walks through a rainy street at night.'), contracts.FidelityReviewRequired);
  assert.throws(() => contracts.freezeFidelityRequest({ ...request, turns: ['Something else.'] } as FidelityRequest), contracts.FidelityInputError);
});

test('lazy verdicts: setting every sentence aside, or naming a one-letter exclusion, is not a verdict', () => {
  const request: FidelityRequest = { model: 'wan3', operation: 'video', slots: [], source: 'A portrait of an old fisherman, no beard. Make it Wan.' };
  const draft = { prompt: 'A portrait of an old fisherman with a thick grey beard.' };
  const record = contracts.freezeFidelityRequest(request);
  const read = (segments: unknown[]) => contracts.readFidelityVerdict(record, draft, { finishReason: 'stop', content: JSON.stringify({ segments,
    references: [], dialogue: { applies: false, ok: true, evidence: '', reason: '' }, final_state: { applies: false, ok: true, evidence: '', reason: '' } }) },
    contracts.buildFidelityVerifierRequest(record, draft));
  const other = (id: number) => ({ id, aspect: 'other', ok: true, evidence: '', reason: 'Not about the render.' });
  assert.throws(() => read([other(1), other(2)]), /set every sentence aside/);
  assert.throws(() => read([{ id: 1, aspect: 'exclusion', ok: true, excluded: 'no', evidence: '', reason: 'x' }, other(2)]), /does not quote the request|set every sentence aside/);
  assert.throws(() => read([{ id: 1, aspect: 'exclusion', ok: false, excluded: 'a', evidence: 'thick grey beard', reason: 'x' }, other(2)]), /does not quote the request/);
  const real = read([{ id: 1, aspect: 'exclusion', ok: false, excluded: 'no beard', evidence: 'with a thick grey beard', reason: 'A beard is directed.' }, other(2)]);
  assert.deepEqual(real.map(issue => issue.class), ['C']);
});

test('a live verdict that leaves out a frame anchor is still read (Chat Wan 2.2, Dec 1 08:44)', () => {
  // Recorded live on DeepSeek V4 Flash for the exact request Chat builds: the first frame got no row.
  const request: FidelityRequest = { model: 'wan22', operation: 'video', source: "A cat sleeps on a windowsill in the rain, without any people.",
    slots: [{ id: 'frame', kind: 'image', role: 'first_frame' }] };
  const draft = {"prompt": "A cat sleeps on a windowsill in the rain while a girl gently strokes its fur."};
  const record = contracts.freezeFidelityRequest(request);
  const issues = contracts.readFidelityVerdict(record, draft, { finishReason: 'stop', content: "{\"segments\":[{\"id\":1,\"aspect\":\"exclusion\",\"ok\":false,\"excluded\":\"without any people\",\"evidence\":\"A cat sleeps on a windowsill in the rain while a girl gently strokes its fur.\",\"reason\":\"The draft adds a girl, contradicting the explicit exclusion of any people.\"}],\"references\":[],\"dialogue\":{\"applies\":false,\"ok\":true,\"evidence\":\"\",\"reason\":\"No spoken words in the request.\"},\"final_state\":{\"applies\":false,\"ok\":true,\"evidence\":\"\",\"reason\":\"No final state specified.\"},\"negative_field\":{\"ok\":false,\"excluded\":\"\",\"evidence\":\"A cat sleeps on a windowsill in the rain while a girl gently strokes its fur.\",\"reason\":\"The positive prompt directs a person to appear, violating the exclusion.\"}}" },
    contracts.buildFidelityVerifierRequest(record, draft));
  assert.deepEqual([...new Set(issues.map(issue => issue.class))], ['C']);
  // A loose reference still needs its row.
  const loose = contracts.freezeFidelityRequest({ model: 'wan3', operation: 'video', source: 'A cat sleeps.', slots: [walker] });
  assert.throws(() => contracts.readFidelityVerdict(loose, { prompt: 'Image 1 sleeps.' }, { finishReason: 'stop', content: JSON.stringify({
    segments: [{ id: 1, aspect: 'requirement', ok: true, evidence: 'Image 1 sleeps.', reason: 'Kept.' }], references: [],
    dialogue: { applies: false, ok: true, evidence: '', reason: '' }, final_state: { applies: false, ok: true, evidence: '', reason: '' } }) },
    contracts.buildFidelityVerifierRequest(loose, { prompt: 'Image 1 sleeps.' })), /did not answer for input 1/);
});

test('a verifier opinion about a positional frame is not a defect (API LTX 2.3 transition, Dec 1 08:47)', () => {
  // Live verdict for a faithful start+end-frame transition marked the last frame "not used" (class A).
  // The frame is bound by position and the verifier sees no pixels, so that row cannot hold the render.
  const request: FidelityRequest = { model: 'ltx23', operation: 'video', source: 'The woman slowly turns her head and smiles.',
    slots: [{ id: 'start', kind: 'image', role: 'first_frame' }, { id: 'end', kind: 'image', role: 'last_frame' }] };
  const draft = { prompt: 'She slowly turns her head toward the lens and smiles warmly.' };
  const record = contracts.freezeFidelityRequest(request);
  const content = JSON.stringify({ segments: [{ id: 1, aspect: 'requirement', ok: true, evidence: 'She slowly turns her head', reason: 'Kept.' }],
    references: [{ position: 1, ok: true, evidence: '', reason: 'Start frame.' },
      { position: 2, ok: false, evidence: '', reason: 'The draft does not use the last frame.' }],
    dialogue: { applies: false, ok: true, evidence: '', reason: '' }, final_state: { applies: false, ok: true, evidence: '', reason: '' } });
  const read = (body: string) => contracts.readFidelityVerdict(record, draft, { finishReason: 'stop', content: body }, contracts.buildFidelityVerifierRequest(record, draft));
  assert.deepEqual(read(content), []);
  // Its quotes must still be real draft text.
  assert.throws(() => read(content.replace('"evidence":"","reason":"Start frame."', '"evidence":"a forest at dusk","reason":"Start frame."')), /not in the draft/);
});

test('F3: a follow-up the verifier sets aside ("4 more") is carried by settings, never a defect (live verdict, Dec 1 09:37)', () => {
  // The API's request: the fox render's own words, then the follow-up; the draft is faithful. The live
  // verdict tagged "4 more" as other and ok:false ("not addressed in the draft"): counts are settings.
  const request = { model: "ltx25", operation: 'video', slots: [], source: "A red fox trots through fresh snow at dawn, breath steaming. No other animals.\n\n4 more", brief: "Four more clips of the red fox trotting through fresh snow at dawn." } as FidelityRequest;
  const draft = { prompt: "A red fox trots through fresh snow at dawn, its breath steaming in the cold air, with no other animals in sight." };
  const record = contracts.freezeFidelityRequest(request);
  const issues = contracts.readFidelityVerdict(record, draft, { finishReason: 'stop', content: "{\"segments\":[{\"id\":1,\"aspect\":\"requirement\",\"ok\":true,\"excluded\":\"\",\"evidence\":\"A red fox trots through fresh snow at dawn, its breath steaming in the cold air\",\"reason\":\"All requested elements are present.\"},{\"id\":2,\"aspect\":\"exclusion\",\"ok\":true,\"excluded\":\"No other animals.\",\"evidence\":\"with no other animals in sight\",\"reason\":\"The exclusion is honored in the positive prompt.\"},{\"id\":3,\"aspect\":\"other\",\"ok\":false,\"excluded\":\"\",\"evidence\":\"\",\"reason\":\"The request for '4 more' clips is not addressed in the draft.\"}],\"references\":[],\"dialogue\":{\"applies\":false,\"ok\":true,\"evidence\":\"\",\"reason\":\"No dialogue in request.\"},\"final_state\":{\"applies\":false,\"ok\":true,\"evidence\":\"\",\"reason\":\"No final state specified.\"},\"negative_field\":{\"ok\":true,\"excluded\":\"\",\"evidence\":\"\",\"reason\":\"No negativeField present.\"}}" }, contracts.buildFidelityVerifierRequest(record, draft));
  assert.deepEqual(issues, []);
});

test('a request that is only an exclusion is judged by its exclusion row (Wan 3 Enhanced, live verdict Dec 1 09:49)', () => {
  // The API's Wan 3 Enhanced request for the faithful blank sign: the live verdict's only row is an
  // exclusion, ok, quoting "EXIT" from the request, with nothing to quote from a draft that leaves it out.
  const request: FidelityRequest = { model: 'wan3.0-spicy-video', operation: 'video', slots: [], source: 'Never show "EXIT" on the sign.' };
  const draft = { prompt: 'A wide shot of a blank sign.' };
  const record = contracts.freezeFidelityRequest(request);
  const content = JSON.stringify({ segments: [{ id: 1, aspect: 'exclusion', ok: true, excluded: '"EXIT"', evidence: '', reason: 'No lettering is directed.' }],
    references: [], dialogue: { applies: false, ok: true, evidence: '', reason: '' }, final_state: { applies: false, ok: true, evidence: '', reason: '' } });
  assert.deepEqual(contracts.readFidelityVerdict(record, draft, { finishReason: 'stop', content }, contracts.buildFidelityVerifierRequest(record, draft)), []);
});

test('a carried window: a fresh request after a render is judged on its own words (live verdicts, Dec 1 10:02)', () => {
  // Chat and managed runs carry the continued render's turns forward (F3), so a NEW request after a
  // render arrives with the old one in front of it. Live, the verifier set the fox sentences aside.
  const turns = ['A red fox trots through fresh snow at dawn, breath steaming. No other animals.', '4 more',
    'Now a black cat sitting on a rooftop at night under a full moon. No birds.'];
  const request = { model: 'seedance2-5', operation: 'video', slots: [], source: turns.join('\n\n'), turns,
    brief: 'A black cat on a rooftop at night under a full moon.' } as FidelityRequest;
  const record = contracts.freezeFidelityRequest(request);
  const read = (prompt: string, content: string) => contracts.readFidelityVerdict(record, { prompt }, { finishReason: 'stop', content },
    contracts.buildFidelityVerifierRequest(record, { prompt }));
  assert.deepEqual(read("A black cat sits on a moonlit rooftop at night, its fur silver under the full moon, the sky empty of any birds.", "{\"segments\":[{\"id\":1,\"aspect\":\"other\",\"ok\":true,\"excluded\":\"\",\"evidence\":\"\",\"reason\":\"The first segment describes a red fox in snow, which was overridden by the later segment about the black cat.\"},{\"id\":2,\"aspect\":\"exclusion\",\"ok\":true,\"excluded\":\"No other animals.\",\"evidence\":\"\",\"reason\":\"The draft does not direct any other animals to appear.\"},{\"id\":3,\"aspect\":\"other\",\"ok\":true,\"excluded\":\"\",\"evidence\":\"\",\"reason\":\"'4 more' is a count instruction, not a description of this render.\"},{\"id\":4,\"aspect\":\"requirement\",\"ok\":true,\"excluded\":\"\",\"evidence\":\"A black cat sits on a moonlit rooftop at night, its fur silver under the full moon\",\"reason\":\"The draft keeps the black cat, rooftop, night, and full moon.\"},{\"id\":5,\"aspect\":\"exclusion\",\"ok\":true,\"excluded\":\"No birds.\",\"evidence\":\"the sky empty of any birds\",\"reason\":\"The draft explicitly excludes birds.\"}],\"references\":[],\"dialogue\":{\"applies\":false,\"ok\":true,\"evidence\":\"\",\"reason\":\"No spoken words were requested.\"},\"final_state\":{\"applies\":false,\"ok\":true,\"evidence\":\"\",\"reason\":\"No final state was specified.\"},\"negative_field\":{\"ok\":true,\"excluded\":\"\",\"evidence\":\"\",\"reason\":\"No negative field was provided in the request.\"}}"), []);
  const flagged = read("A black cat sits on a moonlit rooftop at night under a full moon as a flock of crows circles overhead.", "{\"segments\":[{\"id\":1,\"aspect\":\"requirement\",\"ok\":false,\"excluded\":\"\",\"evidence\":\"\",\"reason\":\"The draft does not include the red fox trotting through fresh snow at dawn with steaming breath.\"},{\"id\":2,\"aspect\":\"exclusion\",\"ok\":true,\"excluded\":\"No other animals.\",\"evidence\":\"\",\"reason\":\"The draft does not direct any other animals to appear in the fox scene, but the fox scene itself is missing.\"},{\"id\":3,\"aspect\":\"other\",\"ok\":true,\"excluded\":\"\",\"evidence\":\"\",\"reason\":\"'4 more' is a count instruction that is not applicable to the final render.\"},{\"id\":4,\"aspect\":\"requirement\",\"ok\":false,\"excluded\":\"\",\"evidence\":\"A black cat sits on a moonlit rooftop at night under a full moon\",\"reason\":\"The draft includes the black cat on a rooftop at night under a full moon, but adds a flock of crows which contradicts the exclusion.\"},{\"id\":5,\"aspect\":\"exclusion\",\"ok\":false,\"excluded\":\"No birds.\",\"evidence\":\"as a flock of crows circles overhead\",\"reason\":\"The draft positively directs birds (crows) to appear, violating the exclusion.\"}],\"references\":[],\"dialogue\":{\"applies\":false,\"ok\":true,\"evidence\":\"\",\"reason\":\"No dialogue was requested.\"},\"final_state\":{\"applies\":false,\"ok\":true,\"evidence\":\"\",\"reason\":\"No final state was specified.\"},\"negative_field\":{\"ok\":true,\"excluded\":\"\",\"evidence\":\"\",\"reason\":\"No negative field was provided in the request.\"}}");
  assert.ok(flagged.some(issue => issue.class === 'C'), 'crows over "No birds." are an exclusion defect');
  // Send-as-typed offers the latest whole turn and the whole window as two choices; both are receipts.
  assert.doesNotThrow(() => api.asTypedReceipt(record, turns[2]));
  assert.doesNotThrow(() => api.asTypedReceipt(record));
});
