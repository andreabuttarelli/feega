import { describe, expect, it, vi } from 'vitest';
import type { Api, Send } from '../transport/relay';
import { DeviceRegistry, PushPermission, PushPlatform, SwitchState, type DeviceStore, type PushTokenPort } from './device-registry';

const BASE = 'https://oh.feega.app';
const TOKEN = 'ExponentPushToken[abc12345]';
const JWT = 'jwt-token';

type Call = { url: string; method: string; body: unknown; auth: string | undefined };

const memoryStore = (initial: Record<string, string> = {}): DeviceStore & { data: Record<string, string> } => {
  const data = { ...initial };

  return {
    data,
    get: async (key) => data[key] ?? null,
    set: async (key, value) => void (data[key] = value),
    remove: async (key) => void delete data[key]
  };
};

const reply = (status: number, body?: unknown) => ({
  ok: status >= 200 && status < 300,
  status,
  headers: new Headers(),
  json: async () => body
});

const apiOf = (respond: (call: Call) => Promise<ReturnType<typeof reply>>): { api: Api; calls: Call[] } => {
  const calls: Call[] = [];
  const send: Send = async (url, init) => {
    const call: Call = {
      url,
      method: init.method ?? 'GET',
      body: init.body ? JSON.parse(init.body) : undefined,
      auth: init.headers.authorization
    };
    calls.push(call);

    return respond(call);
  };

  return { api: { base: BASE, token: JWT, send }, calls };
};

const deviceBody = (overrides: Record<string, unknown> = {}) => ({
  device: {
    id: 'dev-1',
    platform: 'ios',
    settings: { answers: true, finished: true, proposals: true, hideTitle: false },
    lastSeenAt: '2027-01-02T10:00:00.000Z',
    ...overrides
  }
});

const portOf = (over: Partial<PushTokenPort> = {}): PushTokenPort => ({
  platform: () => PushPlatform.Ios,
  permission: async () => PushPermission.Granted,
  token: async () => TOKEN,
  ...over
});

