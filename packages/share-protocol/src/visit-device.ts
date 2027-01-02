export const DEVICE_CLAIM_MAX_CHARS = 256;
export const VISIT_PROOF_MAX_AGE_MS = 15 * 60_000;
export const VISIT_PROOF_SKEW_MS = 5 * 60_000;

const DOMAIN = 'feega-visit-v1';
const SEPARATOR = '.';
const PARTS = 3;

export type VisitProof = { deviceId: string; stamp: number; signature: string };

export const isDeviceClaim = (value: unknown): value is string => typeof value === 'string' && value.length <= DEVICE_CLAIM_MAX_CHARS;

export const visitText = (hostId: string, deviceId: string, stamp: number): string => `${DOMAIN}\n${hostId}\n${deviceId}\n${stamp}`;

export const visitClaim = ({ deviceId, stamp, signature }: VisitProof): string => [deviceId, stamp, signature].join(SEPARATOR);

export function visitProofOf(claim: string): VisitProof | null {
  const parts = claim.split(SEPARATOR);
  const [deviceId, stamp, signature] = parts;
  if (parts.length !== PARTS || !deviceId || !signature || !Number.isSafeInteger(Number(stamp))) {
    return null;
  }

  return { deviceId, stamp: Number(stamp), signature };
}

export const isFreshVisit = (stamp: number, nowMs: number): boolean => nowMs - stamp <= VISIT_PROOF_MAX_AGE_MS && stamp - nowMs <= VISIT_PROOF_SKEW_MS;
