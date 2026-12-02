import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SogniClientWrapper } from '../src/client/SogniClientWrapper.js';

// Ming Image 0.2 Design, MOSS-Image SFT with Steppe 2x and Kandinsky ImageSR 2.0 are opt-in.
const launchIds = [
  'ming_image_02_design_int8_convrot',
  'moss_image_sft_int8_convrot_steppe_2x',
  'kandinsky_imagesr2_int8_convrot',
];

function wrapperWithCatalog(entries: Array<[string, number]>) {
  const wrapper = new SogniClientWrapper({ apiKey: 'offline-fixture', autoConnect: false });
  const availableModels = entries.map(([id, workerCount]) => ({ id, workerCount, media: 'image' }));
  Object.assign(wrapper, { ensureConnected: async () => {}, client: { projects: { availableModels } } });
  return wrapper;
}

test('the popular-model default skips each opt-in model even when it has the most workers', async () => {
  const ordinary = 'z_image_turbo_bf16';
  for (const id of launchIds) {
    const wrapper = wrapperWithCatalog([[ordinary, 1], [id, 100]]);
    const expected = await wrapper.getModel(ordinary);
    assert.deepEqual(await wrapper.getMostPopularModel(), expected);
    assert.deepEqual(await wrapper.getAvailableModels({ minWorkers: 1, excludeExplicitOnlyModels: true }), [expected]);
    // Listing and explicit selection still return the opt-in model.
    assert.equal((await wrapper.getAvailableModels({ sortByWorkers: true }))[0].id, id);
    assert.equal((await wrapper.getModel(id)).id, id);
  }
  await assert.rejects(wrapperWithCatalog(launchIds.map((id): [string, number] => [id, 100])).getMostPopularModel(),
    { code: 'NO_MODELS_AVAILABLE', message: 'No models available' });
});

test('without opt-in models the popular-model default is the 4.39.0 pick', async () => {
  for (const [counts, expected] of [
    [[1, 3, 2], 'second'], [[3, 3, 1], 'first'], [[0, 0, 0], 'first'], [[0, 1, 5], 'third'],
  ] as const) {
    const wrapper = wrapperWithCatalog([['first', counts[0]], ['second', counts[1]], ['third', counts[2]]]);
    // 4.39.0 returned the first entry of the worker-sorted listing.
    const listed = await wrapper.getAvailableModels({ sortByWorkers: true });
    assert.deepEqual(await wrapper.getMostPopularModel(), listed[0]);
    assert.equal(listed[0].id, expected);
    assert.deepEqual(await wrapper.getAvailableModels({ excludeExplicitOnlyModels: true }), await wrapper.getAvailableModels());
  }
  await assert.rejects(wrapperWithCatalog([]).getMostPopularModel(), { code: 'NO_MODELS_AVAILABLE', message: 'No models available' });
});
