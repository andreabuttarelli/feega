import { chacha20poly1305 } from '@noble/ciphers/chacha.js';
import { randomBytes } from '@noble/ciphers/utils.js';
import { ed25519, x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import type { SealCrypto } from './crypto-port';

export const sealCrypto: SealCrypto = {
  randomBytes,
  sha256,
  hkdfSha256: (secret, salt, info, length) => hkdf(sha256, secret, salt, info, length),
  x25519Secret: () => x25519.utils.randomSecretKey(),
  x25519Public: (secret) => x25519.getPublicKey(secret),
  x25519Shared: (secret, peer) => x25519.getSharedSecret(secret, peer),
  ed25519Secret: () => ed25519.utils.randomSecretKey(),
  ed25519Public: (secret) => ed25519.getPublicKey(secret),
  ed25519Sign: (secret, message) => ed25519.sign(message, secret),
  ed25519Verify: (publicKey, signature, message) => {
    try {
      return ed25519.verify(signature, message, publicKey);
    } catch {
      return false;
    }
  },
  aeadSeal: (key, nonce, aad, plain) => chacha20poly1305(key, nonce, aad).encrypt(plain),
  aeadOpen: (key, nonce, aad, sealed) => {
    try {
      return chacha20poly1305(key, nonce, aad).decrypt(sealed);
    } catch {
      return null;
    }
  }
};
