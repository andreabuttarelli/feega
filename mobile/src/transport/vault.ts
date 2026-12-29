import { b64url, fromB64url } from '../seal/seal';
import { sealCrypto } from '../seal/seal-crypto';
import type { Shelf } from './offline';

export type Files = {
  read: (name: string) => Promise<Uint8Array | null>;
  write: (name: string, bytes: Uint8Array) => Promise<void>;
  remove: (name: string) => Promise<void>;
  clear: () => Promise<void>;
};

type Secrets = { get: (key: string) => Promise<string | null>; set: (key: string, value: string) => Promise<void> };

const KEY_SLOT = 'feega.chats.key';
const KEY_BYTES = 32;
const NONCE_BYTES = 12;
const NO_AAD = new Uint8Array(0);

const made = new WeakMap<Secrets, Promise<Uint8Array>>();

async function loadKey(secrets: Secrets): Promise<Uint8Array> {
  const held = fromB64url((await secrets.get(KEY_SLOT)) ?? '');
  if (held?.length === KEY_BYTES) {
    return held;
  }

  const key = sealCrypto.randomBytes(KEY_BYTES);
  await secrets.set(KEY_SLOT, b64url(key));

  return key;
}

const keyOf = (secrets: Secrets): Promise<Uint8Array> => {
  const known = made.get(secrets) ?? loadKey(secrets);
  made.set(secrets, known);

  return known;
};

export function sealedShelf(files: Files, secrets: Secrets): Shelf {
  return {
    load: async (name) => {
      const sealed = await files.read(name);
      if (!sealed) {
        return null;
      }

      const plain = sealCrypto.aeadOpen(await keyOf(secrets), sealed.subarray(0, NONCE_BYTES), NO_AAD, sealed.subarray(NONCE_BYTES));

      return plain && new TextDecoder().decode(plain);
    },
    save: async (name, text) => {
      const nonce = sealCrypto.randomBytes(NONCE_BYTES);
      const body = sealCrypto.aeadSeal(await keyOf(secrets), nonce, NO_AAD, new TextEncoder().encode(text));
      const sealed = new Uint8Array(NONCE_BYTES + body.length);
      sealed.set(nonce);
      sealed.set(body, NONCE_BYTES);
      await files.write(name, sealed);

      return sealed.length;
    },
    remove: files.remove,
    clear: files.clear
  };
}
