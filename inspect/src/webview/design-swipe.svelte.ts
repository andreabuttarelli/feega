import type { DesignLink } from './design-link';

export type SwipeAt = { link: DesignLink; picture: string; ids: string[] };

export const swipe = $state<{ at: SwipeAt | null }>({ at: null });
