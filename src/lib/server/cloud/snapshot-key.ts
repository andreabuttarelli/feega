import { createHmac, timingSafeEqual } from 'node:crypto';

export const SNAPSHOT_KEY_TTL_S = 600;

const MS_PER_SECOND = 1000;
const KEY_PREFIX = /^k\/([0-9]+-[0-9a-f]+)\/(.*)$/;

const macOf = (sid: string, expires: number, secret: string) => createHmac('sha256', secret).update(`snapshot:${sid}:${expires}`).digest('hex');

export function snapshotKeyFor(sid: string, secret: string, now: Date): string {
  const expires = Math.floor(now.getTime() / MS_PER_SECOND) + SNAPSHOT_KEY_TTL_S;

  return `${expires}-${macOf(sid, expires, secret)}`;
}

export function snapshotKeyValid(sid: string, key: string, secret: string, now: Date): boolean {
  const [expiry, mac] = key.split('-');
  const expires = Number(expiry);
  if (!mac || !Number.isInteger(expires) || expires * MS_PER_SECOND <= now.getTime()) {
    return false;
  }

  const expected = Buffer.from(macOf(sid, expires, secret));
  const given = Buffer.from(mac);

  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function keyedPath(requested: string): { key: string | null; file: string } {
  const match = requested.match(KEY_PREFIX);

  return match ? { key: match[1], file: match[2] } : { key: null, file: requested };
}
