import { describe, expect, it } from 'vitest';
import { ApproveResult, DEVICE_TTL_SECONDS, USER_CODE_PATTERN, approveDevice, pollDevice, startDevice, type DeviceStore } from './cli-device';
import { memoryDeviceStore } from './testing/memory-device-store';

const SECRET = 'relay-secret';
const NOW = 1_000_000;
const SESSION = { access_token: 'access-secret', refresh_token: 'refresh-secret', expires_at: 99 };

const start = (store: DeviceStore, now = NOW) => startDevice(store, { now, origin: 'https://oh.feega.app' });

describe('device sign-in', () => {
  it('starts with a short user code and a verification link that carries it', async () => {
    const started = await start(memoryDeviceStore());

    expect(started.user_code).toMatch(USER_CODE_PATTERN);
    expect(started.verification_url).toBe(`https://oh.feega.app/cli/device?code=${started.user_code}`);
    expect(started.expires_in).toBe(DEVICE_TTL_SECONDS);
  });

  it('keeps only a hash of the device code', async () => {
    const store = memoryDeviceStore();

    const started = await start(store);

    expect(JSON.stringify(store.rows)).not.toContain(started.device_code);
  });

  it('is pending until approved, then hands the session to the device that asked, once', async () => {
    const store = memoryDeviceStore();
    const started = await start(store);
    const poll = () => pollDevice(store, { deviceCode: started.device_code, secret: SECRET, now: NOW + 5 });

    expect(await poll()).toEqual({ status: 'pending' });
    expect(await approveDevice(store, { userCode: started.user_code, session: SESSION, secret: SECRET, now: NOW + 6 })).toBe(ApproveResult.Approved);
    expect(await poll()).toEqual({ status: 'approved', session: SESSION });
    expect(await poll()).toEqual({ status: 'invalid' });
  });

  it('does not keep readable tokens in the store', async () => {
    const store = memoryDeviceStore();
    const started = await start(store);

    await approveDevice(store, { userCode: started.user_code, session: SESSION, secret: SECRET, now: NOW });

    expect(JSON.stringify(store.rows)).not.toContain('access-secret');
    expect(JSON.stringify(store.rows)).not.toContain('refresh-secret');
  });

  it('accepts the code typed in lower case and without the dash', async () => {
    const store = memoryDeviceStore();
    const started = await start(store);

    const typed = started.user_code.replace('-', '').toLowerCase();

    expect(await approveDevice(store, { userCode: typed, session: SESSION, secret: SECRET, now: NOW })).toBe(ApproveResult.Approved);
  });

  it('refuses an unknown code and an expired one', async () => {
    const store = memoryDeviceStore();
    const started = await start(store);

    expect(await approveDevice(store, { userCode: 'BBBB-BBBB', session: SESSION, secret: SECRET, now: NOW })).toBe(ApproveResult.Unknown);
    expect(await approveDevice(store, { userCode: started.user_code, session: SESSION, secret: SECRET, now: NOW + DEVICE_TTL_SECONDS + 1 })).toBe(ApproveResult.Expired);
    expect(await pollDevice(store, { deviceCode: started.device_code, secret: SECRET, now: NOW + DEVICE_TTL_SECONDS + 1 })).toEqual({ status: 'expired' });
  });

  it('a stolen user code alone cannot fetch the session', async () => {
    const store = memoryDeviceStore();
    const started = await start(store);
    await approveDevice(store, { userCode: started.user_code, session: SESSION, secret: SECRET, now: NOW });

    expect(await pollDevice(store, { deviceCode: started.user_code, secret: SECRET, now: NOW })).toEqual({ status: 'invalid' });
  });
});
