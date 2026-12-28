import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { CallToolRequestSchema, ErrorCode, ListToolsRequestSchema, McpError } from '@modelcontextprotocol/sdk/types.js';
import { argsOf, renamed, schemaOf, surface } from './grouped';
import { SWARM_INSTRUCTIONS } from './swarm-tools';
import { POINT_INSTRUCTIONS } from './point-tools';
import { FLOW_INSTRUCTIONS } from './flow-tools';
import { DELEGATE_INSTRUCTIONS } from './delegate-tools';
import { PROTOTYPE_INSTRUCTIONS } from './prototype-tools';
import { NEVER_AGAIN_INSTRUCTIONS } from './never-tools';
import { DESIGN_LOOP, DESIGN_LOOP_PROMPT } from './design-loop';
import { Shots } from './shots';
import { cloudTools, failureText, Picture, type CloudDeps, type Tool } from './tools';

export { BILLING_URL } from './tools';

const image = (png: string) => ({ type: 'image' as const, data: png, mimeType: 'image/png' });

const text = (value: unknown) => ({ type: 'text' as const, text: JSON.stringify(value) });

function asContent(value: unknown) {
  if (value instanceof Shots) {
    return { content: [text(value.data), image(value.png)] };
  }
  if (value instanceof Picture) {
    return { content: [...(value.text === undefined ? [] : [{ type: 'text' as const, text: value.text }]), image(value.png)] };
  }

  return { content: [text(value)] };
}

const asFailure = (error: unknown) => ({ isError: true, content: [{ type: 'text' as const, text: failureText(error) }] });

export function toolServer(version: string, tools: Record<string, Tool>, onCall: (name: string) => void = () => undefined, onSession: (client: string | undefined) => void = () => undefined): McpServer {
  const server = new McpServer({ name: 'feega', version }, { instructions: `${SWARM_INSTRUCTIONS}\n${POINT_INSTRUCTIONS}\n${FLOW_INSTRUCTIONS}\n${DELEGATE_INSTRUCTIONS}\n${PROTOTYPE_INSTRUCTIONS}\n${NEVER_AGAIN_INSTRUCTIONS}` });
  server.registerPrompt(DESIGN_LOOP_PROMPT, { description: 'Improve a page by looking at it: variant, edit, look, check, critique, compare. The human applies the result.' }, () => ({ messages: [{ role: 'user' as const, content: { type: 'text' as const, text: DESIGN_LOOP } }] }));
  server.server.oninitialized = () => onSession(server.server.getClientVersion()?.name);

  const { tools: listed, aliases } = surface(tools);
  server.server.registerCapabilities({ tools: {} });
  server.server.setRequestHandler(ListToolsRequestSchema, () => ({ tools: Object.entries(listed).map(([name, tool]) => ({ name, description: tool.description, inputSchema: schemaOf(tool) as { type: 'object' } })) }));
  server.server.setRequestHandler(CallToolRequestSchema, async ({ params: { name, arguments: given } }) => {
    const alias = aliases[name];
    const tool = listed[alias?.family ?? name];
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

export const mcpServer = (deps: CloudDeps, version: string, local: Record<string, Tool>, onCall?: (name: string) => void, onSession?: (client: string | undefined) => void): McpServer => toolServer(version, { ...local, ...cloudTools(deps) }, onCall, onSession);
