import type { McpEntry } from '../ai/mcp/mcp-types';
import type { RemotePorts } from './remote-ports';
import type { Raw } from './spec-kit';

export type McpSession = { call: (tool: string, args: Raw) => Promise<unknown>; close: () => Promise<void> };

type Deps = { entries: () => Promise<McpEntry[]>; connect: (entry: McpEntry) => Promise<McpSession> };

export const mcpPort =
  ({ entries, connect }: Deps): NonNullable<RemotePorts['mcp']> =>
  async (server, tool, args) => {
    const all = await entries();
    const found = all.find((entry) => entry.name === server);
    if (!found) {
      const known = all.length ? `The agent has: ${all.map((entry) => entry.name).join(', ')}` : 'The agent has none, add one to .mcp.json';
      throw new Error(`No MCP server named "${server}". ${known}`);
    }
    const session = await connect(found);
    try {
      return await session.call(tool, args);
    } finally {
      await session.close();
    }
  };
