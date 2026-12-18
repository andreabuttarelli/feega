export const MAX_VISITORS = 10;
export const SEATS_FOR_MEMBERS = 3;
export const MAX_GUESTS = MAX_VISITORS - SEATS_FOR_MEMBERS;
export const GUEST_ADMITS_PER_MINUTE = 30;
export const MAX_BODY_BYTES = 10 * 1024 * 1024;
export const MAX_MESSAGE_BYTES = 1024 * 1024;
export const MAX_OPEN_REQUESTS = 128;
export const MAX_OPEN_ASKS = 32;
export const MESSAGE_BURST = 400;
export const MESSAGES_PER_SECOND = 200;
export const REQUEST_BURST = 1000;
export const REQUESTS_PER_SECOND = 100;
export const MAX_RESPONSE_BYTES = 64 * 1024 * 1024;
export const MAX_PEERS_PER_USER = 4;
export const MAX_PENDING_OFFERS = 16;
export const OFFER_BURST = 3;
export const OFFERS_PER_SECOND = 0.2;
export const IDLE_MS = 30 * 60 * 1000;

export enum Deadline {
  Expired = 'expired',
  Idle = 'idle'
}

type Timeline = { expMs: number; emptySince: number | null };

export function deadlineOf({ expMs, emptySince }: Timeline): { at: number; why: Deadline } {
  const idleAt = emptySince === null ? Infinity : emptySince + IDLE_MS;
  return idleAt < expMs ? { at: idleAt, why: Deadline.Idle } : { at: expMs, why: Deadline.Expired };
}
