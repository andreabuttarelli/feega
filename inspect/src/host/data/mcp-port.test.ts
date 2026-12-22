import { describe, expect, it, vi } from 'vitest';
import { McpScope, McpTransport, type McpEntry } from '../ai/mcp/mcp-types';
import { mcpPort, type McpSession } from './mcp-port';

const entry = (name: string): McpEntry => ({ name, transport: McpTransport.Stdio, command: 'npx', args: [], env: {}, url: '', headers: {}, source: '.mcp.json', scope: McpScope.Project });

const setup = (names: string[], call = vi.fn(async () => ({ rows: [1] }))) => {
  const close = vi.fn(async () => undefined);
  const connect = vi.fn(async (): Promise<McpSession> => ({ call, close }));

  return { call, close, connect, port: mcpPort({ entries: async () => names.map(entry), connect }) };
};

describe('mcpPort', () => {
  it('calls a tool of a server the agent has, then closes it', async () => {
    const { port, call, close, connect } = setup(['posthog', 'other']);

    expect(await port('posthog', 'query', { q: 1 })).toEqual({ rows: [1] });
    expect(connect).toHaveBeenCalledWith(expect.objectContaining({ name: 'posthog' }));
    expect(call).toHaveBeenCalledWith('query', { q: 1 });
    expect(close).toHaveBeenCalled();
  });

  it('closes the server when the tool fails', async () => {
    const { port, close } = setup(['posthog'], vi.fn().mockRejectedValue(new Error('boom')));

    await expect(port('posthog', 'query', {})).rejects.toThrow('boom');
    expect(close).toHaveBeenCalled();
  });

  it('names the servers there are when the one asked for is missing', async () => {
    const { port, connect } = setup(['a', 'b']);

    await expect(port('nope', 't', {})).rejects.toThrow('No MCP server named "nope". The agent has: a, b');
    expect(connect).not.toHaveBeenCalled();
  });

  it('says so when the agent has no servers', async () => {
    await expect(setup([]).port('x', 't', {})).rejects.toThrow('No MCP server named "x". The agent has none, add one to .mcp.json');
  });
});
