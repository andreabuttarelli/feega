import { MAX_VARS } from '$lib/cloud-env/vars';
import { readCode, signCode, type Scheme } from '$lib/server/signed-code';

const MINUTE_MS = 60_000;

export const SEND_TTL_MS = 10 * MINUTE_MS;

const SCHEME: Scheme = { prefix: 'fks_', domain: 'feega-keys-send:', ttlMs: SEND_TTL_MS };

export type SendClaims = { project: string; names: string[] };

const NAME = /^[A-Z_][A-Z0-9_]*$/;

export const isNames = (value: unknown): value is string[] => Array.isArray(value) && value.length <= MAX_VARS && value.every((name) => typeof name === 'string' && NAME.test(name));

export const mintSend = (claims: SendClaims, secret: string, nowMs: number): Promise<string> => signCode(SCHEME, claims, secret, nowMs);

export async function readSend(code: string, secret: string, nowMs: number): Promise<SendClaims | null> {
  const claims = await readCode(SCHEME, code, secret, nowMs);

  return claims && typeof claims.project === 'string' && isNames(claims.names) ? { project: claims.project, names: claims.names } : null;
}
