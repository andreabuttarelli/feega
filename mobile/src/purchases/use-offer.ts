import type { PurchasesPackage } from 'react-native-purchases';
import { useBilling } from './billing';
import { offerOf, type Offer } from './offer';
import { STOREFRONT } from './storefront';

const FIRST_CHOICE = 'small';

export function useOffer(chosen: string | null = null): { selected: PurchasesPackage | null; offer: Offer | null } {
  const { packages, trials } = useBilling();
  const byId = (id: string | null) => packages.find((item) => item.identifier === id);
  const selected = byId(chosen) ?? byId(FIRST_CHOICE) ?? packages[0] ?? null;

  return { selected, offer: selected && offerOf(selected.product, trials.has(selected.product.identifier), STOREFRONT.cancelAt) };
}
