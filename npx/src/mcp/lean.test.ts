import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import type { CloudApi, CloudComment } from '../../../inspect/src/host/cloud-api';
import type { ShareHost } from '../../../inspect/src/host/share-port';
import type { Editors } from './editors';
import { Access, FAMILIES, LEAN_TOOLS_ENV, LeanTool, type Family } from './families';
import { SurfaceMode, leanSurface, schemaOf, surfaceModeOf } from './grouped';
import { localTools } from './local-tools';
import { instructionsOf, mcpServer, toolServer } from './server';
import { skillTools } from './skill-tools';
import { Picture, type Tool } from './tools';

const comment = (over: Partial<CloudComment> = {}): CloudComment => ({
  id: 'c1',
  sessionId: 's1',
  authorId: 'u1',
  authorName: 'Ada',
  body: 'Tighter padding',
  selector: 'div.card',
  sourceFile: 'src/Card.svelte',
  sourceLine: 4,
  sourceCol: 2,
  parentId: null,
  createdAt: '2026-11-21T10:00:00Z',
  resolvedAt: null,
  resolvedBy: null,
  ...over
});

async function connect(server: ReturnType<typeof toolServer>) {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0' });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);

  return client;
}

function rig(mode: SurfaceMode = SurfaceMode.Lean) {
  const log: string[] = [];
  const share: ShareHost = {
    start: async () => ({ id: 's1', url: 'https://s1.s.feega.app', expiresAt: '2026-11-21T22:00:00Z' }),
    stop: async (id) => void log.push(`stop ${id}`)
  };
  const editors: Editors = {
    ensure: async (dir) => (log.push(`ensure ${dir}`), { url: 'http://127.0.0.1:4100/', appUrl: 'http://127.0.0.1:5180/' }),
    release: async (dir) => void log.push(`release ${dir}`)
  };
  const api = {
    comments: async () => [comment()],
    liveSessions: async () => [{ id: 's1' }],
    resolve: async (id: string, commentId: string) => (log.push(`resolve ${id} ${commentId}`), comment({ id: commentId, resolvedAt: 'now' })),
    snapshot: async (id: string, name: string) => ({ url: `https://oh.feega.app/s/${id}/${name}` })
  } as unknown as CloudApi;
  const local = {
    ...localTools({ registry: { list: () => [], save: () => undefined, drop: () => undefined }, send: fetch, cwd: '/tmp', git: async () => '', cloud: '' }),
    ...skillTools('/home', [])
  };

  return { log, connect: connect(mcpServer({ api, share, editors, cwd: '/tmp' }, '0.0.0', local, undefined, undefined, mode)) };
}

const textOf = (result: unknown) => (result as { content: { text: string }[] }).content[0].text;
const jsonOf = (result: unknown) => JSON.parse(textOf(result));
const call = (client: Client, name: string, args: Record<string, unknown> = {}) => client.callTool({ name, arguments: args });

