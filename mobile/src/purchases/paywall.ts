import { ManagedOn, type CreditPlan } from './credit-plan';
import { PurchaseMode } from './mode';

export enum PaywallView {
  Loading = 'loading',
  Sell = 'sell',
  SignInToBuy = 'sign-in-to-buy',
  ManagedOnWeb = 'managed-on-web',
  ManagedInStore = 'managed-in-store',
  OwnerOnly = 'owner-only',
  Hidden = 'hidden'
}

type Inputs = { plan: CreditPlan | null; mode: PurchaseMode; offered: number | null; signedIn: boolean };

function guestViewOf(mode: PurchaseMode, offered: number | null): PaywallView {
  if (mode === PurchaseMode.Unavailable) {
    return PaywallView.Hidden;
  }

  if (offered === null) {
    return PaywallView.Loading;
  }

  return offered ? PaywallView.SignInToBuy : PaywallView.Hidden;
}

export function paywallViewOf({ plan, mode, offered, signedIn }: Inputs): PaywallView {
  if (!signedIn) {
    return guestViewOf(mode, offered);
  }

  if (!plan) {
    return PaywallView.Loading;
  }

  if (plan.managedOn === ManagedOn.Web) {
    return PaywallView.ManagedOnWeb;
  }

  if (mode === PurchaseMode.Unavailable) {
    return PaywallView.Hidden;
  }

  if (offered === null) {
    return PaywallView.Loading;
  }

  if (!offered) {
    return PaywallView.Hidden;
  }

  if (plan.managedOn === ManagedOn.Store) {
    return PaywallView.ManagedInStore;
  }

  return plan.canBuy ? PaywallView.Sell : PaywallView.OwnerOnly;
}

const ENTRY_VIEWS: ReadonlySet<PaywallView> = new Set([PaywallView.Sell, PaywallView.SignInToBuy, PaywallView.ManagedInStore]);

export const showsEntry = (view: PaywallView): boolean => ENTRY_VIEWS.has(view);
