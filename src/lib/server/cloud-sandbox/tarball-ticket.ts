import { createHash, randomBytes } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

const TOKEN_BYTES = 32;
const TABLE = 'cloud_tarball_tickets';
const MINUTE_MS = 60_000;

export const TICKET_TTL_MS = 10 * MINUTE_MS;

export enum TicketRefusal {
  Missing = 'missing',
  Unknown = 'unknown',
  Used = 'used',
  Expired = 'expired',
  OtherRepo = 'other-repo',
  OtherSha = 'other-sha'
}

export type TicketRow = { orgId: string; repo: string; sha: string; expiresAtMs: number };

export type TicketStore = {
  add: (hash: string, row: TicketRow) => Promise<void>;
  spend: (hash: string) => Promise<TicketRow | TicketRefusal.Unknown | TicketRefusal.Used>;
};

export type Redeemed = { ok: true; orgId: string } | { ok: false; refusal: TicketRefusal };

const hashOf = (token: string): string => createHash('sha256').update(token).digest('hex');

export const holdTicket = ({ store, token, orgId, repo, sha, expiresAtMs }: { store: TicketStore; token: string; orgId: string; repo: string; sha: string; expiresAtMs: number }): Promise<void> =>
  store.add(hashOf(token), { orgId, repo, sha, expiresAtMs });

export async function issueTicket({ store, orgId, repo, sha, nowMs }: { store: TicketStore; orgId: string; repo: string; sha: string; nowMs: number }): Promise<string> {
  const token = randomBytes(TOKEN_BYTES).toString('base64url');
  await holdTicket({ store, token, orgId, repo, sha, expiresAtMs: nowMs + TICKET_TTL_MS });

  return token;
}

export async function redeemTicket({ store, token, repo, sha, nowMs }: { store: TicketStore; token: string | null; repo: string; sha: string; nowMs: number }): Promise<Redeemed> {
  if (!token) {
    return { ok: false, refusal: TicketRefusal.Missing };
  }

  const spent = await store.spend(hashOf(token));
  if (typeof spent === 'string') {
    return { ok: false, refusal: spent };
  }
  if (nowMs >= spent.expiresAtMs) {
    return { ok: false, refusal: TicketRefusal.Expired };
  }
  if (spent.repo !== repo) {
    return { ok: false, refusal: TicketRefusal.OtherRepo };
  }
  if (spent.sha !== sha) {
    return { ok: false, refusal: TicketRefusal.OtherSha };
  }

  return { ok: true, orgId: spent.orgId };
}

export function memoryTickets(): TicketStore & { rows: () => unknown[] } {
  const held = new Map<string, TicketRow & { used: boolean }>();

  return {
    add: async (hash, row) => void held.set(hash, { ...row, used: false }),
    spend: async (hash) => {
      const row = held.get(hash);
      if (!row) {
        return TicketRefusal.Unknown;
      }
      if (row.used) {
        return TicketRefusal.Used;
      }

      row.used = true;

      return { orgId: row.orgId, repo: row.repo, sha: row.sha, expiresAtMs: row.expiresAtMs };
    },
    rows: () => [...held.entries()].map(([hash, row]) => ({ hash, ...row }))
  };
}

type Stored = { org_id: string; repo: string; sha: string; expires_at: string };

export function supabaseTickets(supabase: SupabaseClient): TicketStore {
  return {
    add: async (hash, row) => {
      const { error } = await supabase.from(TABLE).insert({ hash, org_id: row.orgId, repo: row.repo, sha: row.sha, expires_at: new Date(row.expiresAtMs).toISOString() });
      if (error) {
        throw new Error(`ticket not stored: ${error.code}`);
      }
    },
    spend: async (hash) => {
      const { data, error } = await supabase.from(TABLE).update({ used_at: new Date().toISOString() }).eq('hash', hash).is('used_at', null).select('org_id, repo, sha, expires_at').maybeSingle();
      if (error) {
        throw new Error(`ticket not read: ${error.code}`);
      }
      if (data) {
        const row = data as Stored;

        return { orgId: row.org_id, repo: row.repo, sha: row.sha, expiresAtMs: Date.parse(row.expires_at) };
      }

      const { data: known } = await supabase.from(TABLE).select('hash').eq('hash', hash).maybeSingle();

      return known ? TicketRefusal.Used : TicketRefusal.Unknown;
    }
  };
}
