import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../transport/relay';
import { ASK_LIMIT_MS, Decision, decide, type PhoneApp } from './apps';
import { OPEN_PATH, Result, openCloud, type Clock } from './open';
import { lastAppOf, rememberApp } from './last-app';

const web: PhoneApp = { app: 'web', name: 'web', framework: 'SvelteKit' };
const landing: PhoneApp = { app: 'landing', name: 'landing', framework: 'Next.js' };

type Answer = { status: number; body: unknown } | 'offline' | 'silent';

function rig(answer: Answer) {
  const sent: { method: string; path: string; body?: string }[] = [];
  const api: Api = {
    base: 'https://oh.test',
    token: 't',
    send: async (url, init) => {
      sent.push({ method: init.method ?? 'GET', path: url.replace('https://oh.test', ''), body: init.body });
      if (answer === 'offline') {
        throw new Error('offline');
      }
      if (answer === 'silent') {
        return new Promise<never>(() => undefined);
      }

      return { ok: answer.status < 400, status: answer.status, headers: new Headers(), json: async () => answer.body };
    }
  };

  return { api, sent };
}

afterEach(() => vi.useRealTimers());

describe('choosing the app of a project before it opens', () => {
  it('opens at once when the repository holds one app', async () => {
    const { api } = rig({ status: 200, body: { apps: [web] } });

    expect(await decide(api, 'p-1', null)).toEqual({ kind: Decision.Open });
  });

  it('opens at once when no app was found', async () => {
    const { api } = rig({ status: 200, body: { apps: [] } });

    expect(await decide(api, 'p-1', null)).toEqual({ kind: Decision.Open });
  });

  it('asks when there are several, the last chosen one first, and starts nothing', async () => {
    const { api, sent } = rig({ status: 200, body: { apps: [landing, web] } });

    expect(await decide(api, 'p-1', 'web')).toEqual({ kind: Decision.Ask, apps: [web, landing], last: 'web' });
    expect(sent.map((one) => `${one.method} ${one.path}`)).toEqual(['GET /api/cloud/sandbox/apps?project=p-1']);
  });

  it('keeps the order the server gave when nothing was chosen before', async () => {
    const { api } = rig({ status: 200, body: { apps: [landing, web] } });

    expect(await decide(api, 'p-1', 'gone')).toMatchObject({ apps: [landing, web], last: null });
  });

  it('opens as today when the server fails, answers nonsense or the phone is offline', async () => {
    for (const answer of [{ status: 500, body: {} }, { status: 404, body: {} }, { status: 200, body: { apps: 'x' } }, { status: 200, body: { apps: [{ app: 7 }, null] } }, 'offline'] as Answer[]) {
      expect(await decide(rig(answer).api, 'p-1', null)).toEqual({ kind: Decision.Open });
    }
  });

  it('opens as today when the server does not answer in time', async () => {
    vi.useFakeTimers();
    const pending = decide(rig('silent').api, 'p-1', null);

    await vi.advanceTimersByTimeAsync(ASK_LIMIT_MS);

    expect(await pending).toEqual({ kind: Decision.Open });
  });
});

describe('the app chosen last on this phone', () => {
  const memory = () => {
    const kept = new Map<string, string>();

    return { get: async (key: string) => kept.get(key) ?? null, set: async (key: string, value: string) => void kept.set(key, value) };
  };

  it('is remembered per project', async () => {
    const store = memory();
    await rememberApp(store, 'p-1', 'web');

    expect(await lastAppOf(store, 'p-1')).toBe('web');
    expect(await lastAppOf(store, 'p-2')).toBeNull();
  });
});

describe('the chosen app travelling with open', () => {
  const clock: Clock = { now: () => 0, sleep: async () => undefined };
  const joined = { status: 200, body: { outcome: 'joined', sid: 's-1' } };

  it('is sent as app when chosen', async () => {
    const { api, sent } = rig(joined);

    expect((await openCloud({ api, projectId: 'p-1', app: 'web', say: () => undefined, clock })).result).toBe(Result.Ready);
    expect(JSON.parse(sent.find((one) => one.path === OPEN_PATH)!.body!)).toEqual({ project: 'p-1', app: 'web' });
  });

  it('is left out when none was chosen, as before', async () => {
    const { api, sent } = rig(joined);

    await openCloud({ api, projectId: 'p-1', say: () => undefined, clock });

    expect(JSON.parse(sent.find((one) => one.path === OPEN_PATH)!.body!)).toEqual({ project: 'p-1' });
  });
});

describe('opening on another app while the host restarts', () => {
  it('waits through the status until the new share has its host, never opening on the bare share', async () => {
    const { api, sent } = rigScript([
      { status: 200, body: { outcome: 'running', sid: 's-new' } },
      { status: 200, body: { state: 'starting', sid: 's-new' } },
      { status: 200, body: { state: 'starting', sid: 's-new' } },
      { status: 200, body: { state: 'running', sid: 's-new' } }
    ]);
    const slept: number[] = [];
    const clock: Clock = { now: () => 0, sleep: async (ms) => void slept.push(ms) };

    const outcome = await openCloud({ api, projectId: 'p-1', app: 'web', say: () => undefined, clock });

    expect(outcome).toEqual({ result: Result.Ready, sid: 's-new' });
    expect(sent.filter((path) => path.includes('/status'))).toHaveLength(3);
    expect(slept).toHaveLength(2);
  });
});

function rigScript(script: { status: number; body: unknown }[]) {
  const sent: string[] = [];
  const queue = [...script];
  const api: Api = {
    base: 'https://oh.test',
    token: 't',
    send: async (url) => {
      sent.push(url.replace('https://oh.test', ''));
      const next = queue.shift() as { status: number; body: unknown };

      return { ok: true, status: next.status, headers: new Headers(), json: async () => next.body };
    }
  };

  return { api, sent };
}
