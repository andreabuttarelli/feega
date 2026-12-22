import { Platform } from 'react-native';

type Storefront = { cancelAt: string; manage: string; subscriptions: string; charge: string };

const APPLE: Storefront = {
  cancelAt: 'your Apple subscriptions',
  manage: 'Manage in Apple subscriptions',
  subscriptions: 'https://apps.apple.com/account/subscriptions',
  charge: 'Charged to your Apple account'
};

const GOOGLE: Storefront = {
  cancelAt: 'your Google Play subscriptions',
  manage: 'Manage in Google Play',
  subscriptions: 'https://play.google.com/store/account/subscriptions',
  charge: 'Charged to your Google Play account'
};

export const STOREFRONT: Storefront = Platform.select({ android: GOOGLE, default: APPLE });
