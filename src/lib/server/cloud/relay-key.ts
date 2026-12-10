import { env } from '$env/dynamic/private';
import type { RelayKey } from './token';

const TICKETS_ON = '1';

export function relayKey(): RelayKey | null {
  const secret = env.RELAY_SIGNING_SECRET;
  if (!secret) {
    return null;
  }

  return env.RELAY_SIGNING_KID ? { kid: env.RELAY_SIGNING_KID, secret } : secret;
}

export function relaySecret(): string | null {
  const key = relayKey();

  return typeof key === 'string' || key === null ? key : key.secret;
}

export const relayTickets = (): boolean => env.RELAY_TICKETS === TICKETS_ON;
