import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { Agent37Region, agent37Provider } from './agent37-provider';
import { emptySaved, memorySaved } from './autosave';
import { CHATS_FILE, PRIVATE_LIST } from './bootstrap';
import { sandboxStore } from './ledger-db';
import { IDLE_WINDOW_MS, REAP_GRACE_MS, UNUSED_DELETE_MS, UNUSED_NOTICE_MS } from './limits';
import { machinesOf } from './machine-billing-db';
import { billedMinutes } from './machine-billing';
import { ProviderKind, RunState } from './provider';
import { reap } from './reaper';
import { StopCause, stopSandbox, statusOf, type Deps } from './service';
import { SandboxState } from './states';
import { fakeAgent37 } from './testing/fake-agent37';
import { fakeProvider } from './testing/fake-provider';

const NOW = Date.UTC(2027, 0, 5, 12, 0, 0);
const DAY = 86_400_000;
const MINUTE = 60_000;
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const NAME = 'fs-aaaa';
const LAST_USE = NOW - UNUSED_DELETE_MS - DAY;
const SWITCHED_ON = '2026-10-01';

const agent37 = () => {
  const fake = fakeAgent37(NOW);
  const provider = agent37Provider({ http: fake.http, key: 'k', region: Agent37Region.Eu, nowMs: () => fake.clock.nowMs });

  return { fake, provider };
};

const spec = { name: NAME, tags: { app: 'feega-sandbox' }, timeoutMs: 300_000, networkPolicy: 'deny-all' as const };

describe('an Agent37 machine that goes to sleep', () => {
  it('sleeps without waking on requests, and wakes again when started', async () => {
    const { fake, provider } = agent37();
    await provider.create(spec);

    await provider.sleep(NAME);

    const [box] = fake.boxes.values();
    expect(box).toMatchObject({ status: 'sleeping', auto_wake: false });
    expect(await provider.view(NAME)).toMatchObject({ state: RunState.Stopped, asleep: true });

    await provider.start(NAME);

    expect((await provider.view(NAME)).state).toBe(RunState.Running);
  });

  it('is created so that a request never wakes it', async () => {
    const { fake, provider } = agent37();

    await provider.create(spec);

    expect(fake.seen[0].body).toMatchObject({ auto_wake: false });
  });

  it('waits out a checkpoint still being written before it starts', async () => {
    const { fake, provider } = agent37();
    await provider.create(spec);
    await provider.sleep(NAME);
    fake.busyStarts = 1;

    await provider.start(NAME);

    expect((await provider.view(NAME)).state).toBe(RunState.Running);
  });

  it('bills no minute after the sleep', async () => {
    const { fake, provider } = agent37();
    await provider.create(spec);
    fake.clock.nowMs += 10 * MINUTE;
    await provider.sleep(NAME);
    fake.clock.nowMs += 10 * DAY;

    const [session] = await provider.sessions(NAME);

    expect(session.durationMs).toBe(10 * MINUTE);
    const [machine] = machinesOf([{ id: 'a', org_id: ORG, provider: 'agent37', state: SandboxState.Stopped, started_at: new Date(NOW).toISOString(), stopped_at: new Date(session.stoppedAtMs!).toISOString(), charged_minutes: 0 }], fake.clock.nowMs);
    expect(billedMinutes(machine, fake.clock.nowMs)).toBe(10);
  });
});

function world(env: Record<string, string> = {}) {
  const provider = fakeProvider(NOW);
  const store = sandboxStore(fakeDb({}, { unique: { cloud_sandboxes: ['project_id'] } }));
  const saved = memorySaved();
  const clock = { nowMs: NOW };
  const mails: { kind: string; deleteOnMs?: number }[] = [];
  const deps: Deps = {
    provider,
    kind: ProviderKind.Agent37,
    store,
    saved,
    env,
    nowMs: () => clock.nowMs,
    host: { spec: 'feega@0.5.9' },
    projectEnv: async () => ({}),
    region: 'fra1',
    github: async () => null,
    alert: async (_row, kind, deleteOnMs) => void mails.push({ kind, deleteOnMs }),
    shares: { hosting: async () => null, visitors: async () => 0, session: async () => null, start: async () => ({ sid: 's', url: 'u', expiresAtMs: NOW, ended: false }), touch: async () => undefined, close: async () => undefined, hostToken: async () => 'h' }
  };

  return { deps, provider, store, saved, clock, mails };
}

