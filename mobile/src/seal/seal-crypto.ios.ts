import { feegaSeal } from '../../modules/feega-seal';
import type { SealCrypto } from './crypto-port';

type Bytes = Uint8Array | ArrayBuffer;

const bytes = (value: Bytes): Uint8Array => new Uint8Array(value);

export const sealCrypto: SealCrypto = {
  randomBytes: (count) => bytes(feegaSeal.randomBytes(count)),
  sha256: (data) => bytes(feegaSeal.sha256(data)),
  hkdfSha256: (secret, salt, info, length) => bytes(feegaSeal.hkdfSha256(secret, salt, info, length)),
  x25519Secret: () => bytes(feegaSeal.x25519Secret()),
  x25519Public: (secret) => bytes(feegaSeal.x25519Public(secret)),
  x25519Shared: (secret, peer) => bytes(feegaSeal.x25519Shared(secret, peer)),
  ed25519Secret: () => bytes(feegaSeal.ed25519Secret()),
  ed25519Public: (secret) => bytes(feegaSeal.ed25519Public(secret)),
  ed25519Sign: (secret, message) => bytes(feegaSeal.ed25519Sign(secret, message)),
  ed25519Verify: (publicKey, signature, message) => feegaSeal.ed25519Verify(publicKey, signature, message),
  aeadSeal: (key, nonce, aad, plain) => bytes(feegaSeal.aeadSeal(key, nonce, aad, plain)),
  aeadOpen: (key, nonce, aad, sealed) => {
    const plain = feegaSeal.aeadOpen(key, nonce, aad, sealed);

    return plain ? bytes(plain) : null;
  }
};
