export const FULL_RADIUS_PX = 9999;

const FULL_WORD = 'full';

export const fullRadiusText = (px: number): string | null => (px >= FULL_RADIUS_PX ? FULL_WORD : null);

export const typedFullRadius = (raw: string): string | null => (raw.trim().toLowerCase() === FULL_WORD ? `${FULL_RADIUS_PX}px` : null);
