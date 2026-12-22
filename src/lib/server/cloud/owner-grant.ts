import { env } from '$env/dynamic/private';

export const OWNER_GRANT_TTL_S = 60;

const MS_PER_SECOND = 1000;
const SEPARATOR = '.';
const PARTS = 2;
const GRANT_ID_BYTES = 16;
const encoder = new TextEncoder();

export type OwnerGrantFacts = { hostId: string; userId: string };

export type OwnerGrant = OwnerGrantFacts & { grantId: string };

export const ownerGrantSecret = (): string | null => env.OWNER_GRANT_SECRET || null;

const toBase64Url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> | null {
  try {
    const padded = text.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(text.length / 4) * 4, '=');

    return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

const hmacKey = (secret: string, usage: KeyUsage) => crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [usage]);

export async function mintOwnerGrant(secret: string, { hostId, userId }: OwnerGrantFacts, nowMs: number): Promise<string> {
  const grantId = toBase64Url(crypto.getRandomValues(new Uint8Array(GRANT_ID_BYTES)));
  const payload = toBase64Url(encoder.encode(JSON.stringify({ h: hostId, u: userId, i: grantId, e: Math.floor(nowMs / MS_PER_SECOND) + OWNER_GRANT_TTL_S })));
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(secret, 'sign'), encoder.encode(payload)));

  return `${payload}${SEPARATOR}${toBase64Url(mac)}`;
}

function factsOf(payload: string): { h: unknown; u: unknown; i: unknown; e: unknown } | null {
  const bytes = fromBase64Url(payload);
  try {
    const value = bytes && JSON.parse(new TextDecoder().decode(bytes));

    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

export async function readOwnerGrant(secret: string, token: string, nowMs: number): Promise<OwnerGrant | null> {
  const parts = token.split(SEPARATOR);
  const signature = parts.length === PARTS && secret !== '' ? fromBase64Url(parts[1]) : null;
  if (!signature || !(await crypto.subtle.verify('HMAC', await hmacKey(secret, 'verify'), signature, encoder.encode(parts[0])))) {
    return null;
  }

  const facts = factsOf(parts[0]);
  const valid = facts && typeof facts.h === 'string' && typeof facts.u === 'string' && typeof facts.i === 'string' && typeof facts.e === 'number' && facts.e * MS_PER_SECOND > nowMs;

  return valid ? { hostId: facts.h as string, userId: facts.u as string, grantId: facts.i as string } : null;
}
