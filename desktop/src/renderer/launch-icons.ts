const stroke = (paths: string) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export const ICON_USER = stroke('<circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/>');

export const LOGO_FEEGA = '<svg width="17" height="17" viewBox="0 0 16 16" aria-hidden="true"><circle cx="5" cy="5" r="3.2" fill="#ff5a1f"/><circle cx="11" cy="5" r="3.2" fill="#ff8a3d"/><circle cx="5" cy="11" r="3.2" fill="#ff8a3d"/><circle cx="11" cy="11" r="3.2" fill="#ff5a1f"/></svg>';

const RING_FULL = 100;

export const ringIcon = (percent: number): string =>
  `<svg viewBox="0 0 20 20" fill="none" stroke-width="2.6" aria-hidden="true"><circle cx="10" cy="10" r="7.5" stroke="#262626"/><circle cx="10" cy="10" r="7.5" stroke="#a09b92" pathLength="${RING_FULL}" stroke-dasharray="${percent} ${RING_FULL - percent}" transform="rotate(-90 10 10)" stroke-linecap="round"/></svg>`;
