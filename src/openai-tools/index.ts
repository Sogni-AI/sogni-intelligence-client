import {
  generationToolsManifest,
  compositionToolsManifest,
  appToolsManifest,
} from './_manifests.generated.js';
import type { ToolDefinition } from '../tools/definitions/types.js';

export type { ToolDefinition } from '../tools/definitions/types.js';

export interface OpenAIToolsManifest {
  version?: string;
  generatedAt?: string | null;
  source?: string;
  schemaRefs?: Record<string, string>;
  tools: ToolDefinition[];
}

const generationManifest = generationToolsManifest as OpenAIToolsManifest;
const compositionManifest = compositionToolsManifest as OpenAIToolsManifest;
const appManifest = appToolsManifest as OpenAIToolsManifest;

const OPT_IN_ONLY_GENERATION_TOOLS = new Set(['decompose_image', 'generate_audio']);

export const GENERATION_TOOLS_MANIFEST: OpenAIToolsManifest = {
  ...generationManifest,
  tools: generationManifest.tools.filter(tool => !OPT_IN_ONLY_GENERATION_TOOLS.has(tool.function.name)),
  ...(generationManifest.schemaRefs && { schemaRefs: Object.fromEntries(
    Object.entries(generationManifest.schemaRefs).filter(([name]) => !OPT_IN_ONLY_GENERATION_TOOLS.has(name)),
  ) }),
};
export const COMPOSITION_TOOLS_MANIFEST: OpenAIToolsManifest = compositionManifest;
export const APP_TOOLS_MANIFEST: OpenAIToolsManifest = appManifest;

const hostedTools: ToolDefinition[] = [
  ...GENERATION_TOOLS_MANIFEST.tools,
  ...compositionManifest.tools,
];

const hostedVersions = [generationManifest.version, compositionManifest.version]
  .filter((v): v is string => typeof v === 'string' && v.length > 0);

export const SOGNI_HOSTED_TOOLS_MANIFEST: OpenAIToolsManifest = {
  version: hostedVersions.length > 0 ? hostedVersions.join('+') : new Date().toISOString().slice(0, 10),
  source: '@sogni-ai/sogni-intelligence-client hosted creative-tools surface (generation + composition)',
  generatedAt: null,
  tools: hostedTools,
};

export const SOGNI_HOSTED_TOOL_NAMES: readonly string[] = hostedTools.map((tool) => tool.function.name);

export function getHostedToolDefinition(name: string): ToolDefinition | undefined {
  return hostedTools.find((tool) => tool.function.name === name)
    ?? generationManifest.tools.find((tool) => tool.function.name === name);
}

export function listHostedToolNames(): string[] {
  return hostedTools.map((tool) => tool.function.name);
}
