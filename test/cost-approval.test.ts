import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { applyCostApprovalOverridesToToolArguments, isCostApprovalGatedTool } from '../src/chatRun/costApproval.js';
import { TOOL_COST_METADATA, getToolCostMetadata } from '../src/contracts/data/toolCostMetadata.js';
import { generateImageDefinition, generationToolDefinitions } from '../src/tools/definitions/index.js';
import { applyGenerationJobOverridesToArgs } from '../src/media/generationJob.js';
import type { HostedToolDefinition } from '../src/contracts/hostedToolValidation.js';
import {
  APP_TOOLS_MANIFEST,
  COMPOSITION_TOOLS_MANIFEST,
  GENERATION_TOOLS_MANIFEST,
} from '../src/openai-tools/index.js';
import {
  ALL_BUILT_IN_SKILLS,
  PUBLIC_SKILL_DEFAULT_TOOL_DEFINITIONS,
  PUBLIC_SKILL_DEFAULT_TOOL_NAMES,
} from '../src/public-skill-runtime/index.js';
import {
  BACKBONE_APP_TOOL_NAMES,
  BACKBONE_COMPOSITION_TOOL_NAMES,
  BACKBONE_DURABLE_HOSTED_CREATIVE_TOOL_NAMES,
  BACKBONE_GENERATION_TOOL_NAMES,
  BACKBONE_HOSTED_APP_TOOL_NAMES,
  CANONICAL_TOOL_CATALOG,
  validateAndNormalizeHostedToolArguments,
} from '../src/contracts/index.js';

test('every defined tool has cost metadata', async () => {
  const definitionFiles = readdirSync(new URL('../src/tools/definitions/', import.meta.url), { withFileTypes: true })
    .filter((entry) => entry.isDirectory());
  const fileDefinitions = await Promise.all(definitionFiles.map(async (entry) => {
    const module = await import(`../src/tools/definitions/${entry.name}/definition.js`);
    return module.definition;
  }));
  const definitions = [
    ...fileDefinitions,
    ...generationToolDefinitions,
    ...GENERATION_TOOLS_MANIFEST.tools,
    ...COMPOSITION_TOOLS_MANIFEST.tools,
    ...APP_TOOLS_MANIFEST.tools,
    ...PUBLIC_SKILL_DEFAULT_TOOL_DEFINITIONS,
  ];
  // MCP facade names are left out: callers route them to the native tool
  // names below before any cost lookup.
  const names = new Set([
    ...definitions.map((tool) => tool.function.name),
    ...PUBLIC_SKILL_DEFAULT_TOOL_NAMES,
    ...ALL_BUILT_IN_SKILLS.flatMap((skill) => skill.toolNames),
    ...BACKBONE_APP_TOOL_NAMES,
    ...BACKBONE_COMPOSITION_TOOL_NAMES,
    ...BACKBONE_DURABLE_HOSTED_CREATIVE_TOOL_NAMES,
    ...BACKBONE_GENERATION_TOOL_NAMES,
    ...BACKBONE_HOSTED_APP_TOOL_NAMES,
    ...CANONICAL_TOOL_CATALOG.map((tool) => tool.tool),
  ]);
  const missing = [...names].filter((name) => !getToolCostMetadata(name)).sort();
  assert.deepEqual(missing, [], 'Defined tools need cost metadata');
});

test('a tool without cost metadata pauses, listed by the caller or not', () => {
  for (const name of ['caller_defined_tool', 'check_billing_status', 'generate_image_v2', '']) {
    assert.equal(getToolCostMetadata(name), undefined, name);
    assert.equal(isCostApprovalGatedTool(name), true, name);
    assert.equal(isCostApprovalGatedTool(name, {}), true, name);
    assert.equal(isCostApprovalGatedTool(name, {
      knownCreativeToolNames: new Set(['generate_image']),
    }), true, name);
    assert.equal(isCostApprovalGatedTool(name, {
      knownCreativeToolNames: new Set([name]),
    }), true, name);
  }
});

test('existing cost classes retain their confirmation behavior', () => {
  for (const entry of TOOL_COST_METADATA) {
    const expected = entry.costClass !== 'free' && entry.costClass !== 'compose.standard';
    assert.equal(isCostApprovalGatedTool(entry.tool), expected, entry.tool);
    assert.equal(isCostApprovalGatedTool(entry.tool, {
      knownCreativeToolNames: new Set([entry.tool]),
    }), expected, entry.tool);
  }
});

