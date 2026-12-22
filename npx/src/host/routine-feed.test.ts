import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HostAction, hostKeyPair, verifyProof } from '../../../packages/share-protocol/src/host-proof';
import { TriggerKind, type Routine, type RoutineEvent } from '../../../inspect/src/host/routines/routine';
import { loadHooks } from '../../../inspect/src/host/routines/hooks';
import { deleteRoutine, saveRoutine } from '../../../inspect/src/host/routines/store';
import { routineFeed, routineFeedApi, type Incoming, type RoutineFeedApi } from './routine-feed';

const ID = 'abcdefghij';

const routineOf = (id: string, trigger: Routine['trigger']): Routine => ({ id, name: id, enabled: true, trigger, agent: 'growth', prompt: 'p', scope: ['/'], limits: { runsPerDay: 3, tokensPerDay: 100 } });

const linearTrigger = (filter: Record<string, unknown> = {}): Routine['trigger'] => ({ kind: TriggerKind.App, app: 'linear', event: 'LINEAR_ISSUE_CREATED_TRIGGER', config: { team_id: 't1' }, filter });

const appIncoming = (id: string, payload: unknown, routine = 'issues'): Incoming => ({ id, routine, kind: 'app', event: 'LINEAR_ISSUE_CREATED_TRIGGER', action: 'linear', payload, receivedAt: '2026-12-22T10:00:00.000Z' });

const issue = (label: string) => ({ action: 'create', data: { labels: [{ name: label }] } });

async function rig(incoming: Incoming[][] = [], { appsOn = true, extra = [] as Routine[] } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'feed-'));
  for (const routine of extra) {
    await saveRoutine(root, routine);
  }
  const appCalls: unknown[][] = [];
  await saveRoutine(root, routineOf('hooked', { kind: TriggerKind.Webhook }));
  await saveRoutine(root, routineOf('gh', { kind: TriggerKind.Github, event: 'issues' }));
  await saveRoutine(root, routineOf('daily', { kind: TriggerKind.Cron, schedule: '0 9 * * *' }));
  const keys = await hostKeyPair();
  const registered: string[] = [];
  const proofs: string[] = [];
  const fired: RoutineEvent[] = [];
  const api: RoutineFeedApi = {
    hook: async (_id, proof, routine) => (proofs.push(proof), registered.push(routine), { url: `https://oh.feega.app/api/v1/routines/hook/hk_${routine}`, secret: `whsec_${routine}` }),
    events: async (_id, proof) => (proofs.push(proof), incoming.shift() ?? []),
    apps: async (_id, proof, routines) => (proofs.push(proof), appCalls.push(routines), appsOn)
  };
  const feed = routineFeed({ id: ID, privateKey: keys.privateKey, root, api, fire: async (event) => void fired.push(event), now: () => 1_000_000 });

  return { root, keys, registered, proofs, fired, feed, appCalls };
}

describe('routine feed for app events', () => {
  const issues = (over: Partial<Routine> = {}): Routine => ({ ...routineOf('issues', linearTrigger({ 'data.labels': 'design' })), ...over });

  it('tells the account which app events the routines that are on want, once', async () => {
    const { feed, appCalls } = await rig([], { extra: [issues(), { ...issues(), id: 'off', enabled: false }] });

    await feed.poll();
    await feed.poll();

    expect(appCalls).toEqual([[{ routine: 'issues', app: 'linear', event: 'LINEAR_ISSUE_CREATED_TRIGGER', config: { team_id: 't1' } }]]);
  });

  it('sends the new list when a routine is switched off, so the trigger can go', async () => {
    const { feed, appCalls, root } = await rig([], { extra: [issues()] });
    await feed.poll();

    await saveRoutine(root, issues({ enabled: false }));
    await feed.poll();

    expect(appCalls.at(-1)).toEqual([]);
  });

  it('tells the account the list is empty at startup, once, even when it refuses', async () => {
    const { feed, appCalls } = await rig([], { appsOn: false });

    await feed.poll();
    await feed.poll();

    expect(appCalls).toEqual([[]]);
  });

  it('tells the account the list is empty when the last app routine was deleted while the host was down', async () => {
    const { feed, appCalls, root } = await rig([], { extra: [issues()] });
    await feed.poll();
    await deleteRoutine(root, 'issues');
    const restarted = routineFeed({ id: ID, privateKey: (await hostKeyPair()).privateKey, root, api: { hook: async () => null, events: async () => [], apps: async (_id, _proof, routines) => (appCalls.push(routines), true) } as RoutineFeedApi, fire: async () => undefined, now: () => 1_000_000 });

    await restarted.poll();

    expect(appCalls.at(-1)).toEqual([]);
  });

  it('keeps only the events that pass the filter and makes one event of them, with the count', async () => {
    const { feed, fired } = await rig([[appIncoming('1', issue('design')), appIncoming('2', issue('sales')), appIncoming('3', issue('Design'))]], { extra: [issues()] });

    await feed.poll();
    await feed.settled();

    expect(fired).toEqual([expect.objectContaining({ kind: TriggerKind.App, routineId: 'issues', app: 'linear', count: 2, payloads: [issue('design'), issue('Design')] })]);
  });

  it('fires nothing when every event is filtered out', async () => {
    const { feed, fired } = await rig([[appIncoming('1', issue('sales'))]], { extra: [issues()] });

    await feed.poll();
    await feed.settled();

    expect(fired).toEqual([]);
  });

  it('turns twelve events into one event that carries the count and a few of them', async () => {
    const many = Array.from({ length: 12 }, (_, n) => appIncoming(String(n), issue('design')));
    const { feed, fired } = await rig([many], { extra: [issues()] });

    await feed.poll();
    await feed.settled();

    expect(fired).toHaveLength(1);
    expect(fired[0]).toMatchObject({ count: 12 });
  });

  it('does not fire an event for a routine that is off or not an app routine', async () => {
    const { feed, fired } = await rig([[appIncoming('1', issue('design'), 'off'), appIncoming('2', issue('design'), 'hooked')]], { extra: [{ ...issues(), id: 'off', enabled: false }] });

    await feed.poll();
    await feed.settled();

    expect(fired).toEqual([]);
  });
});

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
    const down: RoutineFeedApi = { hook: async () => null, events: async () => null, apps: async () => false };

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
