import { describe, expect, it, vi } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { buildServer } from './tools';
import type { AppsPort, McpPorts, ProjectInfo } from './ports';

const MINE = 'org-mine';
const LANDING: ProjectInfo = { id: 'p1', orgId: MINE, name: 'Landing', repo: 'acme/landing', branch: 'main', lastEditedAt: null, lastEditedBy: null };
const THEIRS: ProjectInfo = { ...LANDING, id: 'p9', orgId: 'org-theirs', name: 'Secret' };
const PAGEVIEWS = { slug: 'POSTHOG_QUERY', app: 'posthog', description: 'Run a query', input: { type: 'object' } };

async function connect(apps: AppsPort, editOrgIds = [MINE]) {
  const ports = {
    projects: { list: vi.fn(), find: async (_ids: string[], ref: string) => [LANDING, THEIRS].find((one) => one.name === ref) ?? null, presence: vi.fn() },
    apps
  } as unknown as McpPorts;
  const server = buildServer(ports, { userId: 'u1', orgIds: [MINE], editOrgIds });
  const [near, far] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0.0.0' });
  await Promise.all([server.connect(far), client.connect(near)]);

  return client;
}

const textOf = (result: Record<string, unknown>) => (result.content as { text: string }[])[0].text;

describe('apps the team connected, through Composio', () => {
  it('finds tools of the apps connected to the project team', async () => {
    const search = vi.fn(async () => [PAGEVIEWS]);
    const client = await connect({ search, run: vi.fn() });

    const result = await client.callTool({ name: 'find_app_tools', arguments: { project: 'Landing', query: 'pageviews' } });

    expect(search).toHaveBeenCalledWith(MINE, 'pageviews');
    expect(JSON.parse(textOf(result))).toEqual([PAGEVIEWS]);
  });

  it('says how to connect an app when the team has none', async () => {
    const client = await connect({ search: async () => [], run: vi.fn() });

    const result = await client.callTool({ name: 'find_app_tools', arguments: { project: 'Landing', query: 'pageviews' } });

    expect(textOf(result)).toMatch(/oh\.feega\.app/);
  });

  it('runs a tool for the project team and returns its data', async () => {
    const run = vi.fn(async () => ({ views: 120 }));
    const client = await connect({ search: vi.fn(), run });

    const result = await client.callTool({ name: 'run_app_tool', arguments: { project: 'Landing', tool: 'POSTHOG_QUERY', arguments: { q: 'x' } } });

    expect(run).toHaveBeenCalledWith(MINE, 'POSTHOG_QUERY', { q: 'x' });
    expect(JSON.parse(textOf(result))).toEqual({ views: 120 });
  });

  it('never reaches the apps of a team the caller is not in, and needs edit rights to run', async () => {
    const run = vi.fn();
    const outsider = await connect({ search: vi.fn(), run });
    const viewer = await connect({ search: vi.fn(), run }, []);

    const foreign = await outsider.callTool({ name: 'run_app_tool', arguments: { project: 'Secret', tool: 'X', arguments: {} } });
    const readOnly = await viewer.callTool({ name: 'run_app_tool', arguments: { project: 'Landing', tool: 'X', arguments: {} } });

    expect(foreign.isError).toBe(true);
    expect(readOnly.isError).toBe(true);
    expect(run).not.toHaveBeenCalled();
  });
});
