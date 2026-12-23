export type SealCrypto = {
  randomBytes: (count: number) => Uint8Array;
  sha256: (data: Uint8Array) => Uint8Array;
  hkdfSha256: (secret: Uint8Array, salt: Uint8Array, info: Uint8Array, length: number) => Uint8Array;
  x25519Secret: () => Uint8Array;
  x25519Public: (secret: Uint8Array) => Uint8Array;
  x25519Shared: (secret: Uint8Array, peer: Uint8Array) => Uint8Array;
  ed25519Secret: () => Uint8Array;
  ed25519Public: (secret: Uint8Array) => Uint8Array;
  ed25519Sign: (secret: Uint8Array, message: Uint8Array) => Uint8Array;
  ed25519Verify: (publicKey: Uint8Array, signature: Uint8Array, message: Uint8Array) => boolean;
  aeadSeal: (key: Uint8Array, nonce: Uint8Array, aad: Uint8Array, plain: Uint8Array) => Uint8Array;
  aeadOpen: (key: Uint8Array, nonce: Uint8Array, aad: Uint8Array, sealed: Uint8Array) => Uint8Array | null;
};
