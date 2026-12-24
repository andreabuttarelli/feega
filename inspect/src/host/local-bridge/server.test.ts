import { afterEach, describe, expect, it } from 'vitest';
import type { ChangeRow } from '../../messages';
import { Next } from '../../swarm/mailbox';
import { PAGE_STARTING, startBridge, type Bridge } from './server';

const row: ChangeRow = { id: 1, at: 'src/Card.svelte:4:2', prop: 'padding', value: '16px', scope: 'element', files: ['src/Card.svelte'], time: 5 };

let open: Bridge | null = null;

afterEach(async () => {
  await open?.close();
  open = null;
});

async function get(path: string, token?: string) {
  open ??= await startBridge({ selection: () => 'Feega selection\nsource: src/Card.svelte:4:2', changes: () => [row], screenshot: async (selection) => (selection ? 'cropped' : 'whole'), context: async () => 'Feega page\npage: /', root: () => '/work/app', where: () => ({ mode: 'cms', collection: 'posts' }) });
  return fetch(`http://127.0.0.1:${open.port}${path}`, { headers: token === undefined ? {} : { authorization: `Bearer ${token}` } });
}

describe('bridge where route', () => {
  it('serves where the user is', async () => {
    const reply = await get('/where', (await get('/where')).status === 401 ? open!.token : '');

    expect(await reply.json()).toEqual({ mode: 'cms', collection: 'posts' });
  });
});

describe('bridge root route', () => {
  it('serves the folder the editor has open', async () => {
    const reply = await get('/root', (await get('/root')).status === 401 ? open!.token : '');

    expect(await reply.json()).toEqual({ root: '/work/app' });
  });
});

it('says the page is still starting to a tool that needs it, and answers the others', async () => {
  open = await startBridge({ starting: () => true, selection: () => null, changes: () => [], screenshot: async () => null, context: async () => null, root: () => '/work/app' });
  const ask = (path: string) => fetch(`http://127.0.0.1:${open!.port}${path}`, { headers: { authorization: `Bearer ${open!.token}` } }).then((reply) => reply.json());

  expect(await ask('/screenshot')).toEqual({ error: PAGE_STARTING });
  expect(await ask('/root')).toEqual({ root: '/work/app' });
});

describe('bridge swarm routes', () => {
  async function swarmGet(path: string) {
    const acts: unknown[] = [];
    open = await startBridge({ selection: () => null, changes: () => [], screenshot: async () => null, context: async () => null, swarm: { next: async () => ({ kind: Next.Waiting }), act: (persona, action) => (acts.push([persona, action]), { ok: true }), command: async (cmd) => (acts.push(cmd), { ok: true }) } });
    const reply = await fetch(`http://127.0.0.1:${open.port}${path}`, { headers: { authorization: `Bearer ${open.token}` } });

    return { body: await reply.json(), acts };
  }

  it('serves the next turn', async () => {
    expect((await swarmGet('/swarm/next')).body).toEqual({ kind: 'waiting' });
  });

  it('passes a valid action to the swarm', async () => {
    const { body, acts } = await swarmGet(`/swarm/act?persona=ada&action=${encodeURIComponent(JSON.stringify({ kind: 'click', ref: 'e1' }))}`);

    expect(body).toEqual({ ok: true });
    expect(acts).toEqual([['ada', { kind: 'click', ref: 'e1' }]]);
  });

  it('refuses an action that is not valid', async () => {
    const { body, acts } = await swarmGet(`/swarm/act?persona=ada&action=${encodeURIComponent(JSON.stringify({ kind: 'rm' }))}`);

    expect(body).toMatchObject({ ok: false });
    expect(acts).toEqual([]);
  });

  it('starts a test with the personas and the pilot', async () => {
    const { body, acts } = await swarmGet(`/swarm/start?pilot=demo&personas=${encodeURIComponent(JSON.stringify([{ goal: 'Find the price' }]))}`);

    expect(body).toEqual({ ok: true });
    expect(acts).toEqual([{ kind: 'start', pilot: 'demo', personas: [{ goal: 'Find the price' }] }]);
  });

  it('refuses a start without a goal', async () => {
    const { body, acts } = await swarmGet(`/swarm/start?personas=${encodeURIComponent(JSON.stringify([{ name: 'Mia' }]))}`);

    expect(body).toMatchObject({ ok: false });
    expect(acts).toEqual([]);
  });

  it('stops the test and asks for the report', async () => {
    expect((await swarmGet('/swarm/stop')).acts).toEqual([{ kind: 'stop' }]);
    expect((await swarmGet('/swarm/report')).acts).toEqual([{ kind: 'report' }]);
  });

  it('says there is no test when the editor has no swarm', async () => {
    open = await startBridge({ selection: () => null, changes: () => [], screenshot: async () => null, context: async () => null });
    const reply = await fetch(`http://127.0.0.1:${open.port}/swarm/next`, { headers: { authorization: `Bearer ${open.token}` } });

    expect(await reply.json()).toMatchObject({ kind: 'no-run' });
  });
});

