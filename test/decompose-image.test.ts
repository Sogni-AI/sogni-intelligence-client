import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildChatRunArtifactRefs, extractChatRunMediaFromRecord } from '../src/chatRun/index.js';
import { listHostedToolNames, getHostedToolDefinition } from '../src/openai-tools/index.js';
import { generationToolDefinitions, getModelOptions } from '../src/tools/index.js';
import { validateAndNormalizeHostedToolArguments } from '../src/contracts/hostedToolValidation.js';
import { decomposeImageDefinition } from '../src/tools/index.js';
import { getModelPromptGuide } from '../src/prompt-guides/index.js';

test('explicit decomposition leaves existing tool lists and generation models unchanged', () => {
  assert.ok(!generationToolDefinitions.some(tool => String(tool.function.name) === 'decompose_image'));
  assert.ok(!listHostedToolNames().includes('decompose_image'));
  assert.equal(getHostedToolDefinition('decompose_image')?.function.name, 'decompose_image');
  assert.deepEqual(getModelOptions('decompose_image').map(option => option.key), ['ming-image-design-layer']);
  assert.ok(!getModelOptions('generate_image').some(option => option.key === 'ming-image-design-layer'));
  assert.match(getModelPromptGuide('ming_image_02_design_layer_int8_convrot')!.notes.join(' '), /1024/);
});

test('durable images retain complete composite and member identities without expiring URLs', () => {
  const parent = { projectId: 'p', imgID: 'j' };
  const layer = { ...parent, role: 'layer', index: 1, zIndex: 6 };
  const base = { kind: 'image', id: 'abc' };
  const refs = buildChatRunArtifactRefs({ toolCallId: 't', artifacts: [
    { ...base, ...parent, role: 'composite' }, { ...base, ...layer },
    { ...base, ...layer, index: 0 }, base,
  ] });
  const ordinary = { id: 'abc', mediaType: 'image' };
  assert.deepEqual(refs, [{ ...ordinary, ...parent, role: 'composite' }, { ...ordinary, ...layer }, ordinary, ordinary]);
});

test('hosted validation enforces source, count, list and box invariants', () => {
  const validate = (args: Record<string, unknown>) => validateAndNormalizeHostedToolArguments([decomposeImageDefinition], 'decompose_image', args).ok;
  assert.equal(validate({ sourceImageIndex: -1, source_image_url: 'https://example.org/a.png' }), false);
  assert.equal(validate({ mode: 'rigging' }), false);
  assert.equal(validate({ bucket: 768 }), false);
  assert.equal(validate({ mode: 'boxes', layers: [{ description: 'logo', box: [100, 50, 50, 100] }] }), false);
  assert.equal(validate({ layers: [{ description: 'base' }], layerCount: 2 }), false);
  assert.equal(validate({ mode: 'boxes', layers: [{ description: 'logo', box: [0, 0, 999, 999] }, { description: 'base' }] }), true);
});

test('terminal snapshots project the same owned layer identity as live events', () => {
  const ref = { id: 'a', projectId: 'p', imgID: 'j', role: 'layer', index: 1, zIndex: 6, mediaType: 'image', url: 'https://example.org/l.png' };
  assert.deepEqual(extractChatRunMediaFromRecord({ artifacts: [ref] }), [{
    projectId: 'p', imgID: 'j', role: 'layer', index: 1, zIndex: 6, mediaType: 'image', url: ref.url,
  }]);
});
