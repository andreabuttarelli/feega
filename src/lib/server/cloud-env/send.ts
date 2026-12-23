import { MAX_VARS } from '$lib/cloud-env/vars';
import { holdTicket, redeemTicket, type Redeemed, type TicketStore } from '$lib/server/cloud-sandbox/tarball-ticket';
import { readCode, signCode, type Scheme } from '$lib/server/signed-code';

const MINUTE_MS = 60_000;

export const keysSendOn = (value: string | undefined): boolean => value === 'on';

export const SEND_TTL_MS = 10 * MINUTE_MS;

const SCHEME: Scheme = { prefix: 'fks_', domain: 'feega-keys-send:', ttlMs: SEND_TTL_MS };

export type SendClaims = { project: string; names: string[] };

const NAME = /^[A-Z_][A-Z0-9_]*$/;
const TICKET_REPO = 'keys-send';
const DASHES = /-/g;

const ticketShaOf = (project: string): string => project.replace(DASHES, '');

export const isNames = (value: unknown): value is string[] => Array.isArray(value) && value.length <= MAX_VARS && value.every((name) => typeof name === 'string' && NAME.test(name));

export const mintSend = (claims: SendClaims, secret: string, nowMs: number): Promise<string> => signCode(SCHEME, claims, secret, nowMs);

export async function issueSend(store: TicketStore, { claims, orgId }: { claims: SendClaims; orgId: string }, secret: string, nowMs: number): Promise<string> {
  const code = await mintSend(claims, secret, nowMs);
  await holdTicket({ store, token: code, orgId, repo: TICKET_REPO, sha: ticketShaOf(claims.project), expiresAtMs: nowMs + SEND_TTL_MS });

  return code;
}

export const spendSend = (store: TicketStore, code: string, project: string, nowMs: number): Promise<Redeemed> =>
  redeemTicket({ store, token: code, repo: TICKET_REPO, sha: ticketShaOf(project), nowMs });

export async function readSend(code: string, secret: string, nowMs: number): Promise<SendClaims | null> {
  const claims = await readCode(SCHEME, code, secret, nowMs);

  return claims && typeof claims.project === 'string' && isNames(claims.names) ? { project: claims.project, names: claims.names } : null;
}