describe('bridge', () => {
  it('serves the selection to the holder of the token', async () => {
    await get('/selection');
    const reply = await get('/selection', open!.token);

    expect(await reply.json()).toEqual({ context: 'Feega selection\nsource: src/Card.svelte:4:2' });
  });

  it('says the editor is local unless told otherwise', async () => {
    await get('/session');
    const reply = await get('/session', open!.token);

    expect(await reply.json()).toEqual({ mode: 'local' });
  });

  it('serves the changes', async () => {
    await get('/changes');
    const reply = await get('/changes', open!.token);

    expect(await reply.json()).toEqual({ changes: [row] });
  });

  it('serves the screenshot of the whole tab', async () => {
    await get('/screenshot');
    const reply = await get('/screenshot', open!.token);

    expect(await reply.json()).toEqual({ png: 'whole' });
  });

  it('serves the screenshot of the selection only when asked', async () => {
    await get('/screenshot');
    const reply = await get('/screenshot?selection=1', open!.token);

    expect(await reply.json()).toEqual({ png: 'cropped' });
  });

  it('serves the context block of the composer', async () => {
    await get('/context');
    const reply = await get('/context', open!.token);

    expect(await reply.json()).toEqual({ context: 'Feega page\npage: /' });
  });

  it('refuses a request without the token', async () => {
    expect((await get('/selection')).status).toBe(401);
    expect((await get('/selection', 'wrong')).status).toBe(401);
  });

  it('answers 404 for another path', async () => {
    await get('/changes');

    expect((await get('/other', open!.token)).status).toBe(404);
  });

  it('listens on the loopback only', async () => {
    await get('/changes');

    expect(open!.host).toBe('127.0.0.1');
  });
});

describe('bridge team routes', () => {
  const sent: unknown[] = [];

  async function teamCall(path: string, body?: unknown) {
    open = await startBridge({
      selection: () => null,
      changes: () => [],
      screenshot: async () => null,
      context: async () => null,
      team: {
        list: async () => [{ slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens words', provider: 'claude' }],
        message: async (ask) => (sent.push(ask), { ok: true, handle: 'h1' }),
        reply: async (handle, waitMs) => ({ reply: `${handle}:${waitMs}` })
      }
    });
    const reply = await fetch(`http://127.0.0.1:${open.port}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${open.token}` }, body: body === undefined ? undefined : JSON.stringify(body) });

    return reply.json();
  }

  it('lists the team', async () => {
    expect(await teamCall('/team')).toEqual({ team: [{ slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens words', provider: 'claude' }] });
  });

  it('delivers a long message sent in the body', async () => {
    const text = 'x'.repeat(50_000);

    expect(await teamCall('/team/message', { from: 'chat-1', to: 'copy-editor', text, wait: true })).toEqual({ ok: true, handle: 'h1' });
    expect(sent).toEqual([{ from: 'chat-1', to: 'copy-editor', text, reply: 'poll' }]);
  });

  it('sends the answer to a sender that does not wait back to its own thread', async () => {
    sent.length = 0;
    await teamCall('/team/message', { from: 'chat-1', to: 'copy-editor', text: 'hi', wait: false });

    expect(sent).toEqual([{ from: 'chat-1', to: 'copy-editor', text: 'hi', reply: 'thread' }]);
  });

  it('refuses a message that is not valid', async () => {
    expect(await teamCall('/team/message', { to: 'copy-editor' })).toMatchObject({ ok: false });
  });

  it('polls for the reply with a bounded wait', async () => {
    expect(await teamCall('/team/reply?handle=h1&waitMs=999999999')).toEqual({ reply: 'h1:30000' });
  });

  it('holds a poll without waitMs for the longest wait instead of answering pending at once', async () => {
    expect(await teamCall('/team/reply?handle=h1')).toEqual({ reply: 'h1:30000' });
  });

  it('says so when the editor has no team', async () => {
    open = await startBridge({ selection: () => null, changes: () => [], screenshot: async () => null, context: async () => null });
    const reply = await fetch(`http://127.0.0.1:${open.port}/team`, { headers: { authorization: `Bearer ${open.token}` } });

    expect(await reply.json()).toMatchObject({ error: expect.any(String) });
  });
});

describe('bridge app routes', () => {
  async function appsCall(path: string, body?: unknown) {
    open = await startBridge({ selection: () => null, changes: () => [], screenshot: async () => null, context: async () => null, apps: { findTools: async (query) => [{ slug: 'POSTHOG_QUERY', query }], runTool: async (tool, args) => ({ tool, args }) } });
    const reply = await fetch(`http://127.0.0.1:${open.port}${path}`, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${open.token}` }, body: body === undefined ? undefined : JSON.stringify(body) });

    return reply.json();
  }

  it('finds the tools of the connected apps with the signed-in account of the editor', async () => {
    expect(await appsCall('/apps/tools?query=pageviews')).toEqual({ tools: [{ slug: 'POSTHOG_QUERY', query: 'pageviews' }] });
  });

  it('runs a tool of a connected app', async () => {
    expect(await appsCall('/apps/run', { tool: 'POSTHOG_QUERY', arguments: { q: 1 } })).toEqual({ data: { tool: 'POSTHOG_QUERY', args: { q: 1 } } });
  });
});

describe('bridge failing route', () => {
  it('answers 500 with the reason instead of leaving the call open', async () => {
    open = await startBridge({ selection: () => null, changes: () => [], screenshot: async () => null, context: async () => null, canvasShot: async () => Promise.reject(new Error('the board is not drawn')) });
    const reply = await fetch(`http://127.0.0.1:${open.port}/canvas-shot?target=flows`, { headers: { authorization: `Bearer ${open.token}` } });

    expect(reply.status).toBe(500);
    expect(await reply.json()).toEqual({ error: 'the board is not drawn' });
  });
});
