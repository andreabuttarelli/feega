import type { SupabaseClient } from '@supabase/supabase-js';
import { isHostPublicKey } from '../../../../packages/share-protocol/src/host-proof';
import { machineName } from './machines';
import { newSid } from './sid';

export enum Pairing {
  Started = 'started',
  Paired = 'paired',
  InvalidKey = 'invalid_key',
  InvalidName = 'invalid_name',
  TooMany = 'too_many',
  UnknownCode = 'unknown_code',
  Expired = 'expired'
}

export const PAIRING_TTL_MS = 15 * 60 * 1000;
const MAX_WAITING_PER_USER = 5;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_HALF = 4;
const CODE_LENGTH = CODE_HALF * 2;

export type StartInput = { orgId: string; userId: string; name: unknown; publicKey: unknown; platform?: unknown; version?: unknown };
export type StartResult = { pairing: Pairing.Started; id: string; code: string } | { pairing: Pairing.InvalidKey | Pairing.InvalidName | Pairing.TooMany };

export type ConfirmInput = { orgId: string; userId: string; code: string; remote: boolean };
export type ConfirmResult = { pairing: Pairing.Paired; id: string } | { pairing: Pairing.UnknownCode | Pairing.Expired };

function failure(error: { message: string }): Error {
  return new Error(`host pairing: ${error.message}`);
}

function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  const letters = Array.from(bytes, (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join('');

  return `${letters.slice(0, CODE_HALF)}-${letters.slice(CODE_HALF)}`;
}

export function normalCode(raw: string): string {
  const letters = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');

  return `${letters.slice(0, CODE_HALF)}-${letters.slice(CODE_HALF)}`;
}

const text = (value: unknown) => (typeof value === 'string' && value.length > 0 ? value.slice(0, 80) : null);

export async function startPairing(db: SupabaseClient, input: StartInput, now: Date): Promise<StartResult> {
  const name = machineName(input.name);
  if (!name) {
    return { pairing: Pairing.InvalidName };
  }
  if (!isHostPublicKey(input.publicKey)) {
    return { pairing: Pairing.InvalidKey };
  }

  const waiting = await db.from('hosts').select('id').eq('owner_user_id', input.userId).is('paired_at', null).is('revoked_at', null);
  if (waiting.error) {
    throw failure(waiting.error);
  }
  if ((waiting.data ?? []).length >= MAX_WAITING_PER_USER) {
    return { pairing: Pairing.TooMany };
  }

  const id = newSid();
  const code = newCode();
  const row = { id, org_id: input.orgId, owner_user_id: input.userId, name, kind: 'own', public_key: input.publicKey, platform: text(input.platform), version: text(input.version), shared: true, paired_at: null, revoked_at: null, last_seen_at: null, remote_enabled: false, pairing_code: code, created_at: now.toISOString() };
  const { error } = await db.from('hosts').insert(row);
  if (error) {
    throw failure(error);
  }

  return { pairing: Pairing.Started, id, code };
}

export async function confirmPairing(db: SupabaseClient, { orgId, userId, code, remote }: ConfirmInput, now: Date): Promise<ConfirmResult> {
  const { data, error } = await db.from('hosts').select('id, created_at').eq('pairing_code', normalCode(code)).eq('org_id', orgId).eq('owner_user_id', userId).is('paired_at', null).is('revoked_at', null).maybeSingle();
  if (error) {
    throw failure(error);
  }
  if (!data) {
    return { pairing: Pairing.UnknownCode };
  }

  const waited = now.getTime() - Date.parse(String(data.created_at));
  if (waited > PAIRING_TTL_MS) {
    return { pairing: Pairing.Expired };
  }

  const update = await db.from('hosts').update({ paired_at: now.toISOString(), remote_enabled: remote, pairing_code: null }).eq('id', data.id);
  if (update.error) {
    throw failure(update.error);
  }

  return { pairing: Pairing.Paired, id: String(data.id) };
}
