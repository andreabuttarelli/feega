import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import type { EditorEntry, EditorRegistry } from '../../../inspect/src/host/local-bridge/editors';
import { localTools } from './local-tools';
import { Picture } from './tools';
import { mcpServer } from './server';
import type { CloudDeps } from './tools';

const shop: EditorEntry = { projectRoot: '/work/shop', port: 4001, token: 'tk-shop', pid: 1, lastActiveAt: 5 };
const blog: EditorEntry = { projectRoot: '/work/blog', port: 4002, token: 'tk-blog', pid: 2, lastActiveAt: 9 };

type Answers = Record<number, unknown>;

const BASE = 'http://localhost:4700';

const GIT_ANSWERS: Record<string, string> = { 'remote get-url origin': 'https://github.com/ada/shop.git', 'rev-parse --abbrev-ref HEAD': 'main', 'rev-list --left-right --count @{u}...HEAD': '0\t0' };

const pushedGit = async (args: string[]) => GIT_ANSWERS[args.join(' ')] ?? '';

function rig(entries: EditorEntry[], answers: Answers = {}, cwd = '/work/shop') {
  const dropped: number[] = [];
  const asked: { url: string; auth: string | null }[] = [];
  const registry: EditorRegistry = {
    list: () => entries.filter((e) => !dropped.includes(e.port)),
    save: () => undefined,
    drop: (e) => void dropped.push(e.port)
  };
  const send = (async (url: string, init: RequestInit) => {
    const port = Number(new URL(url).port);
    if (!url.includes('/point?')) {
      asked.push({ url, auth: new Headers(init.headers).get('authorization') });
    }
    if (!(port in answers)) {
      throw new TypeError('fetch failed');
    }
    return { ok: true, json: async () => answers[port] };
  }) as unknown as typeof fetch;
  const cloud = {} as CloudDeps;
  const deps = { registry, send, cwd, git: pushedGit, cloud: BASE };
  return { dropped, asked, tools: localTools(deps), connect: connect(mcpServer({ ...cloud, cwd }, '0.0.0', localTools(deps))) };
}

async function connect(server: ReturnType<typeof mcpServer>) {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 't', version: '0' });
  await Promise.all([server.connect(serverSide), client.connect(clientSide)]);
  return client;
}

const textOf = (result: unknown) => ((result as { content: { text: string }[] }).content[0].text);

