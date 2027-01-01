import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { leaseKeeper } from '../../../../inspect/src/lease/keeper';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { sandboxStore } from './ledger-db';
import { HOLD_FOR_SAVE_MS, IDLE_WINDOW_MS, MAX_SESSION_MS, REAP_GRACE_MS, WARNING_LEAD_MS } from './limits';
import { LeaseMode, leaseHandler } from './machine-lease';
import { mintCredential } from './machine-credential';
import type { MachineAuth } from './machine-auth';
import { reap } from './reaper';
import { activity, nameOf, openSandbox, statusOf, type Deps } from './service';
import { RunState } from './provider';
import { SandboxState } from './states';
import { fakeProvider } from './testing/fake-provider';
import { ROOMY_ALLOWANCE, TRUSTED_ACCOUNT } from './testing/trusted';

const NOW = Date.UTC(2026, 11, 23, 12, 0, 0);
const ORG = '11111111-1111-4111-8111-111111111111';
const PROJECT = '33333333-3333-4333-8333-333333333333';
const SECOND = 1000;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const REAP_ROUTE = '/api/v1/cloud/sandbox/reap';
const EVERY_N_MINUTES = /^\*\/(\d+) \* \* \* \*$/;
const LEFT_MACHINE_STOPS_BY_MS = 10 * MINUTE;

function reapEveryMs(): number {
  const crons = JSON.parse(readFileSync('vercel.json', 'utf8')).crons as { path: string; schedule: string }[];
  const schedule = crons.find((cron) => cron.path === REAP_ROUTE)!.schedule;

  return Number(EVERY_N_MINUTES.exec(schedule)![1]) * MINUTE;
}

const REAP_EVERY_MS = reapEveryMs();
const STOPS_WITHIN_MS = IDLE_WINDOW_MS + REAP_GRACE_MS + REAP_EVERY_MS;
const READY_ENV = { SANDBOX_ORG_IDS: ORG, VERCEL_SANDBOX_TOKEN: 't', VERCEL_SANDBOX_TEAM_ID: 'team', VERCEL_SANDBOX_PROJECT_ID: 'prj' };
const UNIQUE = { cloud_sandboxes: ['project_id'], cloud_sandbox_sessions: ['provider_session_id'] };

function world() {
  const provider = fakeProvider(NOW);
  const store = sandboxStore(fakeDb({}, { unique: UNIQUE }));
  const clock = { nowMs: NOW };
  const heartbeats: string[] = [];
  const deps: Deps = {
    provider,
    store,
    env: READY_ENV,
    nowMs: () => clock.nowMs,
    host: { spec: 'feega@0.9.1' },
    projectEnv: async () => ({}),
    region: 'fra1',
    shares: {
      hosting: async () => null,
      visitors: async () => 0,
      session: async (sid) => ({ sid, url: 'https://oh.feega.app/s/sid1', expiresAtMs: NOW + 12 * HOUR, ended: false }),
      start: async () => ({ sid: 'sid1', url: 'https://oh.feega.app/s/sid1', expiresAtMs: NOW + 12 * HOUR, ended: false }),
      touch: async (sid) => void heartbeats.push(sid),
      close: async () => undefined,
      hostToken: async () => 'host'
    }
  };

  return { deps, provider, store, clock, heartbeats };
}

type World = ReturnType<typeof world>;

async function running(w: World) {
  await openSandbox(w.deps, { userId: 'ada', orgId: ORG, project: { id: PROJECT, name: 'shop', repo: 'acme/shop' }, sha: 'abc123', githubToken: null, account: TRUSTED_ACCOUNT, allowance: ROOMY_ALLOWANCE });
  w.provider.setStage(nameOf(ORG, PROJECT), 'ready');
  await statusOf(w.deps, { projectId: PROJECT });
}

const stateOf = async (w: World) => (await w.store.byProject(PROJECT))?.state;

type Minute = (w: World, atMs: number) => Promise<void>;

async function lived(w: World, minutes: number, each: Minute): Promise<number | null> {
  for (let minute = 1; minute <= minutes; minute++) {
    w.clock.nowMs = NOW + minute * MINUTE;
    if ((await stateOf(w)) === SandboxState.Stopped) {
      return (minute - 1) * MINUTE;
    }
    await each(w, w.clock.nowMs);
    if (minute % (REAP_EVERY_MS / MINUTE) === 0) {
      await reap(w.deps);
    }
  }

  return (await stateOf(w)) === SandboxState.Stopped ? minutes * MINUTE : null;
}

