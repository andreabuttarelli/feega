import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError } from '@modelcontextprotocol/sdk/types.js';
import { FAMILIES } from './families';
import { Batch, SurfaceMode, argsOf, leanSurface, renamed, schemaOf, surface } from './grouped';
import { SWARM_INSTRUCTIONS } from './swarm-tools';
import { POINT_INSTRUCTIONS } from './point-tools';
import { FLOW_INSTRUCTIONS } from './flow-tools';
import { DELEGATE_INSTRUCTIONS } from './delegate-tools';
import { PROTOTYPE_INSTRUCTIONS } from './prototype-tools';
import { NEVER_AGAIN_INSTRUCTIONS } from './never-tools';
import { GOAL_INSTRUCTIONS } from './proposal-tools';
import { DESIGN_LOOP, DESIGN_LOOP_PROMPT } from './design-loop';
import { Shots } from './shots';
import { cloudTools, failureText, Picture, type CloudDeps, type Tool } from './tools';

export { BILLING_URL } from './tools';
export { SurfaceMode, surfaceModeOf } from './grouped';

const LEAN_INSTRUCTIONS = 'Use feega_help to inspect arguments and rules for any action. Pass { action, args } or { steps } to feega_read, feega_ui, feega_write, feega_remember, feega_helpers, feega_delete or feega_outward. Show where you work with feega_ui action "point".';

const LEAN_NEVER_INSTRUCTIONS = 'When the user tells you, in any language, never to suggest something again, call feega_remember action "never_suggest" with their own words.';

const LEAN_GUIDES: Record<string, string> = {
  swarm: SWARM_INSTRUCTIONS,
  point: POINT_INSTRUCTIONS,
  flow_save: FLOW_INSTRUCTIONS,
  delegate: DELEGATE_INSTRUCTIONS,
  never_suggest: NEVER_AGAIN_INSTRUCTIONS,
  proposal_create: GOAL_INSTRUCTIONS
};

const image = (png: string) => ({ type: 'image' as const, data: png, mimeType: 'image/png' });

const text = (value: unknown) => ({ type: 'text' as const, text: JSON.stringify(value) });

function partsOf(value: unknown) {
  if (value instanceof Shots) {
    return [text(value.data), image(value.png)];
  }
  if (value instanceof Picture) {
    return [...(value.text === undefined ? [] : [{ type: 'text' as const, text: value.text }]), image(value.png)];
  }

  return [text(value)];
}

const asContent = (value: unknown) => ({ content: value instanceof Batch ? value.items.flatMap(partsOf) : partsOf(value) });

const asFailure = (error: unknown) => ({ isError: true, content: [{ type: 'text' as const, text: failureText(error) }] });

export const instructionsOf = (mode: SurfaceMode = SurfaceMode.Grouped): string =>
  mode === SurfaceMode.Lean ? `${LEAN_INSTRUCTIONS}\n${DELEGATE_INSTRUCTIONS}\n${LEAN_NEVER_INSTRUCTIONS}` : `${SWARM_INSTRUCTIONS}\n${POINT_INSTRUCTIONS}\n${FLOW_INSTRUCTIONS}\n${DELEGATE_INSTRUCTIONS}\n${PROTOTYPE_INSTRUCTIONS}\n${NEVER_AGAIN_INSTRUCTIONS}\n${GOAL_INSTRUCTIONS}`;

export function toolServer(
  version: string,
  tools: Record<string, Tool>,
  onCall: (name: string) => void = () => undefined,
  onSession: (client: string | undefined) => void = () => undefined,
  mode: SurfaceMode = SurfaceMode.Grouped
): McpServer {
  const server = new McpServer({ name: 'feega', version }, { instructions: instructionsOf(mode) });
  server.registerPrompt(DESIGN_LOOP_PROMPT, { description: 'Improve a page by looking at it: variant, edit, look, check, critique, compare. The human applies the result.' }, () => ({ messages: [{ role: 'user' as const, content: { type: 'text' as const, text: DESIGN_LOOP } }] }));
  server.server.oninitialized = () => onSession(server.server.getClientVersion()?.name);

  const grouped = surface(tools);
  const lean = mode === SurfaceMode.Lean ? leanSurface(tools, FAMILIES, LEAN_GUIDES) : null;
  const listed = lean ? lean.tools : grouped.tools;
  server.server.registerCapabilities({ tools: {} });
  server.server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: Object.entries(listed).map(([name, tool]) => ({
      name,
      description: tool.description,
      inputSchema: schemaOf(tool) as { type: 'object' },
      ...(tool.annotations && { annotations: tool.annotations })
    }))
  }));
  server.server.setRequestHandler(CallToolRequestSchema, async ({ params: { name, arguments: given } }) => {
    const leanTool = lean?.tools[name];
    if (leanTool) {
      onCall(name);
      try {
        return asContent(await leanTool.run(given ?? {}));
      } catch (error) {
        return asFailure(error);
      }
    }
    const alias = grouped.aliases[name];
    const tool = grouped.tools[alias?.family ?? name];
    if (!tool) {
      throw new McpError(ErrorCode.InvalidParams, `Tool ${name} not found`);
    }
    onCall(name);
    try {
      return asContent(await tool.run(argsOf(tool, alias ? { ...renamed(given ?? {}, alias.renames), action: alias.action } : given)));
    } catch (error) {
      return asFailure(error);
    }
  });

  return server;
}

export const mcpServer = (
  deps: CloudDeps,
  version: string,
  local: Record<string, Tool>,
  onCall?: (name: string) => void,
  onSession?: (client: string | undefined) => void,
  mode: SurfaceMode = SurfaceMode.Grouped
): McpServer => toolServer(version, { ...local, ...cloudTools(deps) }, onCall, onSession, mode);
