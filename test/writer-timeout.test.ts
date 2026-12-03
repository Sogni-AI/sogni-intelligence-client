import assert from 'node:assert/strict';
import { test } from 'node:test';
import { withTimeout } from '../src/tools/shared/llmHelpers.js';

test('a writer rejection is delivered once to the caller', async () => {
  const failure = new Error('Missing image binding');
  await assert.rejects(
    withTimeout(async () => { throw failure; }, 1000, 'synthetic writer'),
    (error) => error === failure,
  );
  // Node's test runner reports a detached rejection at the end of the event turn.
  await new Promise<void>((resolve) => setImmediate(resolve));
});
