import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HostAction, hostKeyPair, verifyProof } from '../../../packages/share-protocol/src/host-proof';
import { TriggerKind, type Routine, type RoutineEvent } from '../../../inspect/src/host/routines/routine';
import { loadHooks } from '../../../inspect/src/host/routines/hooks';
import { saveRoutine } from '../../../inspect/src/host/routines/store';
import { routineFeed, routineFeedApi, type Incoming, type RoutineFeedApi } from './routine-feed';

const ID = 'abcdefghij';

const routineOf = (id: string, trigger: Routine['trigger']): Routine => ({ id, name: id, enabled: true, trigger, agent: 'growth', prompt: 'p', scope: ['/'], limits: { runsPerDay: 3, tokensPerDay: 100 } });

async function rig(incoming: Incoming[][] = []) {
  const root = mkdtempSync(join(tmpdir(), 'feed-'));
  await saveRoutine(root, routineOf('hooked', { kind: TriggerKind.Webhook }));
  await saveRoutine(root, routineOf('gh', { kind: TriggerKind.Github, event: 'issues' }));
  await saveRoutine(root, routineOf('daily', { kind: TriggerKind.Cron, schedule: '0 9 * * *' }));
  const keys = await hostKeyPair();
  const registered: string[] = [];
  const proofs: string[] = [];
  const fired: RoutineEvent[] = [];
  const api: RoutineFeedApi = {
    hook: async (_id, proof, routine) => (proofs.push(proof), registered.push(routine), { url: `https://oh.feega.app/api/v1/routines/hook/hk_${routine}`, secret: `whsec_${routine}` }),
    events: async (_id, proof) => (proofs.push(proof), incoming.shift() ?? [])
  };
  const feed = routineFeed({ id: ID, privateKey: keys.privateKey, root, api, fire: async (event) => void fired.push(event), now: () => 1_000_000 });

  return { root, keys, registered, proofs, fired, feed };
}

describe('routine feed', () => {
  it('registers a hook for each webhook and github routine once, and keeps its url and secret', async () => {
    const { feed, registered, root } = await rig();

    await feed.poll();
    await feed.poll();

    expect(registered.sort()).toEqual(['gh', 'hooked']);
    expect(await loadHooks(root)).toEqual({ gh: { url: 'https://oh.feega.app/api/v1/routines/hook/hk_gh', secret: 'whsec_gh' }, hooked: { url: 'https://oh.feega.app/api/v1/routines/hook/hk_hooked', secret: 'whsec_hooked' } });
  });

  it('signs every call with the host key for the routines action', async () => {
    const { feed, proofs, keys } = await rig();

    await feed.poll();

    expect(proofs.length).toBeGreaterThan(0);
    for (const proof of proofs) {
      expect(await verifyProof(keys.publicKey, proof, ID, HostAction.Routines, 1_000_000)).toBe(true);
    }
  });

  it('turns queued events into routine events, webhook and github alike', async () => {
    const { feed, fired } = await rig([
      [
        { id: '1', routine: 'hooked', kind: 'webhook', event: null, action: null, payload: { n: 1 }, receivedAt: '2026-12-20T10:00:00.000Z' },
        { id: '2', routine: 'gh', kind: 'github', event: 'issues', action: 'opened', payload: { number: 7 }, receivedAt: '2026-12-20T10:01:00.000Z' }
      ]
    ]);

    await feed.poll();
    await feed.settled();

    expect(fired).toEqual([
      { kind: TriggerKind.Webhook, routineId: 'hooked', payload: { n: 1 }, at: Date.parse('2026-12-20T10:00:00.000Z') },
      { kind: TriggerKind.Github, routineId: 'gh', event: 'issues', action: 'opened', payload: { number: 7 }, at: Date.parse('2026-12-20T10:01:00.000Z') }
    ]);
  });

  it('survives a server that cannot be reached', async () => {
    const { root, keys } = await rig();
    const down: RoutineFeedApi = { hook: async () => null, events: async () => null };

    await routineFeed({ id: ID, privateKey: keys.privateKey, root, api: down, fire: async () => undefined, now: () => 1 }).poll();

    expect(await loadHooks(root)).toEqual({});
  });
});

describe('routineFeedApi', () => {
  it('posts the proof to the host routines endpoints', async () => {
    const calls: { url: string; headers: Record<string, string>; body: string }[] = [];
    const send = (async (url: string, init: RequestInit) => {
      calls.push({ url, headers: init.headers as Record<string, string>, body: String(init.body) });

      return new Response(JSON.stringify(url.endsWith('/events') ? { events: [] } : { url: 'u', secret: 's' }), { status: 200 });
    }) as unknown as typeof fetch;
    const api = routineFeedApi('https://oh.feega.app/', send);

    expect(await api.hook(ID, 'p1', 'weekly')).toEqual({ url: 'u', secret: 's' });
    expect(await api.events(ID, 'p2')).toEqual([]);
    expect(calls.map((c) => c.url)).toEqual([`https://oh.feega.app/api/v1/hosts/${ID}/routines/hook`, `https://oh.feega.app/api/v1/hosts/${ID}/routines/events`]);
    expect(calls[0].headers['x-feega-host-proof']).toBe('p1');
    expect(JSON.parse(calls[0].body)).toEqual({ routine: 'weekly' });
  });

  it('answers null when the server refuses', async () => {
    const api = routineFeedApi('https://oh.feega.app', (async () => new Response('{}', { status: 401 })) as unknown as typeof fetch);

    expect(await api.events(ID, 'p')).toBeNull();
    expect(await api.hook(ID, 'p', 'weekly')).toBeNull();
  });
});
