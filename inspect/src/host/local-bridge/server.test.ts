import { afterEach, describe, expect, it } from 'vitest';
import type { ChangeRow } from '../../messages';
import { Next } from '../../swarm/mailbox';
import { startBridge, type Bridge } from './server';

const row: ChangeRow = { id: 1, at: 'src/Card.svelte:4:2', prop: 'padding', value: '16px', scope: 'element', files: ['src/Card.svelte'], time: 5 };

let open: Bridge | null = null;

afterEach(async () => {
  await open?.close();
  open = null;
});

async function get(path: string, token?: string) {
  open ??= await startBridge({ selection: () => 'Feega selection\nsource: src/Card.svelte:4:2', changes: () => [row], screenshot: async (selection) => (selection ? 'cropped' : 'whole'), context: async () => 'Feega page\npage: /' });
  return fetch(`http://127.0.0.1:${open.port}${path}`, { headers: token === undefined ? {} : { authorization: `Bearer ${token}` } });
}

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
