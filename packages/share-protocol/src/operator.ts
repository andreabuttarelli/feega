import { AUTH_PATH, HOST_PATH } from './visitor';
import { Audience, signToken } from './token';

export enum Mint {
  Host = 'host',
  Client = 'client'
}

export const OPERATOR_KEY_ENV = 'FEEGA_RELAY_SIGNING_KEY';
export const OPERATOR_ORG = 'self-hosted';
export const HOST_TOKEN_TTL_S = 600;
export const CLIENT_TOKEN_TTL_S = 24 * 3600;

const MS = 1000;
const SECURE: Record<string, string> = { 'wss:': 'https:', 'ws:': 'http:' };

export type MintInput = {
  key: string;
  kind: Mint;
  sid: string;
  role?: 'editor' | 'viewer';
  sub?: string;
  name?: string;
  ttlS?: number;
  nowS?: number;
};

export async function mintToken({ key, kind, sid, role = 'editor', sub, name, ttlS, nowS = Math.floor(Date.now() / MS) }: MintInput): Promise<string> {
  if (key === '') {
    throw new Error('a relay signing key is required');
  }

  if (kind === Mint.Host) {
    return signToken({ sid, role: 'host', sub: sub ?? sid, org: OPERATOR_ORG, exp: nowS + (ttlS ?? HOST_TOKEN_TTL_S), aud: Audience.Host, perm: true }, key);
  }

  const exp = nowS + (ttlS ?? CLIENT_TOKEN_TTL_S);

  return signToken({ sid, role, sub: sub ?? `${role}-${sid}`, org: OPERATOR_ORG, exp, sx: exp, aud: Audience.Auth, ...(name && { name }) }, key);
}

export function relayHostUrl(relay: string): string {
  const url = new URL(relay);
  url.pathname = HOST_PATH;
  url.search = '';

  return url.toString();
}

export function originOf(relay: string, sid: string): string {
  const url = new URL(relay);

  return `${SECURE[url.protocol] ?? url.protocol}//${sid}.${url.host}`;
}

export const baseOf = (relay: string): string => {
  const url = new URL(relay);

  return `${SECURE[url.protocol] ?? url.protocol}//${url.host}`;
};

export const clientLink = (relay: string, sid: string, token: string, hostKey?: string): string => `${originOf(relay, sid)}${AUTH_PATH}?token=${token}${hostKey ? `#hk=${hostKey}` : ''}`;

export function isRelayLink(text: string): boolean {
  try {
    const link = new URL(text);

    return (link.protocol === 'https:' || link.protocol === 'http:') && link.pathname === AUTH_PATH && link.searchParams.has('token');
  } catch {
    return false;
  }
}
