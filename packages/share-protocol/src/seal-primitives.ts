import { chacha20poly1305 } from '@noble/ciphers/chacha.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';

export const hostPrimitives = {
  sha256,
  hkdfSha256: (secret: Uint8Array, salt: Uint8Array, info: Uint8Array, length: number): Uint8Array => hkdf(sha256, secret, salt, info, length),
  x25519Secret: (): Uint8Array => x25519.utils.randomSecretKey(),
  x25519Public: (secret: Uint8Array): Uint8Array => x25519.getPublicKey(secret),
  x25519Shared: (secret: Uint8Array, peer: Uint8Array): Uint8Array => x25519.getSharedSecret(secret, peer),
  aeadSeal: (key: Uint8Array, nonce: Uint8Array, aad: Uint8Array, plain: Uint8Array): Uint8Array => chacha20poly1305(key, nonce, aad).encrypt(plain),
  aeadOpen: (key: Uint8Array, nonce: Uint8Array, aad: Uint8Array, sealed: Uint8Array): Uint8Array | null => {
    try {
      return chacha20poly1305(key, nonce, aad).decrypt(sealed);
    } catch {
      return null;
    }
  }
};