type World = ReturnType<typeof world>;

type Seed = { state?: SandboxState; usedAtMs?: number; cleanAtMs?: number | null; noticedAtMs?: number | null; savedTree?: string | null };

async function seeded(w: World, { state = SandboxState.Stopped, usedAtMs = LAST_USE, cleanAtMs = usedAtMs, noticedAtMs = NOW - UNUSED_NOTICE_MS, savedTree = 't' }: Seed = {}) {
  await w.provider.create({ ...spec, name: NAME });
  state === SandboxState.Stopped && (await w.provider.stop(NAME));
  const row = (await w.store.insert({ orgId: ORG, projectId: PROJECT, provider: ProviderKind.Agent37, providerName: NAME, region: 'fra1', repo: 'acme/shop', shareSessionId: null, hostVersion: 'v', createdBy: 'ada', baseSha: 'abc123' }, usedAtMs))!;
  await w.store.move(row.id, [SandboxState.Creating], state, { startedAtMs: usedAtMs, stoppedAtMs: state === SandboxState.Stopped ? usedAtMs : null, deadlineAtMs: usedAtMs });
  const empty = emptySaved(ORG, 'abc123', usedAtMs);
  await w.saved.put(PROJECT, { ...empty, autosave: { ...empty.autosave, savedTree, seenTree: 't' }, cleanAtMs, noticedAtMs });
  w.provider.calls.length = 0;

  return row;
}

const ops = (w: World, op: string) => w.provider.calls.filter((call) => call.op === op);

const stateOf = async (w: World) => (await w.store.byProject(PROJECT))!.state;

describe('parking an idle machine', () => {
  const idle = NOW - IDLE_WINDOW_MS - REAP_GRACE_MS - MINUTE;

  it('sleeps it', async () => {
    const w = world();
    await seeded(w, { state: SandboxState.Running, usedAtMs: idle });

    await reap(w.deps);

    expect(ops(w, 'sleep')).toHaveLength(1);
    expect(ops(w, 'stop')).toHaveLength(0);
    expect(await stateOf(w)).toBe(SandboxState.Stopped);
  });

  it('stops it when the sleep fails', async () => {
    const w = world();
    await seeded(w, { state: SandboxState.Running, usedAtMs: idle });
    w.provider.failSleep();

    await reap(w.deps);

    expect(ops(w, 'stop')).toHaveLength(1);
    expect(await stateOf(w)).toBe(SandboxState.Stopped);
  });

  it('stops it when the person asks to stop', async () => {
    const w = world();
    const row = await seeded(w, { state: SandboxState.Running });

    await stopSandbox(w.deps, (await w.store.byProject(row.projectId))!, StopCause.User);

    expect(ops(w, 'sleep')).toHaveLength(0);
  });

  it('writes down that nothing lives only on it', async () => {
    const w = world();
    await seeded(w, { state: SandboxState.Running, usedAtMs: idle, cleanAtMs: null });
    w.provider.answer('write-tree', { exitCode: 0, stdout: 't', stderr: '' });
    w.provider.answer(CHATS_FILE, { exitCode: 0, stdout: '0', stderr: '' });
    w.provider.answer(PRIVATE_LIST, { exitCode: 0, stdout: '0', stderr: '' });
    w.deps.github = async () => ({}) as never;

    await reap(w.deps);

    expect((await w.saved.get(PROJECT))!.cleanAtMs).toBe(NOW);
  });

  it('writes nothing down while chats live only on it', async () => {
    const w = world();
    await seeded(w, { state: SandboxState.Running, usedAtMs: idle, cleanAtMs: null });
    w.provider.answer('write-tree', { exitCode: 0, stdout: 't', stderr: '' });
    w.provider.answer('node -e', { exitCode: 0, stdout: '812', stderr: '' });
    w.provider.answer(PRIVATE_LIST, { exitCode: 0, stdout: '0', stderr: '' });

    await reap(w.deps);

    expect((await w.saved.get(PROJECT))!.cleanAtMs ?? null).toBeNull();
  });
});