const polls = (everyMs: number): Minute => async (w) => {
  for (let at = 0; at < MINUTE; at += everyMs) {
    await statusOf(w.deps, { projectId: PROJECT });
  }
};

describe('how long a left machine keeps running', () => {
  it('is stopped within ten minutes of being left, as the cron and the grace allow', () => {
    expect(STOPS_WITHIN_MS).toBeLessThanOrEqual(LEFT_MACHINE_STOPS_BY_MS);
  });
});

describe('a machine left running with nobody working in it', () => {
  it('stops by itself when the only sign of life is a tab in the background polling once a minute', async () => {
    const w = world();
    await running(w);

    const lasted = await lived(w, 30, polls(MINUTE));

    expect(lasted).not.toBeNull();
    expect(lasted!).toBeLessThanOrEqual(STOPS_WITHIN_MS);
  });

  it('stops by itself when the tab is visible and the page polls every four seconds', async () => {
    const w = world();
    await running(w);

    const lasted = await lived(w, 30, polls(4 * SECOND));

    expect(lasted).not.toBeNull();
    expect(lasted!).toBeLessThanOrEqual(STOPS_WITHIN_MS);
  });

  it('stops by itself when the relay and the page keep touching the share session', async () => {
    const w = world();
    await running(w);

    const lasted = await lived(w, 30, async (world, at) => {
      await world.deps.shares.touch('sid1', at);
      await statusOf(world.deps, { projectId: PROJECT });
    });

    expect(lasted).not.toBeNull();
    expect(lasted!).toBeLessThanOrEqual(STOPS_WITHIN_MS);
    expect(w.heartbeats.length).toBeGreaterThan(0);
  });

  it('stops by itself when the phone app is closed and nothing asks anything', async () => {
    const w = world();
    await running(w);

    const lasted = await lived(w, 30, async () => undefined);

    expect(lasted).not.toBeNull();
    expect(lasted!).toBeLessThanOrEqual(STOPS_WITHIN_MS);
  });

  it('does not count the commands the status poll runs in the machine as use', async () => {
    const w = world();
    await running(w);
    const before = (await w.store.byProject(PROJECT))!.deadlineAtMs;

    await lived(w, 3, polls(4 * SECOND));

    expect((await w.store.byProject(PROJECT))!.deadlineAtMs).toBe(before);
    expect(w.provider.calls.filter((call) => call.op === 'extend')).toEqual([]);
  });
});

describe('a machine somebody works in', () => {
  it('stays for as long as input keeps arriving, and stops within the idle window after the last one', async () => {
    const w = world();
    await running(w);
    const WORKED_MIN = 40;

    const lasted = await lived(w, 80, async (world, at) => {
      if (at - NOW <= WORKED_MIN * MINUTE) {
        await activity(world.deps, { projectId: PROJECT, userId: 'ada' });
      }
    });

    expect(lasted).not.toBeNull();
    expect(lasted!).toBeGreaterThan(WORKED_MIN * MINUTE);
    expect(lasted!).toBeLessThanOrEqual(WORKED_MIN * MINUTE + STOPS_WITHIN_MS);
  });

  it('is stopped at the four hour maximum however busy it is', async () => {
    const w = world();
    await running(w);

    const lasted = await lived(w, 5 * 60, async (world) => void (await activity(world.deps, { projectId: PROJECT, userId: 'ada' })));

    expect(lasted).not.toBeNull();
    expect(lasted!).toBeLessThanOrEqual(MAX_SESSION_MS + REAP_EVERY_MS);
  });

  it('is held for its unsaved work for twenty minutes at most, then stopped, when nobody works in it', async () => {
    const w = world();
    await running(w);
    w.deps.saveOut = async () => false;
    const original = w.provider.run.bind(w.provider);
    w.provider.run = async (name, command) => (command.args?.join(' ').includes('-newer') ? { exitCode: 0, stdout: '3', stderr: '' } : original(name, command));

    const lasted = await lived(w, 5 * 60, async () => undefined);

    expect(lasted).not.toBeNull();
    expect(lasted!).toBeLessThanOrEqual(IDLE_WINDOW_MS + REAP_GRACE_MS + HOLD_FOR_SAVE_MS + REAP_EVERY_MS);
  });

  it('retries the save at every reaper pass for twenty minutes, then stops it and keeps its disk', async () => {
    const w = world();
    await running(w);
    let saves = 0;
    w.deps.saveOut = async () => {
      saves++;

      return false;
    };
    const original = w.provider.run.bind(w.provider);
    w.provider.run = async (name, command) => (command.args?.join(' ').includes('-newer') ? { exitCode: 0, stdout: '3', stderr: '' } : original(name, command));

    const lasted = await lived(w, 3 * 60, async () => undefined);

    expect(lasted).not.toBeNull();
    expect(lasted!).toBeLessThanOrEqual(IDLE_WINDOW_MS + REAP_GRACE_MS + 20 * MINUTE + REAP_EVERY_MS);
    expect(saves).toBeGreaterThanOrEqual(3);
    expect((await w.provider.view(nameOf(ORG, PROJECT))).state).toBe(RunState.Stopped);
    expect(w.provider.calls.filter((call) => call.op === 'remove')).toEqual([]);
  });

  it('is stopped at the four hour maximum, plus twenty minutes to save, even when its work cannot be saved', async () => {
    const w = world();
    await running(w);
    w.deps.saveOut = async () => false;
    const original = w.provider.run.bind(w.provider);
    w.provider.run = async (name, command) => (command.args?.join(' ').includes('-newer') ? { exitCode: 0, stdout: '3', stderr: '' } : original(name, command));

    const lasted = await lived(w, 7 * 60, async (world) => void (await activity(world.deps, { projectId: PROJECT, userId: 'ada' })));

    expect(lasted).not.toBeNull();
    expect(lasted!).toBeLessThanOrEqual(MAX_SESSION_MS + HOLD_FOR_SAVE_MS + REAP_EVERY_MS);
  });
});

