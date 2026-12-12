import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isRedirect } from '@sveltejs/kit';

const env = vi.hoisted(() => ({}) as Record<string, string | undefined>);
const held = vi.hoisted(() => ({ store: null as unknown as import('$lib/server/cli-device').DeviceStore }));
vi.mock('$env/dynamic/private', () => ({ env }));
vi.mock('$lib/server/cli-session', () => ({ cliSessionOf: async () => ({ access_token: 'cli-access', refresh_token: 'cli-refresh', expires_at: 99 }) }));
vi.mock('$lib/server/cli-device-db', () => ({ dbDeviceStore: new Proxy({}, { get: (_t, key) => (held.store as never)[key] }) }));

import { startDevice, pollDevice } from '$lib/server/cli-device';
import { memoryDeviceStore } from '$lib/server/testing/memory-device-store';
import { actions, load } from './+page.server';

const SECRET = 'relay-secret';
const SESSION = { access_token: 'access-secret', refresh_token: 'refresh-secret', expires_at: 99 };
const now = () => Math.floor(Date.now() / 1000);
const signedIn = { safeGetSession: async () => ({ session: SESSION, user: { id: 'u1', email: 'a@b.co' } }) };
const signedOut = { safeGetSession: async () => ({ session: null, user: null }) };

const form = (code: string) => new Request('https://oh.feega.app/cli/device', { method: 'POST', body: new URLSearchParams({ user_code: code }) });
const approve = (code: string, locals: object = signedIn) => (actions.approve as any)({ request: form(code), locals });

beforeEach(() => {
  held.store = memoryDeviceStore();
  env.RELAY_SIGNING_SECRET = SECRET;
});

describe('/cli/device', () => {
  it('sends a signed-out visitor to sign in and back here with the code', async () => {
    const error = await (load as any)({ url: new URL('https://oh.feega.app/cli/device?code=BCDF-GHJK'), locals: signedOut }).catch((e: unknown) => e);

    expect(isRedirect(error)).toBe(true);
    expect((error as { location: string }).location).toBe(`/login?next=${encodeURIComponent('/cli/device?code=BCDF-GHJK')}`);
  });

  it('shows the signed-in email and the typed code', async () => {
    await expect((load as any)({ url: new URL('https://oh.feega.app/cli/device?code=BCDF-GHJK'), locals: signedIn })).resolves.toEqual({ email: 'a@b.co', code: 'BCDF-GHJK' });
  });

  it('approving hands the terminal a session of its own, not the browser one', async () => {
    const started = await startDevice(held.store, { now: now(), origin: 'https://oh.feega.app' });

    expect(await approve(started.user_code)).toEqual({ approved: true });
    expect(await pollDevice(held.store, { deviceCode: started.device_code, secret: SECRET, now: now() })).toMatchObject({ status: 'approved', session: { access_token: 'cli-access', refresh_token: 'cli-refresh' } });
  });

  it('a wrong code fails with 400 and approves nothing', async () => {
    const result = await approve('BBBB-BBBB');

    expect(result.status).toBe(400);
  });

  it('refuses without a signed-in user', async () => {
    const started = await startDevice(held.store, { now: now(), origin: 'https://oh.feega.app' });

    expect((await approve(started.user_code, signedOut)).status).toBe(401);
    expect(await pollDevice(held.store, { deviceCode: started.device_code, secret: SECRET, now: now() })).toEqual({ status: 'pending' });
  });
});