describe('a machine unused for 30 days', () => {
  const on = { SANDBOX_IDLE_DELETE: SWITCHED_ON };

  it('is deleted once the person was told', async () => {
    const w = world(on);
    await seeded(w);

    const tally = await reap(w.deps);

    expect(tally.deleted).toBe(1);
    expect(ops(w, 'remove')).toHaveLength(1);
    expect(await stateOf(w)).toBe(SandboxState.Deleted);
  });

  it('is kept while the switch is off', async () => {
    const w = world();
    await seeded(w);

    await reap(w.deps);

    expect(ops(w, 'remove')).toHaveLength(0);
    expect(w.mails).toHaveLength(0);
  });

  it('is only named by a dry run', async () => {
    const w = world({ SANDBOX_IDLE_DELETE: 'dry-run' });
    await seeded(w);

    await reap(w.deps);

    expect(ops(w, 'remove')).toHaveLength(0);
    expect(w.mails).toHaveLength(0);
    expect(await stateOf(w)).toBe(SandboxState.Stopped);
  });

  it('counts from the switch-on date at the earliest', async () => {
    const w = world({ SANDBOX_IDLE_DELETE: '2027-01-01' });
    await seeded(w);

    await reap(w.deps);

    expect(ops(w, 'remove')).toHaveLength(0);
    expect(w.mails).toHaveLength(0);
  });

  it('tells the person a week ahead, once', async () => {
    const w = world(on);
    await seeded(w, { noticedAtMs: null });

    await reap(w.deps);
    await reap(w.deps);

    expect(w.mails).toEqual([{ kind: 'expiring', deleteOnMs: NOW + UNUSED_NOTICE_MS }]);
    expect(ops(w, 'remove')).toHaveLength(0);
  });

  it.each([
    ['unsaved code', { savedTree: null }],
    ['nothing proven at its last park', { cleanAtMs: null }],
    ['a proof older than its last use', { cleanAtMs: LAST_USE - 1 }]
  ])('is never deleted with %s', async (_why, seed) => {
    const w = world(on);
    await seeded(w, seed);

    await reap(w.deps);

    expect(ops(w, 'remove')).toHaveLength(0);
    expect(await stateOf(w)).toBe(SandboxState.Stopped);
  });

  it('is never deleted when it is the home of a project', async () => {
    const w = world(on);
    await seeded(w);
    w.deps.provider = { ...w.provider, remove: async () => Promise.reject(new Error('this machine is the home of a project')) };

    await reap(w.deps);

    expect(await stateOf(w)).toBe(SandboxState.Stopped);
  });

  it('is left alone when someone opens it while it is being deleted', async () => {
    const w = world(on);
    await seeded(w);
    const move = w.store.move;
    w.store.move = async (id, from, to, patch, unchanged) => {
      const moved = await move(id, from, to, patch, unchanged);
      to === SandboxState.Deleted && (await move(id, [SandboxState.Deleted], SandboxState.Creating, { startedAtMs: NOW }));

      return moved;
    };

    await reap(w.deps);

    expect(ops(w, 'remove')).toHaveLength(0);
  });

  it('is put back when the proof is gone once claimed', async () => {
    const w = world(on);
    await seeded(w);
    const move = w.store.move;
    w.store.move = async (id, from, to, patch, unchanged) => {
      const moved = await move(id, from, to, patch, unchanged);
      to === SandboxState.Deleted && (await w.saved.put(PROJECT, { ...(await w.saved.get(PROJECT))!, cleanAtMs: null }));

      return moved;
    };

    await reap(w.deps);

    expect(ops(w, 'remove')).toHaveLength(0);
    expect(await stateOf(w)).toBe(SandboxState.Stopped);
  });

  it.each([
    ['proven', {}],
    ['unproven', { cleanAtMs: null }]
  ])('is put back, never deleted on sight, after a %s deletion died half way', async (_what, seed) => {
    const w = world();
    const row = await seeded(w, seed);
    await w.store.move(row.id, [SandboxState.Stopped], SandboxState.Deleted);

    await reap(w.deps);

    expect(ops(w, 'remove')).toHaveLength(0);
    expect(await stateOf(w)).toBe(SandboxState.Stopped);
  });

  it('is not woken, and its 30 days not renewed, by our own checks', async () => {
    const w = world();
    await seeded(w);

    await statusOf(w.deps, { projectId: PROJECT });
    await reap(w.deps);

    expect([...ops(w, 'start'), ...ops(w, 'run'), ...ops(w, 'extend')]).toHaveLength(0);
    expect((await w.store.byProject(PROJECT))!.startedAtMs).toBe(LAST_USE);
  });
});
