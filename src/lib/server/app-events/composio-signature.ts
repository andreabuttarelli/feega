import { createHmac, timingSafeEqual } from 'node:crypto';

export enum Verdict {
  Accepted = 'accepted',
  Unsigned = 'unsigned',
  Forged = 'forged',
  Stale = 'stale'
}

export const ID_HEADER = 'webhook-id';
export const TIMESTAMP_HEADER = 'webhook-timestamp';
export const SIGNATURE_HEADER = 'webhook-signature';
export const TOLERANCE_S = 300;

const MS_PER_SECOND = 1000;
const VERSION_PREFIX = 'v1,';

export type CheckEvent = { secret: string; headers: Headers; body: string; now: number };

export const signComposio = (secret: string, id: string, timestamp: string, body: string): string => `${VERSION_PREFIX}${createHmac('sha256', secret).update(`${id}.${timestamp}.${body}`).digest('base64')}`;

function matches(expected: string, given: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(given);

  return a.length === b.length && timingSafeEqual(a, b);
}

export function checkComposio({ secret, headers, body, now }: CheckEvent): Verdict {
  const id = headers.get(ID_HEADER);
  const stamp = headers.get(TIMESTAMP_HEADER);
  const signature = headers.get(SIGNATURE_HEADER);
  if (!id || !stamp || !signature) {
    return Verdict.Unsigned;
  }
  if (!/^\d+$/.test(stamp) || !matches(signComposio(secret, id, stamp, body), signature)) {
    return Verdict.Forged;
  }

  return Math.abs(now / MS_PER_SECOND - Number(stamp)) > TOLERANCE_S ? Verdict.Stale : Verdict.Accepted;
}