describe('an editor that reports use once a minute through the machine credential', () => {
  const SECRET = 'relay-secret';

  const editorOf = async (w: World) => {
    const row = (await w.store.byProject(PROJECT))!;
    const auth: MachineAuth = { secret: SECRET, nowMs: () => w.clock.nowMs, live: async (id) => (await w.store.live()).find((entry) => entry.id === id) ?? null };
    const pending: Promise<Response>[] = [];
    const send = async (mode: LeaseMode) => {
      const token = await mintCredential({ sbx: row.id, org: ORG, sub: 'ada' }, SECRET, w.clock.nowMs);

      return leaseHandler(new Request('https://oh.feega.app/api/v1/me/lease', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ mode }) }), { auth, deps: w.deps });
    };
    const keeper = leaseKeeper({ now: () => w.clock.nowMs, report: () => void pending.push(send(LeaseMode.Use)) });

    return { keeper, send, flush: () => Promise.all(pending.splice(0)) };
  };

  it('keeps its machine for 30 minutes of editing, then stops it within the idle window once the editing ends', async () => {
    const w = world();
    await running(w);
    const { keeper, flush } = await editorOf(w);
    const EDITED_MS = 30 * MINUTE;

    const lasted = await lived(w, 60, async (world, at) => {
      if (at - NOW <= EDITED_MS) {
        keeper.use();
      }
      keeper.tick();
      await flush();
    });

    expect(lasted).not.toBeNull();
    expect(lasted!).toBeGreaterThan(EDITED_MS);
    expect(lasted!).toBeLessThanOrEqual(EDITED_MS + STOPS_WITHIN_MS);
  });

  it('stops the machine of a visible tab nobody touches within ten minutes of opening it', async () => {
    const w = world();
    await running(w);
    const { keeper, flush } = await editorOf(w);

    const lasted = await lived(w, 30, async () => {
      keeper.tick();
      await flush();
      await statusOf(w.deps, { projectId: PROJECT });
    });

    expect(lasted).not.toBeNull();
    expect(lasted!).toBeLessThanOrEqual(10 * MINUTE);
  });

  it('answers how long is left without extending when only asked', async () => {
    const w = world();
    await running(w);
    const { send } = await editorOf(w);
    const before = (await w.store.byProject(PROJECT))!.deadlineAtMs;
    w.clock.nowMs = NOW + 2 * MINUTE;

    const reply = await (await send(LeaseMode.Peek)).json();

    expect((await w.store.byProject(PROJECT))!.deadlineAtMs).toBe(before);
    expect(reply).toEqual({ stopsInMs: before! - w.clock.nowMs, because: 'idle' });
  });

  it('answers a use with the new time left', async () => {
    const w = world();
    await running(w);
    const { send } = await editorOf(w);
    w.clock.nowMs = NOW + 4 * MINUTE;

    const reply = await (await send(LeaseMode.Use)).json();

    expect(reply).toEqual({ stopsInMs: IDLE_WINDOW_MS, because: 'idle' });
  });

  it('tells the editor the team limit will stop the machine, and when', async () => {
    const w = world();
    await running(w);
    const { send } = await editorOf(w);
    const row = (await w.store.byProject(PROJECT))!;
    await w.store.patch(row.id, [row.state], { capStopAtMs: NOW + 8 * MINUTE });
    w.clock.nowMs = NOW + MINUTE;

    const reply = await (await send(LeaseMode.Peek)).json();

    expect(reply).toEqual({ stopsInMs: 7 * MINUTE, because: 'cap' });
  });

  it('refuses a credential for another sandbox and extends nothing', async () => {
    const w = world();
    await running(w);
    const before = (await w.store.byProject(PROJECT))!.deadlineAtMs;
    w.clock.nowMs = NOW + 4 * MINUTE;
    const token = await mintCredential({ sbx: 'someone-else', org: ORG, sub: 'ada' }, SECRET, w.clock.nowMs);
    const auth: MachineAuth = { secret: SECRET, nowMs: () => w.clock.nowMs, live: async (id) => (await w.store.live()).find((entry) => entry.id === id) ?? null };

    const response = await leaseHandler(new Request('https://oh.feega.app/api/v1/me/lease', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ mode: LeaseMode.Use }) }), { auth, deps: w.deps });

    expect(response.status).toBe(401);
    expect((await w.store.byProject(PROJECT))!.deadlineAtMs).toBe(before);
  });

  it('refuses a call with no credential', async () => {
    const w = world();
    await running(w);
    const auth: MachineAuth = { secret: SECRET, nowMs: () => w.clock.nowMs, live: async () => null };

    const response = await leaseHandler(new Request('https://oh.feega.app/api/v1/me/lease', { method: 'POST', body: JSON.stringify({ mode: LeaseMode.Use }) }), { auth, deps: w.deps });

    expect(response.status).toBe(401);
  });

  it('keeps the machine awake when a hosted project credential reports use', async () => {
    const w = world();
    await running(w);
    const row = (await w.store.byProject(PROJECT))!;
    const hostedId = '44444444-4444-4444-8444-444444444444';
    const auth: MachineAuth = {
      secret: SECRET,
      nowMs: () => w.clock.nowMs,
      live: async (id, projectId) => (id === row.id ? { orgId: ORG, projectId: projectId ?? PROJECT } : null)
    };
    const token = await mintCredential({ sbx: row.id, org: ORG, sub: 'ada', prj: hostedId }, SECRET, w.clock.nowMs);
    w.clock.nowMs = NOW + 4 * MINUTE;

    const response = await leaseHandler(new Request('https://oh.feega.app/api/v1/me/lease', { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ mode: LeaseMode.Use }) }), { auth, deps: w.deps });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ stopsInMs: IDLE_WINDOW_MS, because: 'idle' });
  });
});

