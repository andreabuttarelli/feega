import type { LeaseKeeper } from '../lease/keeper';

export const USE_EVENT = 'feega:use';
export const LEASE_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

export function bindLeaseSignals(target: EventTarget, keeper: LeaseKeeper): () => void {
  const names = [...LEASE_EVENTS, USE_EVENT];
  names.forEach((name) => target.addEventListener(name, keeper.use, { passive: true, capture: true }));

  return () => names.forEach((name) => target.removeEventListener(name, keeper.use, { capture: true }));
}
