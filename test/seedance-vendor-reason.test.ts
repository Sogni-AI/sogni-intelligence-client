/**
 * Seedance's reason for a failed generation reaches the artist only
 * when its error object's code is InvalidParameter or InvalidParameter.* (the
 * artist's input). Other codes describe Sogni's own hosted service account. Fixtures
 * match Sogni Web's (sogni-web 549f3b8c, errorMessages.test.ts).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  HAPPYHORSE_VENDOR_GENERATION_FAILED_MESSAGE,
  SEEDANCE_PROVIDER_CONTENT_POLICY_MESSAGE,
  SEEDANCE_VENDOR_GENERATION_FAILED_MESSAGE,
  SeedanceTerminalPolicyError,
  happyhorseTerminalGenerationFailurePayloadFromError,
  seedanceTerminalGenerationFailurePayloadFromError,
  seedanceTerminalPolicyErrorFromError,
  seedanceTerminalPolicyPayloadFromError,
} from '../src/tools/index.js';

const failure = (message: string) => seedanceTerminalGenerationFailurePayloadFromError(new Error(message));

test('an aspect-ratio InvalidParameter shows Seedance\'s reason without the request id', () => {
  const payload = failure(
    'Vendor job failed: Failed to submit Seedance task: 400 {"error":{"code":"InvalidParameter","message":"Error while downloading image, error: expected the aspect ratio to be between 0.39 and 2.50, but received image with 0.35 ratio. Request id: 021761234567890abcdef","param":"content[1]","type":"BadRequest"}}',
  );
  assert.equal(
    payload?.message,
    'Seedance rejected the request: Error while downloading image, error: expected the aspect ratio to be between 0.39 and 2.50, but received image with 0.35 ratio.',
  );
  assert.equal(payload && 'vendorErrorCode' in payload ? payload.vendorErrorCode : undefined, 'InvalidParameter');
});

test('a failed task\'s InvalidParameter.TaskTypeMismatch shows its message', () => {
  const task = {
    id: 'cgt-20261022',
    status: 'failed',
    error: {
      code: 'InvalidParameter.TaskTypeMismatch',
      message: 'You requested the video editing task type, but Seedance classified your task as video extension based on your prompt and input.',
    },
    output_format: 'mp4',
  };
  const payload = failure(`Vendor job failed: Vendor task cgt-20261022 ended with status=failed: ${JSON.stringify(task)}`);
  assert.equal(payload?.message, `Seedance rejected the request: ${task.error.message}`);
  assert.doesNotMatch(payload!.message, /cgt-|TaskTypeMismatch|status=/);
});

test('codes about Sogni\'s own hosted service account, and messages with no code, stay generic', () => {
  for (const text of [
    'Vendor job failed: Failed to submit Seedance task: 403 {"error":{"code":"AccessDenied","message":"The request failed because you do not have access to the requested resource.","type":"Forbidden"}}',
    'Vendor job failed: Failed to submit Seedance task: 403 {"error":{"code":"AccountOverdueError","message":"The request failed because your account has an overdue balance.","type":"Forbidden"}}',
    'Vendor job failed: 400 {"message":"expected the aspect ratio to be between 0.39 and 2.50"}',
    'Vendor job failed: 500 {"error":{"code":"InternalServiceError"}}',
    'Vendor job failed: 400 {"error":{"code":"InvalidParameter","message":"  Request id: 0217"}}',
  ]) {
    const payload = failure(text);
    assert.equal(payload?.message, SEEDANCE_VENDOR_GENERATION_FAILED_MESSAGE, text);
    assert.doesNotMatch(payload!.message, /access|overdue|aspect ratio|InternalServiceError/i, text);
  }
});

test('a long reason is cut at a word', () => {
  const long = `expected ${'very '.repeat(80)}long input`;
  const payload = failure(`Vendor job failed: 400 {"error":{"code":"InvalidParameter","message":"${long}"}}`);
  const reason = payload!.message.replace('Seedance rejected the request: ', '');
  assert.ok(reason.length <= 301, `${reason.length}`);
  assert.ok(reason.endsWith('very…'), reason.slice(-20));
});

test('seedanceTerminalGenerationFailurePayloadFromError ignores non-Seedance models and vendor names', () => {
  const genericVendorError = new Error(
    'Vendor job failed: Vendor task [provider task] ended with status=FAILED: InvalidParameter — Could not process with this prompt.',
  );

  for (const modelId of ['happywan', 'happywan-prime', 'wan3.0-video', 'happyhorse-1.1-t2v']) {
    assert.equal(
      seedanceTerminalGenerationFailurePayloadFromError(genericVendorError, { modelId }),
      null,
      modelId,
    );
  }

  for (const text of [
    'Vendor job failed for happywan: Vendor task task-123 ended with status=FAILED: InvalidParameter — Could not process with this prompt.',
    'Vendor job failed for Happy Wan Prime: status=FAILED',
    'Vendor job failed for happyhorse-1.1-t2v: Vendor task task-123 ended with status=FAILED',
    'Vendor job failed for wan3.0-video: Vendor task task-123 ended with status=FAILED',
  ]) {
    assert.equal(
      seedanceTerminalGenerationFailurePayloadFromError(new Error(text)),
      null,
      text,
    );
  }

  // Genuine Seedance failures still match with or without modelId.
  const withSeedanceModelId = seedanceTerminalGenerationFailurePayloadFromError(genericVendorError, {
    modelId: 'seedance-2-5',
  });
  assert.equal(withSeedanceModelId?.error, 'seedance_generation_failed');
  assert.equal(withSeedanceModelId?.message, SEEDANCE_VENDOR_GENERATION_FAILED_MESSAGE);

  const withoutModelId = seedanceTerminalGenerationFailurePayloadFromError(genericVendorError);
  assert.equal(withoutModelId?.error, 'seedance_generation_failed');
  assert.equal(withoutModelId?.message, SEEDANCE_VENDOR_GENERATION_FAILED_MESSAGE);
});

test('happyhorseTerminalGenerationFailurePayloadFromError ignores non-HappyHorse models and vendor names', () => {
  const genericVendorError = new Error(
    'Vendor job failed: Vendor task [provider task] ended with status=FAILED: InvalidParameter — Could not process with this prompt.',
  );

  for (const modelId of ['happywan', 'happywan-prime', 'wan3.0-video', 'seedance-2-5']) {
    assert.equal(
      happyhorseTerminalGenerationFailurePayloadFromError(genericVendorError, { modelId }),
      null,
      modelId,
    );
  }

  for (const text of [
    'Vendor job failed for happywan: Vendor task task-123 ended with status=FAILED',
    'Vendor job failed for wan3.0-video: Vendor task task-123 ended with status=FAILED',
    'Vendor job failed: Failed to submit Seedance task: 500 Internal error',
  ]) {
    assert.equal(
      happyhorseTerminalGenerationFailurePayloadFromError(new Error(text)),
      null,
      text,
    );
  }

  // Genuine HappyHorse failures still match with or without modelId.
  const withHappyHorseModelId = happyhorseTerminalGenerationFailurePayloadFromError(genericVendorError, {
    modelId: 'happyhorse-1.1-t2v',
  });
  assert.equal(withHappyHorseModelId?.error, 'happyhorse_generation_failed');
  assert.equal(withHappyHorseModelId?.message, HAPPYHORSE_VENDOR_GENERATION_FAILED_MESSAGE);

  const withoutModelId = happyhorseTerminalGenerationFailurePayloadFromError(genericVendorError);
  assert.equal(withoutModelId?.error, 'happyhorse_generation_failed');
  assert.equal(withoutModelId?.message, HAPPYHORSE_VENDOR_GENERATION_FAILED_MESSAGE);
});

test('seedanceTerminalPolicyPayloadFromError ignores non-Seedance 5061 policy errors', () => {
  const genericPolicy5061 = {
    code: 5061,
    message: 'The provider refused this prompt under its own content policy.',
  };

  for (const modelId of [
    'happywan',
    'happywan-prime',
    'wan3.0-video',
    'happyhorse-1.1-t2v',
    'seedream-5-5',
    'gpt-image-1.5',
    'seed-audio-1.5',
  ]) {
    assert.equal(
      seedanceTerminalPolicyPayloadFromError(genericPolicy5061, { modelId }),
      null,
      modelId,
    );
    assert.equal(
      seedanceTerminalPolicyErrorFromError(genericPolicy5061, { modelId }),
      null,
      modelId,
    );
  }

  for (const error of [
    {
      code: 5061,
      message: "HappyWan's provider refused this prompt under its own content policy.",
    },
    {
      code: 5061,
      message: 'Wan 3.0 blocked this video because it did not pass content policy moderation.',
    },
    {
      code: 5061,
      message: 'Seedream rejected this request due to a content policy safety violation.',
    },
    {
      code: 5061,
      message: 'GPT Image moderation blocked this prompt for sensitive content.',
    },
    {
      code: 5061,
      message: 'OpenAI rejected this prompt due to a content policy violation.',
    },
    {
      code: 5061,
      message: 'Seed Audio rejected this request under its content policy.',
    },
    {
      code: 5061,
      message: 'Seed TTS blocked this request for sensitive content.',
    },
  ]) {
    assert.equal(seedanceTerminalPolicyPayloadFromError(error), null, error.message);
    assert.equal(seedanceTerminalPolicyErrorFromError(error), null, error.message);
  }

  // Genuine Seedance 5061 content-policy errors still match with or without modelId.
  const withSeedanceModelId = seedanceTerminalPolicyPayloadFromError(genericPolicy5061, {
    modelId: 'seedance-2-5',
  });
  assert.equal(withSeedanceModelId?.error, 'seedance_content_policy');
  assert.equal(withSeedanceModelId?.message, SEEDANCE_PROVIDER_CONTENT_POLICY_MESSAGE);

  const withGenericSeedanceModelId = seedanceTerminalPolicyErrorFromError(genericPolicy5061, {
    modelId: 'seedance',
  });
  assert.ok(withGenericSeedanceModelId instanceof SeedanceTerminalPolicyError);
  assert.equal(withGenericSeedanceModelId.payload.error, 'seedance_content_policy');

  const withoutModelId = seedanceTerminalPolicyPayloadFromError(genericPolicy5061);
  assert.equal(withoutModelId?.error, 'seedance_content_policy');
  assert.equal(withoutModelId?.message, SEEDANCE_PROVIDER_CONTENT_POLICY_MESSAGE);

  // A genuine Seedance refusal that suggests Wan 3 Uncensored as an alternative still matches Seedance.
  const refusalSuggestingWan3 =
    "Seedance blocked this video because it did not pass the provider's content policy. No video was returned. Try Wan 3 Uncensored instead.";
  const seedanceWithWan3Fallback = seedanceTerminalPolicyPayloadFromError({
    code: 5061,
    message: refusalSuggestingWan3,
  });
  assert.equal(seedanceWithWan3Fallback?.error, 'seedance_content_policy');
  assert.equal(seedanceWithWan3Fallback?.message, refusalSuggestingWan3);
  assert.equal(seedanceWithWan3Fallback?.vendorCode, 5061);
});
