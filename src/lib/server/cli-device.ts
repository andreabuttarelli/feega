import { randomBytes, randomInt } from 'node:crypto';
import { HandoffCheck, challengeOfVerifier, openHandoff, sealHandoff, type HandoffSession } from './cli-handoff';

export enum ApproveResult {
  Approved = 'approved',
  Unknown = 'unknown',
  Expired = 'expired'
}

export enum Claim {
  Pending = 'pending',
  Approved = 'approved',
  Expired = 'expired',
  Unknown = 'unknown'
}

export type Claimed = { claim: Claim.Approved; sealed: string } | { claim: Exclude<Claim, Claim.Approved> };

export type DeviceStore = {
  insert: (row: { deviceHash: string; userCode: string; expiresAt: number }) => Promise<boolean>;
  lookup: (userCode: string) => Promise<{ deviceHash: string; expiresAt: number } | null>;
  approve: (userCode: string, sealed: string) => Promise<boolean>;
  claim: (deviceHash: string, now: number) => Promise<Claimed>;
};

export type DeviceStart = { device_code: string; user_code: string; verification_url: string; interval: number; expires_in: number };

export type PollResult = { status: 'pending' | 'expired' | 'invalid' } | { status: 'approved'; session: HandoffSession };

export const DEVICE_TTL_SECONDS = 600;
export const POLL_INTERVAL_SECONDS = 5;
export const USER_CODE_PATTERN = /^[BCDFGHJKLMNPQRSTVWXZ]{4}-[BCDFGHJKLMNPQRSTVWXZ]{4}$/;

const USER_CODE_ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ';
const USER_CODE_HALF = 4;
const DEVICE_CODE_BYTES = 32;
const INSERT_ATTEMPTS = 5;
const DEVICE_STATE = 'device.code';

const STATUS_OF: Record<Exclude<Claim, Claim.Approved>, 'pending' | 'expired' | 'invalid'> = {
  [Claim.Pending]: 'pending',
  [Claim.Expired]: 'expired',
  [Claim.Unknown]: 'invalid'
};

const hashOf = challengeOfVerifier;

const half = (): string => Array.from({ length: USER_CODE_HALF }, () => USER_CODE_ALPHABET[randomInt(USER_CODE_ALPHABET.length)]).join('');

export function normalizedUserCode(typed: string): string {
  const letters = typed.toUpperCase().replace(/[^A-Z]/g, '');

  return `${letters.slice(0, USER_CODE_HALF)}-${letters.slice(USER_CODE_HALF)}`;
}

export async function startDevice(store: DeviceStore, { now, origin }: { now: number; origin: string }): Promise<DeviceStart> {
  const deviceCode = randomBytes(DEVICE_CODE_BYTES).toString('base64url');

  for (let attempt = 0; attempt < INSERT_ATTEMPTS; attempt++) {
    const userCode = `${half()}-${half()}`;
    if (await store.insert({ deviceHash: await hashOf(deviceCode), userCode, expiresAt: now + DEVICE_TTL_SECONDS })) {
      return { device_code: deviceCode, user_code: userCode, verification_url: `${origin}/cli/device?code=${userCode}`, interval: POLL_INTERVAL_SECONDS, expires_in: DEVICE_TTL_SECONDS };
    }
  }

  throw new Error('no free user code');
}

export async function approveDevice(store: DeviceStore, { userCode, session, secret, now }: { userCode: string; session: HandoffSession; secret: string; now: number }): Promise<ApproveResult> {
  const typed = normalizedUserCode(userCode);
  const row = await store.lookup(typed);
  if (!row) {
    return ApproveResult.Unknown;
  }

  if (row.expiresAt < now) {
    return ApproveResult.Expired;
  }

  const sealed = await sealHandoff({ session, state: `${DEVICE_STATE}.${row.deviceHash}`, secret, now, ttlSeconds: DEVICE_TTL_SECONDS });

  return (await store.approve(typed, sealed)) ? ApproveResult.Approved : ApproveResult.Unknown;
}

export async function pollDevice(store: DeviceStore, { deviceCode, secret, now }: { deviceCode: string; secret: string; now: number }): Promise<PollResult> {
  const claimed = await store.claim(await hashOf(deviceCode), now);
  if (claimed.claim !== Claim.Approved) {
    return { status: STATUS_OF[claimed.claim] };
  }

  const opened = await openHandoff({ code: claimed.sealed, verifier: deviceCode, secret, now });

  return opened.check === HandoffCheck.Valid ? { status: 'approved', session: opened.session } : { status: 'invalid' };
}
