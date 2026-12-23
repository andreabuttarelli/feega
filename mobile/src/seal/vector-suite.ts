import vectors from '../../modules/feega-seal/vectors.json';
import type { SealCrypto } from './crypto-port';

export type Check = { name: string; ok: boolean };

type Needs<Keys extends keyof SealCrypto> = Pick<SealCrypto, Keys>;

const SAMPLE_BYTES = 32;

export const fromHex = (hex: string): Uint8Array => Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16));

export const toHex = (bytes: Uint8Array): string => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

const same = (a: Uint8Array | null, b: Uint8Array): boolean => a !== null && toHex(a) === toHex(b);

const attempt = (run: () => boolean): boolean => {
  try {
    return run();
  } catch {
    return false;
  }
};

const flipped = (bytes: Uint8Array): Uint8Array => Uint8Array.from(bytes, (byte, index) => (index === 0 ? byte ^ 1 : byte));

export function aeadVectors(crypto: Needs<'aeadSeal' | 'aeadOpen'>): Check[] {
  const { key, nonce, aad, plaintext, ciphertext, tag } = vectors.aead;
  const sealed = fromHex(ciphertext + tag);
  const view = new Uint8Array(sealed.length + 2);
  view.set(sealed, 1);

  return [
    { name: 'RFC 8439 2.8.2 seals the example', ok: attempt(() => same(crypto.aeadSeal(fromHex(key), fromHex(nonce), fromHex(aad), fromHex(plaintext)), sealed)) },
    { name: 'RFC 8439 2.8.2 opens the example', ok: attempt(() => same(crypto.aeadOpen(fromHex(key), fromHex(nonce), fromHex(aad), sealed), fromHex(plaintext))) },
    { name: 'RFC 8439 2.8.2 opens the example from a view into a larger buffer', ok: attempt(() => same(crypto.aeadOpen(fromHex(key), fromHex(nonce), fromHex(aad), view.subarray(1, 1 + sealed.length)), fromHex(plaintext))) },
    { name: 'RFC 8439 refuses a changed tag', ok: attempt(() => crypto.aeadOpen(fromHex(key), fromHex(nonce), fromHex(aad), Uint8Array.from(sealed, (byte, index) => (index === sealed.length - 1 ? byte ^ 1 : byte))) === null) },
    { name: 'RFC 8439 refuses a changed ciphertext', ok: attempt(() => crypto.aeadOpen(fromHex(key), fromHex(nonce), fromHex(aad), flipped(sealed)) === null) },
    { name: 'RFC 8439 refuses other associated data', ok: attempt(() => crypto.aeadOpen(fromHex(key), fromHex(nonce), flipped(fromHex(aad)), sealed) === null) },
    { name: 'RFC 8439 refuses another nonce', ok: attempt(() => crypto.aeadOpen(fromHex(key), flipped(fromHex(nonce)), fromHex(aad), sealed) === null) },
    { name: 'RFC 8439 refuses something shorter than a tag', ok: attempt(() => crypto.aeadOpen(fromHex(key), fromHex(nonce), fromHex(aad), sealed.slice(0, 15)) === null) }
  ];
}

export function x25519Vectors(crypto: Needs<'x25519Public' | 'x25519Shared'>): Check[] {
  const { alicePrivate, alicePublic, bobPrivate, bobPublic, shared } = vectors.exchange;

  return [
    ...vectors.x25519.map((vector, index) => ({ name: `RFC 7748 5.2 X25519 vector ${index + 1}`, ok: attempt(() => same(crypto.x25519Shared(fromHex(vector.scalar), fromHex(vector.u)), fromHex(vector.out))) })),
    { name: 'RFC 7748 6.1 Alice public key', ok: attempt(() => same(crypto.x25519Public(fromHex(alicePrivate)), fromHex(alicePublic))) },
    { name: 'RFC 7748 6.1 Bob public key', ok: attempt(() => same(crypto.x25519Public(fromHex(bobPrivate)), fromHex(bobPublic))) },
    { name: 'RFC 7748 6.1 Alice shared secret', ok: attempt(() => same(crypto.x25519Shared(fromHex(alicePrivate), fromHex(bobPublic)), fromHex(shared))) },
    { name: 'RFC 7748 6.1 Bob shared secret', ok: attempt(() => same(crypto.x25519Shared(fromHex(bobPrivate), fromHex(alicePublic)), fromHex(shared))) }
  ];
}

export function ed25519Vectors(crypto: Needs<'ed25519Public' | 'ed25519Sign' | 'ed25519Verify'>): Check[] {
  return vectors.ed25519.flatMap((vector, index) => {
    const name = `RFC 8032 7.1 test ${index + 1}`;
    const message = fromHex(vector.message);
    const signature = fromHex(vector.signature);
    const publicKey = fromHex(vector.public);
    const other = Uint8Array.from([...message, 0]);

    return [
      { name: `${name} public key`, ok: attempt(() => same(crypto.ed25519Public(fromHex(vector.secret)), publicKey)) },
      { name: `${name} signs what its public key verifies`, ok: attempt(() => crypto.ed25519Verify(publicKey, crypto.ed25519Sign(fromHex(vector.secret), message), message)) },
      { name: `${name} verifies`, ok: attempt(() => crypto.ed25519Verify(publicKey, signature, message)) },
      { name: `${name} refuses another message`, ok: attempt(() => !crypto.ed25519Verify(publicKey, signature, other)) },
      { name: `${name} refuses a changed signature`, ok: attempt(() => !crypto.ed25519Verify(publicKey, flipped(signature), message)) },
      { name: `${name} refuses another key`, ok: attempt(() => !crypto.ed25519Verify(fromHex(vectors.ed25519[(index + 1) % vectors.ed25519.length].public), signature, message)) }
    ];
  });
}

export function hkdfVectors(crypto: Needs<'hkdfSha256'>): Check[] {
  return vectors.hkdf.map((vector, index) => ({
    name: `RFC 5869 A.${index + 1} HKDF-SHA256`,
    ok: attempt(() => same(crypto.hkdfSha256(fromHex(vector.ikm), fromHex(vector.salt), fromHex(vector.info), vector.length), fromHex(vector.okm)))
  }));
}

export function sha256Vectors(crypto: Needs<'sha256'>): Check[] {
  return vectors.sha256.map((vector, index) => ({ name: `FIPS 180-4 SHA-256 vector ${index + 1}`, ok: attempt(() => same(crypto.sha256(fromHex(vector.message)), fromHex(vector.digest))) }));
}

export function randomVectors(crypto: Needs<'randomBytes' | 'x25519Secret' | 'ed25519Secret'>): Check[] {
  return [
    { name: 'random bytes have the length asked', ok: attempt(() => crypto.randomBytes(SAMPLE_BYTES).length === SAMPLE_BYTES) },
    { name: 'random bytes differ each time', ok: attempt(() => toHex(crypto.randomBytes(SAMPLE_BYTES)) !== toHex(crypto.randomBytes(SAMPLE_BYTES))) },
    { name: 'a new X25519 secret differs each time', ok: attempt(() => toHex(crypto.x25519Secret()) !== toHex(crypto.x25519Secret())) },
    { name: 'a new Ed25519 secret differs each time', ok: attempt(() => toHex(crypto.ed25519Secret()) !== toHex(crypto.ed25519Secret())) }
  ];
}

export const allVectors = (crypto: SealCrypto): Check[] => [
  ...aeadVectors(crypto),
  ...x25519Vectors(crypto),
  ...ed25519Vectors(crypto),
  ...hkdfVectors(crypto),
  ...sha256Vectors(crypto),
  ...randomVectors(crypto)
];
