import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { applyCostApprovalOverridesToToolArguments, isCostApprovalGatedTool } from '../src/chatRun/costApproval.js';
import { TOOL_COST_METADATA, getToolCostMetadata } from '../src/contracts/data/toolCostMetadata.js';
import { generationToolDefinitions } from '../src/tools/definitions/index.js';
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

test('Ming approvals keep the quoted model and preserve alpha for this job', () => {
  for (const format of ['jpg', 'webp']) {
    const args = { model: 'ming-image-design', outputFormat: format, prompt: 'A label' };
    const changed = applyCostApprovalOverridesToToolArguments(JSON.stringify(args), { transparentBackground: true });
    assert.deepEqual(JSON.parse(changed.result), { ...args, transparentBackground: true, outputFormat: format === 'jpg' ? 'png' : format });
    assert.deepEqual(changed.rejected, []);
    const off = applyCostApprovalOverridesToToolArguments(changed.result, { transparentBackground: false });
    assert.equal(JSON.parse(off.result).transparentBackground, undefined);
  }
  const existing = '{"model":"z-turbo"}';
  assert.deepEqual(applyCostApprovalOverridesToToolArguments(existing, { transparentBackground: true }), {
    result: existing, rejected: ['transparentBackground'],
  });
});
