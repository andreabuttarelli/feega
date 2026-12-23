import { requireNativeModule } from 'expo';

type Bytes = Uint8Array | ArrayBuffer;

export type FeegaSeal = {
  randomBytes: (count: number) => Bytes;
  sha256: (data: Uint8Array) => Bytes;
  hkdfSha256: (secret: Uint8Array, salt: Uint8Array, info: Uint8Array, length: number) => Bytes;
  x25519Secret: () => Bytes;
  x25519Public: (secret: Uint8Array) => Bytes;
  x25519Shared: (secret: Uint8Array, peer: Uint8Array) => Bytes;
  ed25519Secret: () => Bytes;
  ed25519Public: (secret: Uint8Array) => Bytes;
  ed25519Sign: (secret: Uint8Array, message: Uint8Array) => Bytes;
  ed25519Verify: (publicKey: Uint8Array, signature: Uint8Array, message: Uint8Array) => boolean;
  aeadSeal: (key: Uint8Array, nonce: Uint8Array, aad: Uint8Array, plain: Uint8Array) => Bytes;
  aeadOpen: (key: Uint8Array, nonce: Uint8Array, aad: Uint8Array, sealed: Uint8Array) => Bytes | null;
};

export const feegaSeal = requireNativeModule<FeegaSeal>('FeegaSeal');
