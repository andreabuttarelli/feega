import { ManagedOn, PlanFetch, type CreditPlan } from './credit-plan';
import { PurchaseMode } from './mode';

export enum PaywallView {
  Loading = 'loading',
  Sell = 'sell',
  SignInToBuy = 'sign-in-to-buy',
  ManagedOnWeb = 'managed-on-web',
  ManagedInStore = 'managed-in-store',
  OwnerOnly = 'owner-only',
  Hidden = 'hidden',
  NotOpen = 'not-open',
  Unreachable = 'unreachable'
}

type Inputs = { plan: CreditPlan | null; mode: PurchaseMode; offered: number | null; signedIn: boolean; gaveUp: boolean; planProblem: PlanFetch.Missing | PlanFetch.Failed | null };

const PROBLEM_VIEW = { [PlanFetch.Missing]: PaywallView.NotOpen, [PlanFetch.Failed]: PaywallView.Unreachable } as const;

const waiting = (gaveUp: boolean): PaywallView => (gaveUp ? PaywallView.Hidden : PaywallView.Loading);

function guestViewOf(mode: PurchaseMode, offered: number | null, gaveUp: boolean): PaywallView {
  if (mode === PurchaseMode.Unavailable) {
    return PaywallView.Hidden;
  }

  if (offered === null) {
    return waiting(gaveUp);
  }

  return offered ? PaywallView.SignInToBuy : PaywallView.Hidden;
}

export function paywallViewOf({ plan, mode, offered, signedIn, gaveUp, planProblem }: Inputs): PaywallView {
  if (!signedIn) {
    return guestViewOf(mode, offered, gaveUp);
  }

  if (!plan) {
    return planProblem ? PROBLEM_VIEW[planProblem] : waiting(gaveUp);
  }

  if (plan.managedOn === ManagedOn.Web) {
    return PaywallView.ManagedOnWeb;
  }

  if (mode === PurchaseMode.Unavailable) {
    return PaywallView.Hidden;
  }

  if (offered === null) {
    return waiting(gaveUp);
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
