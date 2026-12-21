import { createHash, randomBytes } from 'node:crypto';

export const LINK_TOKEN_TTL_MS = 10 * 60 * 1000;

const TOKEN_BYTES = 24;

export type LinkOwner = { orgId: string; userId: string };

export type TokenRow = LinkOwner & { expiresAt: number };

export interface TokenStore {
  put(hash: string, row: TokenRow): Promise<void>;
  take(hash: string): Promise<TokenRow | null>;
}

export const deepLink = (botUsername: string, token: string): string => `https://t.me/${botUsername}?start=${token}`;

const hashOf =(token: string): string => createHash('sha256').update(token).digest('hex');

export async function issueLinkToken(store: TokenStore, owner: LinkOwner, now: Date): Promise<string> {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');

  await store.put(hashOf(token), { ...owner, expiresAt: now.getTime() + LINK_TOKEN_TTL_MS });

  return token;
}

export async function redeemLinkToken(store: TokenStore, token: string, now: Date): Promise<LinkOwner | null> {
  const row = await store.take(hashOf(token));
  if (!row || row.expiresAt < now.getTime()) {
    return null;
  }

  return { orgId: row.orgId, userId: row.userId };
}