describe('the warning before a machine stops', () => {
  it('shows up in the last minute before the deadline and not before', async () => {
    const w = world();
    await running(w);
    const deadline = (await w.store.byProject(PROJECT))!.deadlineAtMs!;

    w.clock.nowMs = deadline - WARNING_LEAD_MS - SECOND;
    expect((await statusOf(w.deps, { projectId: PROJECT })).warnInMs).toBeNull();

    w.clock.nowMs = deadline - WARNING_LEAD_MS + SECOND;
    expect((await statusOf(w.deps, { projectId: PROJECT })).warnInMs).toBe(WARNING_LEAD_MS - SECOND);
  });
});

describe('after a machine stopped', () => {
  it('nothing the tab does starts it again: polls, ticks and incoming traffic create no machine', async () => {
    const w = world();
    await running(w);
    await lived(w, 30, async () => undefined);
    expect(await stateOf(w)).toBe(SandboxState.Stopped);
    const creates = w.provider.calls.filter((call) => call.op === 'create').length;

    for (let minute = 31; minute <= 120; minute++) {
      w.clock.nowMs = NOW + minute * MINUTE;
      await statusOf(w.deps, { projectId: PROJECT });
      await w.deps.shares.touch('sid1', w.clock.nowMs);
      if (minute % 5 === 0) {
        await reap(w.deps);
      }
    }

    expect(w.provider.calls.filter((call) => call.op === 'create')).toHaveLength(creates);
    expect(w.provider.boxes.get(nameOf(ORG, PROJECT))?.state ?? RunState.Missing).not.toBe(RunState.Running);
  });
});
