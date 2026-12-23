import { describe, expect, it } from 'vitest';
import vectors from '../../../mobile/modules/feega-seal/vectors.json';
import { aeadVectors, fromHex, hkdfVectors, sha256Vectors, x25519Vectors } from '../../../mobile/src/seal/vector-suite';
import { b64url, signText, verifyText } from './host-proof';
import { hostPrimitives } from './seal-primitives';

const PKCS8_ED25519_PREFIX = '302e020100300506032b657004220420';
const TEXT_VECTORS = vectors.ed25519.filter((vector) => /^(|72)$/.test(vector.message));

describe('the host primitives of protocol 2', () => {
  [...aeadVectors(hostPrimitives), ...x25519Vectors(hostPrimitives), ...hkdfVectors(hostPrimitives), ...sha256Vectors(hostPrimitives)].forEach((check) => it(check.name, () => expect(check.ok).toBe(true)));
});

describe('the host Ed25519 signature that proves who it is', () => {
  TEXT_VECTORS.forEach((vector, index) => {
    const text = new TextDecoder().decode(fromHex(vector.message));
    const privateKey = b64url(fromHex(PKCS8_ED25519_PREFIX + vector.secret));
    const publicKey = b64url(fromHex(vector.public));
    const signature = b64url(fromHex(vector.signature));

    it(`RFC 8032 7.1 test ${index + 1} signs the same signature`, async () => expect(await signText(privateKey, text)).toBe(signature));
    it(`RFC 8032 7.1 test ${index + 1} verifies, and refuses other text`, async () => {
      expect(await verifyText(publicKey, signature, text)).toBe(true);
      expect(await verifyText(publicKey, signature, `${text}x`)).toBe(false);
    });
  });
});
