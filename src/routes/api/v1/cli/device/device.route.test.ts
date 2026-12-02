import { beforeEach, describe, expect, it, vi } from 'vitest';

const env = vi.hoisted(() => ({}) as Record<string, string | undefined>);
const held = vi.hoisted(() => ({ store: null as unknown as import('$lib/server/cli-device').DeviceStore }));
vi.mock('$env/dynamic/private', () => ({ env }));
vi.mock('$lib/server/cli-device-db', () => ({ dbDeviceStore: new Proxy({}, { get: (_t, key) => (held.store as never)[key] }) }));

import { approveDevice } from '$lib/server/cli-device';
import { memoryDeviceStore } from '$lib/server/testing/memory-device-store';
import { POST as START } from './+server';
import { POST as TOKEN } from './token/+server';

const SECRET = 'relay-secret';
const SESSION = { access_token: 'access-secret', refresh_token: 'refresh-secret', expires_at: 99 };
const now = () => Math.floor(Date.now() / 1000);

const json = (body: unknown) => new Request('https://oh.feega.app/api/v1/cli/device', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
const start = () => START({ request: json({}), url: new URL('https://oh.feega.app/api/v1/cli/device') } as never);
const token = (body: unknown) => TOKEN({ request: json(body) } as never);

beforeEach(() => {
  held.store = memoryDeviceStore();
  env.RELAY_SIGNING_SECRET = SECRET;
});

describe('device sign-in routes', () => {
  it('start answers a device code, a user code and the page to open', async () => {
    const response = await start();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.verification_url).toBe(`https://oh.feega.app/cli/device?code=${body.user_code}`);
    expect(body.device_code).toBeTruthy();
  });

  it('polling answers 202 until the user approves, then the session once', async () => {
    const { device_code, user_code } = await (await start()).json();

    expect((await token({ device_code })).status).toBe(202);

    await approveDevice(held.store, { userCode: user_code, session: SESSION, secret: SECRET, now: now() });
    const approved = await token({ device_code });

    expect(approved.status).toBe(200);
    expect(await approved.json()).toEqual(SESSION);
    expect((await token({ device_code })).status).toBe(400);
  });

  it('polling answers 410 once the code expired', async () => {
    const { device_code } = await (await start()).json();
    (held.store as ReturnType<typeof memoryDeviceStore>).rows[0].expiresAt = now() - 1;

    expect((await token({ device_code })).status).toBe(410);
  });

  it('polling with something that is not a device code answers 400 and never leaks a token', async () => {
    const response = await token({ device_code: 'nope' });

    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).not.toContain('secret');
    expect((await token({})).status).toBe(400);
  });

  it('answers 500 when the server has no secret', async () => {
    delete env.RELAY_SIGNING_SECRET;

    expect((await token({ device_code: 'x' })).status).toBe(500);
  });
});
