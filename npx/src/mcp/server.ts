import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { SWARM_INSTRUCTIONS } from './swarm-tools';
import { POINT_INSTRUCTIONS } from './point-tools';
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
  const server = new McpServer({ name: 'feega', version }, { instructions: `${SWARM_INSTRUCTIONS}\n${POINT_INSTRUCTIONS}` });
  server.registerPrompt(DESIGN_LOOP_PROMPT, { description: 'Improve a page by looking at it: variant, edit, look, check, critique, compare. The human applies the result.' }, () => ({ messages: [{ role: 'user' as const, content: { type: 'text' as const, text: DESIGN_LOOP } }] }));
  server.server.oninitialized = () => onSession(server.server.getClientVersion()?.name);

  for (const [name, tool] of Object.entries(tools)) {
    server.registerTool(name, { description: tool.description, inputSchema: tool.input }, async (input: unknown) => {
      onCall(name);
      try {
        return asContent(await tool.run(input));
      } catch (error) {
        return asFailure(error);
      }
    });
  }

  return server;
}

export const mcpServer = (deps: CloudDeps, version: string, local: Record<string, Tool>, onCall?: (name: string) => void, onSession?: (client: string | undefined) => void): McpServer => toolServer(version, { ...local, ...cloudTools(deps) }, onCall, onSession);