describe('DeviceRegistry', () => {
  it('leaves no device on the server when sign-out happens while the phone registers', async () => {
    const answer: { give: () => void } = { give: () => undefined };
    const { api, calls } = apiOf((call) => (call.method === 'POST' ? new Promise((resolve) => (answer.give = () => resolve(reply(201, deviceBody())))) : Promise.resolve(reply(204))));
    const registry = new DeviceRegistry(portOf(), memoryStore());
    const registering = registry.register(api);
    await vi.waitFor(() => expect(calls).toHaveLength(1));

    await registry.unregister(api);
    answer.give();

    expect(await registering).toBeNull();
    expect(registry.current()).toBeNull();
    expect(calls.at(-1)).toMatchObject({ method: 'DELETE', url: `${BASE}/api/v1/me/devices/dev-1` });
  });

  it('does not register a token that arrives after sign-out', async () => {
    const token: { give: (value: string) => void } = { give: () => undefined };
    const asked = vi.fn(() => new Promise<string>((resolve) => (token.give = resolve)));
    const { api, calls } = apiOf(async () => reply(201, deviceBody()));
    const registry = new DeviceRegistry(portOf({ token: asked }), memoryStore());
    const registering = registry.register(api);
    await vi.waitFor(() => expect(asked).toHaveBeenCalled());

    await registry.unregister(api);
    token.give(TOKEN);

    expect(await registering).toBeNull();
    expect(calls).toEqual([]);
  });

  it('registers when permission is granted and keeps the returned device id', async () => {
    const store = memoryStore();
    const { api, calls } = apiOf(async () => reply(201, deviceBody()));
    const registry = new DeviceRegistry(portOf(), store);

    const registered = await registry.register(api);

    expect(registered?.id).toBe('dev-1');
    expect(registry.current()?.id).toBe('dev-1');
    expect(calls).toEqual([
      {
        url: `${BASE}/api/v1/me/devices`,
        method: 'POST',
        body: { token: TOKEN, platform: 'ios' },
        auth: `Bearer ${JWT}`
      }
    ]);
    expect(Object.values(store.data)).toContain('dev-1');
  });

  it('does not fetch a token or post when permission is not granted', async () => {
    const token = vi.fn(async () => TOKEN);
    const { api, calls } = apiOf(async () => reply(201, deviceBody()));
    const registry = new DeviceRegistry(portOf({ permission: async () => PushPermission.NotGranted, token }), memoryStore());

    expect(await registry.register(api)).toBeNull();
    expect(token).not.toHaveBeenCalled();
    expect(calls).toHaveLength(0);
    expect(registry.current()).toBeNull();
  });

  it('does nothing when no Expo token is available', async () => {
    const { api, calls } = apiOf(async () => reply(201, deviceBody()));
    const registry = new DeviceRegistry(portOf({ token: async () => null }), memoryStore());

    expect(await registry.register(api)).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('silently ignores 503 and network errors and retries on the next start', async () => {
    let attempt = 0;
    const { api } = apiOf(async () => {
      attempt += 1;
      if (attempt === 1) {
        return reply(503, { error: 'push_unavailable' });
      }

      if (attempt === 2) {
        throw new Error('offline');
      }

      return reply(201, deviceBody());
    });

    const registry = new DeviceRegistry(portOf(), memoryStore());
    expect(await registry.register(api)).toBeNull();
    expect(registry.current()).toBeNull();

    expect(await registry.register(api)).toBeNull();
    expect(registry.current()).toBeNull();

    expect((await registry.register(api))?.id).toBe('dev-1');
    expect(registry.current()?.id).toBe('dev-1');
  });

  it('silently ignores 409 token_in_use without registering', async () => {
    const store = memoryStore();
    const { api } = apiOf(async () => reply(409, { error: 'token_in_use' }));
    const registry = new DeviceRegistry(portOf(), store);

    expect(await registry.register(api)).toBeNull();
    expect(registry.current()).toBeNull();
    expect(Object.keys(store.data)).toHaveLength(0);
  });

  it('patches settings optimistically and rolls back only the failed switch', async () => {
    const { api, calls } = apiOf(async (call) => {
      if (call.method === 'POST') {
        return reply(201, deviceBody());
      }

      const settings = (call.body as { settings: Record<string, boolean> }).settings;
      if ('finished' in settings) {
        return reply(500, { error: 'server_error' });
      }

      return reply(200, deviceBody({ settings: { answers: false, finished: true, proposals: true, hideTitle: false } }));
    });

    const registry = new DeviceRegistry(portOf(), memoryStore());
    await registry.register(api);

    const seen: boolean[] = [];
    registry.watch(() => seen.push(registry.current()!.settings.finished));

    expect(await registry.setSetting(api, 'answers', SwitchState.Off)).toBe(true);
    expect(registry.current()?.settings.answers).toBe(false);

    expect(await registry.setSetting(api, 'finished', SwitchState.Off)).toBe(false);
    expect(registry.current()?.settings.finished).toBe(true);
    expect(registry.current()?.settings.answers).toBe(false);
    expect(seen.slice(-2)).toEqual([false, true]);
    expect(calls.at(-1)?.url).toBe(`${BASE}/api/v1/me/devices/dev-1`);
  });

  it('rolls back on network failure during settings patch', async () => {
    const { api } = apiOf(async (call) => {
      if (call.method === 'POST') {
        return reply(201, deviceBody());
      }

      throw new Error('network down');
    });

    const registry = new DeviceRegistry(portOf(), memoryStore());
    await registry.register(api);

    expect(await registry.setSetting(api, 'hideTitle', SwitchState.On)).toBe(false);
    expect(registry.current()?.settings.hideTitle).toBe(false);
  });

  it('keeps the newer switch state when an older patch fails late', async () => {
    const pending: Array<(result: ReturnType<typeof reply>) => void> = [];
    const { api } = apiOf(async (call) => {
      if (call.method === 'POST') {
        return reply(201, deviceBody());
      }

      return new Promise((resolve) => pending.push(resolve));
    });

    const registry = new DeviceRegistry(portOf(), memoryStore());
    await registry.register(api);

    const first = registry.setSetting(api, 'proposals', SwitchState.Off);
    const second = registry.setSetting(api, 'proposals', SwitchState.On);

    pending[1](reply(200, deviceBody({ settings: { answers: true, finished: true, proposals: true, hideTitle: false } })));
    pending[0](reply(503, { error: 'push_unavailable' }));

    await Promise.all([first, second]);
    expect(registry.current()?.settings.proposals).toBe(true);
  });

  it('deletes the registered device on unregister and clears local state', async () => {
    const store = memoryStore();
    const { api, calls } = apiOf(async (call) => (call.method === 'POST' ? reply(201, deviceBody()) : reply(204)));
    const registry = new DeviceRegistry(portOf(), store);

    await registry.register(api);
    await registry.unregister(api);

    expect(registry.current()).toBeNull();
    expect(Object.keys(store.data)).toHaveLength(0);
    expect(calls.at(-1)).toEqual({
      url: `${BASE}/api/v1/me/devices/dev-1`,
      method: 'DELETE',
      body: undefined,
      auth: `Bearer ${JWT}`
    });
  });

  it('never blocks sign-out beyond the timeout when DELETE hangs', async () => {
    vi.useFakeTimers();
    const { api } = apiOf(async (call) => {
      if (call.method === 'POST') {
        return reply(201, deviceBody());
      }

      return new Promise(() => undefined);
    });

    const registry = new DeviceRegistry(portOf(), memoryStore());
    await registry.register(api);

    let done = false;
    const leaving = registry.unregister(api, 3000).then(() => void (done = true));

    await vi.advanceTimersByTimeAsync(2999);
    expect(done).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    await leaving;
    expect(done).toBe(true);
    expect(registry.current()).toBeNull();
    vi.useRealTimers();
  });
});