describe('local tools', () => {
  it('a call the editor never answers ends with a clear error and keeps the editor', async () => {
    const dropped: number[] = [];
    const registry: EditorRegistry = { list: () => [shop], save: () => undefined, drop: (e) => void dropped.push(e.port) };
    const silent = ((_url: string, init: RequestInit) => new Promise((_done, fail) => init.signal?.addEventListener('abort', () => fail(init.signal!.reason)))) as unknown as typeof fetch;
    const tools = localTools({ registry, send: silent, cwd: '/work/shop', git: pushedGit, cloud: BASE, editorMs: 20 });

    await expect(tools.feega_screenshot.run({ canvas: 'flows' })).rejects.toThrow(/did not answer within/);
    expect(dropped).toEqual([]);
  });

  it('an error the editor reports reaches the agent', async () => {
    const registry: EditorRegistry = { list: () => [shop], save: () => undefined, drop: () => undefined };
    const failing = (async () => ({ ok: false, status: 500, json: async () => ({ error: 'the board is not drawn' }) })) as unknown as typeof fetch;
    const tools = localTools({ registry, send: failing, cwd: '/work/shop', git: pushedGit, cloud: BASE });

    await expect(tools.feega_screenshot.run({ canvas: 'flows' })).rejects.toThrow('the board is not drawn');
  });

  it('feega_screenshot of a canvas asks for that canvas framed on the focus', async () => {
    const { tools, asked } = rig([shop], { 4001: { png: 'iVBORw0K', note: null } });

    expect(await tools.feega_screenshot.run({ canvas: 'flows', focus: '/about' })).toEqual(new Picture('iVBORw0K'));
    expect(asked).toEqual([{ url: 'http://127.0.0.1:4001/canvas-shot?target=flows&focus=%2Fabout', auth: 'Bearer tk-shop' }]);
  });

  it('feega_screenshot of a canvas says why the canvas could not be drawn', async () => {
    const { tools } = rig([shop], { 4001: { png: null, note: 'The Flows map is not open. Open Flows in Feega first.' } });

    await expect(tools.feega_screenshot.run({ canvas: 'flows' })).rejects.toThrow('The Flows map is not open');
  });

  it('feega_selection returns the context of the editor for the folder', async () => {
    const { tools, asked } = rig([shop, blog], { 4001: { context: 'Feega selection\nsource: src/Card.svelte:4:2' } });

    expect(await tools.feega_selection.run({})).toEqual({ context: 'Feega selection\nsource: src/Card.svelte:4:2' });
    expect(asked).toEqual([{ url: 'http://127.0.0.1:4001/selection', auth: 'Bearer tk-shop' }]);
  });

  it('says nothing is selected when the editor has no selection', async () => {
    const { tools } = rig([shop], { 4001: { context: null } });

    expect(await tools.feega_selection.run({})).toEqual({ context: null, note: 'Nothing is selected in Feega. Click an element in the editor.' });
  });

  it('feega_session says whether the editor is local or a Cloud room, and where', async () => {
    const room = { mode: 'cloud', repo: 'ada/site', ref: 'main', project: '/work/shop', people: ['ada'] };
    const { tools, asked } = rig([shop, blog], { 4001: room });

    expect(await tools.feega_session.run({})).toEqual(room);
    expect(asked[0].url).toBe('http://127.0.0.1:4001/session');
  });

  it('feega_session answers with the action session, and without any action', async () => {
    const room = { mode: 'cloud', repo: 'ada/site', ref: 'main', project: '/work/shop', people: ['ada'] };
    const { connect: ready } = rig([shop], { 4001: room });
    const client = await ready;

    const named = await client.callTool({ name: 'feega_session', arguments: { action: 'session' } });
    const bare = await client.callTool({ name: 'feega_session', arguments: {} });

    expect(JSON.parse(textOf(named))).toEqual(room);
    expect(JSON.parse(textOf(bare))).toEqual(room);
  });

  it('feega_review with the action link answers like feega_review_link', async () => {
    const { connect: ready } = rig([]);

    const result = await (await ready).callTool({ name: 'feega_review', arguments: { action: 'link' } });

    expect(JSON.parse(textOf(result))).toEqual({ url: `${BASE}/app/cloud/open?repo=ada%2Fshop&ref=main`, mode: 'branch' });
  });

  it('feega_where returns where the user is, live', async () => {
    const where = { mode: 'flows', frame: '/pricing', device: 'phone' };
    const { tools, asked } = rig([shop], { 4001: where });

    expect(await tools.feega_where.run({})).toEqual(where);
    expect(asked).toEqual([{ url: 'http://127.0.0.1:4001/where', auth: 'Bearer tk-shop' }]);
  });

  it('feega_changes returns the visual edits with their files', async () => {
    const change = { id: 1, at: 'src/Card.svelte:4:2', prop: 'padding', value: '16px', scope: 'element', files: ['src/Card.svelte'], time: 3 };
    const { tools } = rig([shop], { 4001: { changes: [change] } });

    expect(await tools.feega_changes.run({})).toEqual({ changes: [change] });
  });

  it('feega_changes format prompt is one block with file, line and the value before', async () => {
    const change = { id: 1, at: 'src/Card.svelte:4:2', prop: 'padding', value: '24px', was: '16px', scope: 'element', files: ['src/Card.svelte'], time: 3, selector: 'div.card', page: '/pricing', viewport: 1280 };
    const { tools } = rig([shop], { 4001: { changes: [change] } });
    const result = await tools.feega_changes.run({ format: 'prompt' });

    expect(result).toMatchObject({ prompt: expect.stringContaining('- src/Card.svelte:4:2 · style · padding · 16px → 24px · <div.card> · /pricing') });
    expect((result as { prompt: string }).prompt).toContain('page: /pricing');
    expect((result as { prompt: string }).prompt).toContain('preview: 1280px');
  });

  it('project targets another editor', async () => {
    const { tools, asked } = rig([shop, blog], { 4002: { context: 'blog' } });
    await tools.feega_selection.run({ project: '/work/blog' });

    expect(asked[0].url).toBe('http://127.0.0.1:4002/selection');
  });

  it('feega_screenshot returns the picture of the tab the user sees', async () => {
    const { tools, asked } = rig([shop], { 4001: { png: 'iVBORw0K' } });

    expect(await tools.feega_screenshot.run({})).toEqual(new Picture('iVBORw0K'));
    expect(asked).toEqual([{ url: 'http://127.0.0.1:4001/screenshot', auth: 'Bearer tk-shop' }]);
  });

  it('feega_screenshot crops to the selection when asked', async () => {
    const { tools, asked } = rig([shop], { 4001: { png: 'iVBORw0K' } });
    await tools.feega_screenshot.run({ selection: true });

    expect(asked[0].url).toBe('http://127.0.0.1:4001/screenshot?selection=1');
  });

  it('feega_screenshot says so when the editor could not draw the tab', async () => {
    const { tools } = rig([shop], { 4001: { png: null } });

    await expect(tools.feega_screenshot.run({})).rejects.toThrow('Feega could not capture the tab');
  });

  it('hands the picture to the agent as an image, not as text', async () => {
    const { connect: ready } = rig([shop], { 4001: { png: 'iVBORw0K' } });
    const result = (await (await ready).callTool({ name: 'feega_screenshot', arguments: {} })) as { content: { type: string; data?: string; mimeType?: string }[] };

    expect(result.content).toEqual([{ type: 'image', data: 'iVBORw0K', mimeType: 'image/png' }]);
  });

  it('feega_context returns the block the composer shows', async () => {
    const { tools, asked } = rig([shop], { 4001: { context: 'Feega page\npage: /' } });

    expect(await tools.feega_context.run({})).toEqual({ context: 'Feega page\npage: /' });
    expect(asked[0].url).toBe('http://127.0.0.1:4001/context');
  });

  it('feega_editors lists the running editors without tokens', async () => {
    const { tools } = rig([shop, blog]);
    const listed = (await tools.feega_editors.run({})) as { editors: Record<string, unknown>[] };

    expect(listed.editors).toEqual([
      { project: '/work/shop', lastActiveAt: 5 },
      { project: '/work/blog', lastActiveAt: 9 }
    ]);
  });

  it('asks to open Feega when no editor runs', async () => {
    const { connect: ready } = rig([]);
    const result = await (await ready).callTool({ name: 'feega_selection', arguments: {} });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe('No Feega editor is running. Open Feega in this project first: npx feega or the VS Code panel.');
  });

  it('names the projects that have Feega open when none matches the folder', async () => {
    const { connect: ready } = rig([blog], {}, '/work/shop');
    const result = await (await ready).callTool({ name: 'feega_changes', arguments: {} });

    expect(textOf(result)).toContain('Feega is open in /work/blog');
  });

  it('ignores and cleans an editor that refuses the connection', async () => {
    const { tools, dropped } = rig([shop]);

    await expect(tools.feega_selection.run({})).rejects.toThrow('No Feega editor is running');
    expect(dropped).toEqual([4001]);
  });

  it('falls back to the next editor when the best one is stale', async () => {
    const parent: EditorEntry = { ...shop, projectRoot: '/work', port: 4003, token: 'tk-up' };
    const deep: EditorEntry = { ...shop, projectRoot: '/work/shop/app', port: 4004 };
    const { tools, dropped } = rig([parent, deep], { 4003: { context: 'up' } }, '/work/shop/app');

    expect(await tools.feega_selection.run({})).toEqual({ context: 'up' });
    expect(dropped).toEqual([4004]);
  });

  it('feega_review_link links the live room when this folder is in a Cloud session', async () => {
    const { tools } = rig([shop], { 4001: { mode: 'cloud', repo: 'ada/shop', ref: 'main', room: 'abc', cloud: 'https://cloud.feega.app' } });

    expect(await tools.feega_review_link.run({})).toEqual({ url: 'https://cloud.feega.app/app/cloud/open?repo=ada%2Fshop&ref=main&room=abc', mode: 'live' });
  });

  it('feega_review_link links the pushed branch otherwise', async () => {
    const { tools } = rig([]);

    expect(await tools.feega_review_link.run({})).toEqual({ url: `${BASE}/app/cloud/open?repo=ada%2Fshop&ref=main`, mode: 'branch' });
  });

  it('feega_review_link links the branch when asked, even in a Cloud session', async () => {
    const { tools } = rig([shop], { 4001: { mode: 'cloud', repo: 'ada/shop', ref: 'main', room: 'abc' } });

    expect(await tools.feega_review_link.run({ mode: 'branch' })).toMatchObject({ mode: 'branch' });
  });
});
