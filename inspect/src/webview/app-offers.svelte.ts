import type { AppOffer } from '../host/app-offers';

export const appOffers = $state<{ apps: AppOffer[]; current: string | null; asked: boolean }>({ apps: [], current: null, asked: false });