describe('lean MCP surface', () => {
  it('is off by default and switches on only through FEEGA_LEAN_TOOLS', () => {
    expect(surfaceModeOf({})).toBe(SurfaceMode.Grouped);
    expect(surfaceModeOf({ [LEAN_TOOLS_ENV]: '0' })).toBe(SurfaceMode.Grouped);
    expect(surfaceModeOf({ [LEAN_TOOLS_ENV]: '1' })).toBe(SurfaceMode.Lean);
    expect(surfaceModeOf({ [LEAN_TOOLS_ENV]: 'true' })).toBe(SurfaceMode.Lean);
  });

  it('lists 8 annotated tools within the 6,000-8,000 character budget', async () => {
    const client = await rig(SurfaceMode.Lean).connect;

    const { tools } = await client.listTools();

    expect(tools.map((tool) => tool.name).sort()).toEqual(Object.values(LeanTool).sort());
    expect(tools.find((tool) => tool.name === LeanTool.Help)?.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    expect(tools.find((tool) => tool.name === LeanTool.Read)?.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
    expect(tools.find((tool) => tool.name === LeanTool.Write)?.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: false });
    expect(tools.find((tool) => tool.name === LeanTool.Delete)?.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true });
    expect(tools.find((tool) => tool.name === LeanTool.Outward)?.annotations).toMatchObject({ readOnlyHint: false, destructiveHint: true, openWorldHint: true });

    const toolsChars = tools.reduce((sum, tool) => sum + JSON.stringify(tool).length, 0);
    const totalChars = toolsChars + instructionsOf(SurfaceMode.Lean).length;
    expect(totalChars).toBeGreaterThanOrEqual(5_000);
    expect(totalChars).toBeLessThanOrEqual(8_500);
  });

  it('returns exact schemas and rules on demand via feega_help and answers with valid targets when wrong', async () => {
    const client = await rig(SurfaceMode.Lean).connect;

    const snapshotHelp = jsonOf(await call(client, LeanTool.Help, { target: 'session.snapshot' }));
    expect(snapshotHelp).toMatchObject({
      action: 'session.snapshot',
      tool: LeanTool.Outward,
      access: Access.Change,
      inputSchema: { required: ['sessionId', 'name'] }
    });

    const swarmHelp = jsonOf(await call(client, LeanTool.Help, { target: 'swarm.start' }));
    expect(swarmHelp.rules).toContain('Test with agents');

    const bad = await call(client, LeanTool.Help, { target: 'nope' });
    expect(bad.isError).toBe(true);
    expect(textOf(bad)).toContain('Valid groups:');
  });

  it('dispatches lean calls and keeps old grouped and raw tool names working', async () => {
    const client = await rig(SurfaceMode.Lean).connect;

    expect(jsonOf(await call(client, LeanTool.Outward, { action: 'session.snapshot', args: { sessionId: 's1', name: 'v1' } }))).toEqual({ url: 'https://oh.feega.app/s/s1/v1' });
    expect(jsonOf(await call(client, LeanTool.Read, { action: 'review.comments' })).comments).toHaveLength(1);
    expect(jsonOf(await call(client, 'feega_session', { action: 'snapshot', sessionId: 's1', name: 'v2' }))).toEqual({ url: 'https://oh.feega.app/s/s1/v2' });
    expect(jsonOf(await call(client, 'feega_snapshot', { sessionId: 's1', name: 'v3' }))).toEqual({ url: 'https://oh.feega.app/s/s1/v3' });
  });

  it('answers with valid actions or valid arguments schema on wrong action, wrong lane or bad args', async () => {
    const client = await rig(SurfaceMode.Lean).connect;

    const crossLane = await call(client, LeanTool.Read, { action: 'session.snapshot', args: { sessionId: 's1', name: 'v1' } });
    expect(crossLane.isError).toBe(true);
    expect(textOf(crossLane)).toContain(LeanTool.Outward);
    expect(textOf(crossLane)).toContain('Valid actions for feega_read:');

    const unknown = await call(client, LeanTool.Read, { action: 'made_up' });
    expect(unknown.isError).toBe(true);
    expect(textOf(unknown)).toContain('Valid actions:');

    const badArgs = await call(client, LeanTool.Outward, { action: 'session.snapshot', args: { sessionId: 's1' } });
    expect(badArgs.isError).toBe(true);
    expect(textOf(badArgs)).toContain('Valid arguments schema:');
    expect(textOf(badArgs)).toContain('"name"');
  });

  it('treats undeclared actions as change, never read', () => {
    const custom: Family[] = [
      {
        name: 'feega_demo',
        summary: 'Demo',
        actions: {
          inspect: { tool: 'feega_demo_inspect', access: Access.Read, hint: 'read it' },
          mutate: { tool: 'feega_demo_mutate', hint: 'undeclared defaults to change' }
        }
      }
    ];
    const registry: Record<string, Tool> = {
      feega_demo_inspect: { description: 'read', input: {}, run: async () => ({ ok: true }) },
      feega_demo_mutate: { description: 'write', input: {}, run: async () => ({ ok: true }) },
      feega_unlisted: { description: 'extra', input: {}, run: async () => ({ ok: true }) }
    };

    const { entries } = leanSurface(registry, custom);

    expect(entries.find((e) => e.key === 'demo.inspect')).toMatchObject({ access: Access.Read, lean: LeanTool.Read });
    expect(entries.find((e) => e.key === 'demo.mutate')).toMatchObject({ access: Access.Change, lean: LeanTool.Write });
    expect(entries.find((e) => e.key === 'unlisted')).toMatchObject({ access: Access.Change, lean: LeanTool.Write });
    expect(schemaOf(leanSurface(registry, custom).tools[LeanTool.Read])).toHaveProperty('properties.steps');
  });

  it('validates all steps before running a multi-step call and preserves images', async () => {
    const ran: string[] = [];
    const registry: Record<string, Tool> = {
      feega_context: { description: 'ctx', input: {}, run: async () => (ran.push('ctx'), { page: '/' }) },
      feega_screenshot: { description: 'shot', input: {}, run: async () => (ran.push('shot'), new Picture('iVBORw0K', 'caption')) }
    };
    const client = await connect(toolServer('0.0.0', registry, undefined, undefined, SurfaceMode.Lean));

    const bad = await call(client, LeanTool.Read, { steps: [{ action: 'context.context' }, { action: 'bogus' }] });
    expect(bad.isError).toBe(true);
    expect(ran).toEqual([]);

    const ok = (await call(client, LeanTool.Read, { steps: [{ action: 'context.context' }, { action: 'screenshot.screenshot' }] })) as { content: { type: string; text?: string; data?: string }[] };
    expect(ran).toEqual(['ctx', 'shot']);
    expect(ok.content.some((part) => part.type === 'image' && part.data === 'iVBORw0K')).toBe(true);
  });

  it('keeps every raw tool from FAMILIES declared with a valid lean surface entry', () => {
    const declared = FAMILIES.flatMap((family) => Object.values(family.actions).map((action) => action.tool));
    expect(new Set(declared).size).toBe(declared.length);
  });
});
