import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { McpTransport, type McpEntry } from '../ai/mcp/mcp-types';
import type { McpSession } from './mcp-port';

const CLIENT = { name: 'feega-views', version: '1.0.0' };

type Content = { type: string; text?: string };
type Answer = { structuredContent?: unknown; content?: Content[]; isError?: boolean };

function dataOf(answer: Answer): unknown {
  const text = (answer.content ?? []).flatMap((part) => (part.type === 'text' && part.text ? [part.text] : [])).join('\n');
  if (answer.isError) {
    throw new Error(text || 'The server refused the call');
  }
  if (answer.structuredContent !== undefined) {
    return answer.structuredContent;
  }
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export async function connectSdk(entry: McpEntry): Promise<McpSession> {
  const client = new Client(CLIENT);
  const transport =
    entry.transport === McpTransport.Stdio
      ? new StdioClientTransport({ command: entry.command, args: entry.args, env: { ...(process.env as Record<string, string>), ...entry.env } })
      : new StreamableHTTPClientTransport(new URL(entry.url), { requestInit: { headers: entry.headers } });
  await client.connect(transport);

  return {
    call: async (tool, args) => dataOf((await client.callTool({ name: tool, arguments: args })) as Answer),
    close: () => client.close()
  };
}
