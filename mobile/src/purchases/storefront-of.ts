export type Storefront = { cancelAt: string; manage: string; subscriptions: string; charge: string };

export const APPLE: Storefront = {
  cancelAt: 'your Apple subscriptions',
  manage: 'Manage in Apple subscriptions',
  subscriptions: 'https://apps.apple.com/account/subscriptions',
  charge: 'Charged to your Apple account'
};

export const GOOGLE: Storefront = {
  cancelAt: 'your Google Play subscriptions',
  manage: 'Manage in Google Play',
  subscriptions: 'https://play.google.com/store/account/subscriptions',
  charge: 'Charged to your Google Play account'
};

const BY_OS: Record<string, Storefront> = {
  ios: APPLE,
  android: GOOGLE
};

export const storefrontOf = (os: string): Storefront => BY_OS[os] ?? APPLE;

export const inAppStorefront = (os: string): Storefront | null => BY_OS[os] ?? null;

export const deleteWarningOf = (store: Storefront): string =>
  `If you bought a credit plan in the app, deleting your account does not cancel it. Only you can cancel it, in ${store.cancelAt}.`;
