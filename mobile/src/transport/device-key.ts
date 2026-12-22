import { ed25519 } from '@noble/curves/ed25519.js';
import { b64url, fromB64url } from '../seal/seal';

export type SecretStore = {
  get: (key: string) => Promise<string | null>;
  set: (key: string, value: string) => Promise<void>;
  remove: (key: string) => Promise<void>;
};

export type DeviceKey = { publicKey: string; sign: (text: string) => string };

const KEY_PREFIX = 'feega.device-key.';
const encoder = new TextEncoder();

const slot = (hostId: string) => `${KEY_PREFIX}${hostId}`;

const keyOf = (secret: Uint8Array): DeviceKey => ({
  publicKey: b64url(ed25519.getPublicKey(secret)),
  sign: (text) => b64url(ed25519.sign(encoder.encode(text), secret))
});

export async function loadDeviceKey(store: SecretStore, hostId: string): Promise<DeviceKey> {
  const kept = fromB64url((await store.get(slot(hostId))) ?? '');
  if (kept?.length) {
    return keyOf(kept);
  }

  const { secretKey } = ed25519.keygen();
  await store.set(slot(hostId), b64url(secretKey));

  return keyOf(secretKey);
}

export const forgetDeviceKey = (store: SecretStore, hostId: string): Promise<void> => store.remove(slot(hostId));
