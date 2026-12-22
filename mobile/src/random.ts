import * as Crypto from 'expo-crypto';

if (typeof globalThis.crypto?.getRandomValues !== 'function') {
  Object.defineProperty(globalThis, 'crypto', { value: { ...(globalThis.crypto ?? {}), getRandomValues: Crypto.getRandomValues }, configurable: true });
}
