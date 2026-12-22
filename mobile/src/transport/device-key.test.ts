import { ed25519 } from '@noble/curves/ed25519.js';
import { describe, expect, it } from 'vitest';
import { fromB64url } from '../seal/seal';
import { forgetDeviceKey, loadDeviceKey, type SecretStore } from './device-key';

const memory = (): SecretStore & { rows: Map<string, string> } => {
  const rows = new Map<string, string>();

  return { rows, get: async (key) => rows.get(key) ?? null, set: async (key, value) => void rows.set(key, value), remove: async (key) => void rows.delete(key) };
};

describe('the device key', () => {
  it('is made once per computer and the same one comes back after a restart', async () => {
    const store = memory();
    const first = await loadDeviceKey(store, 'host1');
    const second = await loadDeviceKey(store, 'host1');

    expect(second.publicKey).toBe(first.publicKey);
  });

  it('is a different key for another computer', async () => {
    const store = memory();

    expect((await loadDeviceKey(store, 'host1')).publicKey).not.toBe((await loadDeviceKey(store, 'host2')).publicKey);
  });

  it('signs text that the public key verifies, and only that text', async () => {
    const key = await loadDeviceKey(memory(), 'host1');
    const signature = fromB64url(key.sign('challenge'))!;
    const pub = fromB64url(key.publicKey)!;

    expect(ed25519.verify(signature, new TextEncoder().encode('challenge'), pub)).toBe(true);
    expect(ed25519.verify(signature, new TextEncoder().encode('other'), pub)).toBe(false);
  });

  it('keeps the private key in the secret store and never in the public key', async () => {
    const store = memory();
    const key = await loadDeviceKey(store, 'host1');

    expect([...store.rows.values()].some((value) => value === key.publicKey)).toBe(false);
    expect(store.rows.size).toBe(1);
  });

  it('is gone once forgotten, and a new one is made after', async () => {
    const store = memory();
    const first = await loadDeviceKey(store, 'host1');
    await forgetDeviceKey(store, 'host1');

    expect(store.rows.size).toBe(0);
    expect((await loadDeviceKey(store, 'host1')).publicKey).not.toBe(first.publicKey);
  });
});
