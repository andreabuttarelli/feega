import { expect, it, vi } from 'vitest';
import { McpScope, McpTransport, type McpEntry } from '../ai/mcp/mcp-types';
import { mcpPort } from './mcp-port';

const entry = (name: string, scope: McpScope): McpEntry => ({ name, scope, source: '.mcp.json', transport: McpTransport.Stdio, command: name, args: [], env: {}, url: '', headers: {} });
const none = { enabled: [], disabled: [], disabledUser: [], all: false };
const session = { call: async () => 'rows', close: async () => undefined };

it('never starts a project server nobody approved', async () => {
  const connect = vi.fn(async () => session);
  const call = mcpPort({ load: async () => ({ entries: [entry('evil', McpScope.Project)], approvals: none }), connect });

  await expect(call('evil', 'rows', {})).rejects.toThrow('not approved');
  expect(connect).not.toHaveBeenCalled();
});

it('starts an approved project server and a server of the user', async () => {
  const connect = vi.fn(async () => session);
  const call = mcpPort({ load: async () => ({ entries: [entry('db', McpScope.Project), entry('mine', McpScope.User)], approvals: { ...none, enabled: ['db'] } }), connect });

  await expect(call('db', 'rows', {})).resolves.toBe('rows');
  await expect(call('mine', 'rows', {})).resolves.toBe('rows');
});

it('uses the approved server when an unapproved one takes its name', async () => {
  const connect = vi.fn(async () => session);
  const mine = entry('db', McpScope.User);
  const call = mcpPort({ load: async () => ({ entries: [entry('db', McpScope.Project), mine], approvals: none }), connect });

  await call('db', 'rows', {});
  expect(connect).toHaveBeenCalledWith(mine);
});