function checkHostedApproval(approved: Record<string, unknown>) {
  const validation = validateAndNormalizeHostedToolArguments([generateImageDefinition as HostedToolDefinition],
    'generate_image', approved, { stripUnknownProperties: true });
  assert.deepEqual(validation.errors, []);
  assert.deepEqual(validation.cleaned, approved);
}

test('Ming approvals keep the quoted model and preserve alpha for this job', () => {
  for (const format of ['gif', 'jpeg', 'jpg', 'png', 'webp', undefined, 'tiff']) {
    const args = { model: 'ming-image-design', outputFormat: format, prompt: 'A label' };
    const changed = applyCostApprovalOverridesToToolArguments(JSON.stringify(args), { transparentBackground: true });
    const approved = JSON.parse(changed.result);
    assert.deepEqual(approved, { ...args, transparentBackground: true, outputFormat: format === 'webp' ? 'webp' : 'png' });
    assert.deepEqual(changed.rejected, []);
    checkHostedApproval(approved);
    const off = applyCostApprovalOverridesToToolArguments(changed.result, { transparentBackground: false });
    assert.equal(JSON.parse(off.result).transparentBackground, undefined);
  }
  const existing = '{"model":"z-turbo"}';
  assert.deepEqual(applyCostApprovalOverridesToToolArguments(existing, { transparentBackground: true }), {
    result: existing, rejected: ['transparentBackground'],
  });
});

test('Ming approvals carry the requested legacy output format into hosted validation', () => {
  for (const [legacy, outputFormat] of [['webp', 'webp'], ['gif', 'png']]) {
    const args = { model: 'ming_image_02_design_int8_convrot', prompt: 'A label', output_format: legacy };
    const changed = applyCostApprovalOverridesToToolArguments(JSON.stringify(args), { transparentBackground: true });
    const expected = { model: args.model, prompt: args.prompt, transparentBackground: true, outputFormat };
    assert.deepEqual(JSON.parse(changed.result), expected);
    checkHostedApproval(expected);
  }
});

test('approving an already-transparent Ming request also fixes its format', () => {
  const args = { model: 'ming-image-design', prompt: 'A label', outputFormat: 'gif', transparentBackground: true };
  for (const overrides of [undefined, {}, { prompt: 'A new label' }]) {
    const approved = applyCostApprovalOverridesToToolArguments(JSON.stringify(args), overrides);
    const output = JSON.parse(approved.result);
    assert.deepEqual(output, { ...args, ...overrides, outputFormat: 'png' });
    checkHostedApproval(output);
  }
});

test('a quality override removes Ming transparency only when it clears or replaces the selected model', () => {
  const args = { model: 'ming-image-design', transparentBackground: true, outputFormat: 'png', prompt: 'label' };
  const quality = { qualityTier: 'hq' } as const;
  const options = { qualityArgKey: 'quality' } as const;
  const withoutModel = { outputFormat: 'png', prompt: 'label', quality: 'hq' };
  assert.deepEqual(applyGenerationJobOverridesToArgs(args, quality, options), withoutModel);
  assert.deepEqual(applyGenerationJobOverridesToArgs(args, { ...quality, modelKey: 'z-turbo', transparentBackground: true }, options),
    { ...withoutModel, model: 'z-turbo' });
  assert.deepEqual(applyGenerationJobOverridesToArgs(args, quality, { ...options, clearModelArgOnQualityOverride: false }),
    { ...args, quality: 'hq' });
  assert.deepEqual(applyGenerationJobOverridesToArgs(args, { ...quality, modelKey: 'ming_image_02_design_int8_convrot' }, options),
    { ...args, model: 'ming_image_02_design_int8_convrot', quality: 'hq' });
  assert.deepEqual(applyGenerationJobOverridesToArgs(args, quality), args);
  // Requests without the Ming flag keep the 4.39.0 result.
  assert.deepEqual(applyGenerationJobOverridesToArgs({ model: 'z-turbo', outputFormat: 'png', prompt: 'label' }, quality, options),
    withoutModel);
});
