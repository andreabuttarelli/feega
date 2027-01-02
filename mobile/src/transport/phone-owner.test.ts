import { describe, expect, it } from 'vitest';
import type { SecretStore } from './device-key';
import { phoneOwner, visitProof } from './phone-owner';

const memory = (): SecretStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();

  return { data, get: async (key) => data.get(key) ?? null, set: async (key, value) => void data.set(key, value), remove: async (key) => void data.delete(key) };
};

const NAME = 'iPhone';

describe('the owner seat of a phone that scanned a QR', () => {
  it('enrolls with the code and keeps the device id the computer gives', async () => {
    const store = memory();
    const owner = await phoneOwner(store, 'host1', { token: 'tok' }, NAME);

    expect(owner.device).toMatchObject({ kind: 'enroll', token: 'tok', name: NAME });

    owner.claimed('dev-1');
    const next = await phoneOwner(store, 'host1', null, NAME);

    expect(next.device).toMatchObject({ kind: 'prove', deviceId: 'dev-1', hostId: 'host1' });
  });

  it('proves with the kept key and does not enroll again', async () => {
    const store = memory();
    (await phoneOwner(store, 'host1', { token: 'tok' }, NAME)).claimed('dev-1');
    const owner = await phoneOwner(store, 'host1', null, NAME);

    expect(owner.device?.kind).toBe('prove');
  });

  it('asks to join by account on a computer it never scanned', async () => {
    expect((await phoneOwner(memory(), 'host1', null, NAME)).device).toMatchObject({ kind: 'join', name: NAME });
  });

  it('keeps the devices of two computers apart', async () => {
    const store = memory();
    (await phoneOwner(store, 'host1', { token: 'tok' }, NAME)).claimed('dev-1');

    expect((await phoneOwner(store, 'host2', null, NAME)).device?.kind).toBe('join');
  });

  it('forgets the device when the computer removed this phone', async () => {
    const store = memory();
    const owner = await phoneOwner(store, 'host1', { token: 'tok' }, NAME);
    owner.claimed('dev-1');
    await phoneOwner(store, 'host1', null, NAME).then((next) => next.forget());

    expect((await phoneOwner(store, 'host1', null, NAME)).device?.kind).toBe('join');
  });
});

describe('saying which phone opens the editor', () => {
  it('says nothing for a computer it never joined', async () => {
    expect(await visitProof(memory(), 'abcdefghij', 5)).toBeUndefined();
  });

  it('still names itself after the person removed the computer in the app', async () => {
    const store = memory();
    const owner = await phoneOwner(store, 'abcdefghij', null, 'iPhone');
    owner.claimed('d1');
    await owner.forget();

    expect(await visitProof(store, 'abcdefghij', 5)).toMatch(/^d1\.5\./);
  });
});
