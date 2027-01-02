import { createPublicKey, randomBytes, verify } from 'node:crypto';
import { fromB64url } from '../../../../packages/share-protocol/src/host-proof';

export const CHALLENGE_TTL_MS = 30_000;
const CHALLENGE_BYTES = 32;
const PROOF_DOMAIN = 'feega-phone-v1';
const ALGORITHM = 'Ed25519';
const encoder = new TextEncoder();

export const proofText = (hostId: string, deviceId: string, challenge: string): string => `${PROOF_DOMAIN}\n${hostId}\n${deviceId}\n${challenge}`;

export async function proofValid(publicKey: string, signature: string, text: string): Promise<boolean> {
  const raw = fromB64url(publicKey);
  const sig = fromB64url(signature);
  if (!raw || !sig) {
    return false;
  }

  try {
    const key = await crypto.subtle.importKey('raw', raw, ALGORITHM, false, ['verify']);

    return await crypto.subtle.verify(ALGORITHM, key, sig, encoder.encode(text));
  } catch {
    return false;
  }
}

export function signedBy(publicKey: string, signature: string, text: string): boolean {
  try {
    const key = createPublicKey({ key: { kty: 'OKP', crv: ALGORITHM, x: publicKey }, format: 'jwk' });

    return verify(null, Buffer.from(text), key, Buffer.from(signature, 'base64url'));
  } catch {
    return false;
  }
}

export type ChallengePorts = { now: () => number; random: () => string };

export const realChallengePorts: ChallengePorts = { now: Date.now, random: () => randomBytes(CHALLENGE_BYTES).toString('base64url') };

export class Challenges {
  private open = new Map<string, { device: string; expires: number }>();

  constructor(private ports: ChallengePorts = realChallengePorts) {}

  issue(deviceId: string): string {
    const challenge = this.ports.random();
    this.open.set(challenge, { device: deviceId, expires: this.ports.now() + CHALLENGE_TTL_MS });
    this.forgetExpired();

    return challenge;
  }

  consume(deviceId: string, challenge: string): boolean {
    const held = this.open.get(challenge);
    this.open.delete(challenge);

    return held !== undefined && held.device === deviceId && this.ports.now() <= held.expires;
  }

  private forgetExpired(): void {
    const now = this.ports.now();
    this.open.forEach((held, challenge) => held.expires < now && this.open.delete(challenge));
  }
}
