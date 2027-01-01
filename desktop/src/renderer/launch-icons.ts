import { mark } from './brand';

const stroke = (size: number, paths: string) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export const ICON_USER = stroke(20, '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/>');

export const ICON_PHONE = stroke(18, '<rect width="14" height="20" x="5" y="2" rx="2" ry="2"/><path d="M12 18h.01"/>');

export const LOGO_FEEGA = mark(17);

const RING_FULL = 100;

export const ringIcon = (percent: number): string =>
  `<svg viewBox="0 0 20 20" fill="none" stroke-width="2.6" aria-hidden="true"><circle cx="10" cy="10" r="7.5" stroke="#262626"/><circle cx="10" cy="10" r="7.5" stroke="#a09b92" pathLength="${RING_FULL}" stroke-dasharray="${percent} ${RING_FULL - percent}" transform="rotate(-90 10 10)" stroke-linecap="round"/></svg>`;
