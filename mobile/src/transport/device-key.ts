import { b64url, fromB64url } from '../seal/seal';
import { sealCrypto } from '../seal/seal-crypto';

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
  publicKey: b64url(sealCrypto.ed25519Public(secret)),
  sign: (text) => b64url(sealCrypto.ed25519Sign(secret, encoder.encode(text)))
});

export async function loadDeviceKey(store: SecretStore, hostId: string): Promise<DeviceKey> {
  const kept = fromB64url((await store.get(slot(hostId))) ?? '');
  if (kept?.length) {
    return keyOf(kept);
  }

  const secret = sealCrypto.ed25519Secret();
  await store.set(slot(hostId), b64url(secret));

  return keyOf(secret);
}

export const forgetDeviceKey = (store: SecretStore, hostId: string): Promise<void> => store.remove(slot(hostId));
