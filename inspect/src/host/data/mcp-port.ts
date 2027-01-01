import { approved, nearestFirst } from '../ai/mcp/mcp-plan';
import type { LoadedMcp } from '../ai/mcp/mcp-sources';
import type { McpEntry } from '../ai/mcp/mcp-types';
import type { RemotePorts } from './remote-ports';
import type { Raw } from './spec-kit';

export type McpSession = { call: (tool: string, args: Raw) => Promise<unknown>; close: () => Promise<void> };

type Deps = { load: () => Promise<LoadedMcp>; connect: (entry: McpEntry) => Promise<McpSession> };

export const mcpPort =
  ({ load, connect }: Deps): NonNullable<RemotePorts['mcp']> =>
  async (server, tool, args) => {
    const { entries, approvals } = await load();
    const all = entries.filter((entry) => approved(entry, approvals));
    const found = nearestFirst(all).find((entry) => entry.name === server);
    if (!found && entries.some((entry) => entry.name === server)) {
      throw new Error(`The MCP server "${server}" of this project is not approved. Approve it in your agent first`);
    }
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
