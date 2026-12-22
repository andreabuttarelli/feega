import type { Entitlement } from './entitlement';
import { PurchaseMode } from './mode';

export enum PaywallView {
  Loading = 'loading',
  Sell = 'sell',
  ManagedOnWeb = 'managed-on-web',
  ManagedInStore = 'managed-in-store',
  OwnerOnly = 'owner-only',
  Unavailable = 'unavailable'
}

type Inputs = { entitlement: Entitlement | null; mode: PurchaseMode };

export function paywallViewOf({ entitlement, mode }: Inputs): PaywallView {
  if (!entitlement) {
    return PaywallView.Loading;
  }

  if (entitlement.source === 'web') {
    return PaywallView.ManagedOnWeb;
  }

  if (entitlement.source === 'store') {
    return PaywallView.ManagedInStore;
  }

  if (!entitlement.canBuy) {
    return PaywallView.OwnerOnly;
  }

  return mode === PurchaseMode.Unavailable ? PaywallView.Unavailable : PaywallView.Sell;
}

export const needsPaywall = (entitlement: Entitlement | null): boolean => !entitlement?.pro;
