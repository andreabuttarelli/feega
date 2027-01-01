export { MAX_BODY_BYTES, MAX_MESSAGE_BYTES, MAX_OPEN_REQUESTS, MESSAGE_BURST, MESSAGES_PER_SECOND, REQUEST_BURST, REQUESTS_PER_SECOND } from '../../packages/share-protocol/src/limits';

export const MAX_VISITORS = 10;
const MEMBER_SHARE = 0.3;
export const maxGuestsOf = (people: number) => people - Math.floor(people * MEMBER_SHARE);
export const MAX_GUESTS = maxGuestsOf(MAX_VISITORS);
export const GUEST_ADMITS_PER_MINUTE = 30;
export const MAX_BOARD_SEATS = 12;
export const MAX_BOARD_SEATS_PER_USER = 4;
export const BOARD_MESSAGE_BURST = 60;
export const BOARD_MESSAGES_PER_SECOND = 30;
export const MAX_OPEN_ASKS = 32;
export const MEMBER_REQUEST_BURST = 4000;
export const MEMBER_REQUESTS_PER_SECOND = 400;
export const MAX_QUEUED_REQUESTS = 2000;
export const MAX_QUEUED_PER_VISITOR = 1200;
export const QUEUE_TIMEOUT_MS = 60_000;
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
