import { Reach, type AccountReach } from '../account';
import type { CreditPlan } from '../purchases/credit-plan';
import { PaywallView } from '../purchases/paywall';

export enum PlanState {
  Loading = 'loading',
  On = 'on',
  Off = 'off',
  Failed = 'failed'
}

type PlanInput = { signedIn: boolean; account: AccountReach | null; plan: CreditPlan | null; view: PaywallView };

const UNREAD_PLAN: Record<PaywallView, PlanState> = {
  [PaywallView.Loading]: PlanState.Loading,
  [PaywallView.Sell]: PlanState.Loading,
  [PaywallView.SignInToBuy]: PlanState.Loading,
  [PaywallView.ManagedOnWeb]: PlanState.Loading,
  [PaywallView.ManagedInStore]: PlanState.Loading,
  [PaywallView.OwnerOnly]: PlanState.Loading,
  [PaywallView.Hidden]: PlanState.Failed,
  [PaywallView.Unreachable]: PlanState.Failed,
  [PaywallView.NotOpen]: PlanState.Off
};

export function planStateOf({ signedIn, account, plan, view }: PlanInput): PlanState {
  if (!signedIn) {
    return PlanState.Off;
  }

  if (plan) {
    return plan.managedOn ? PlanState.On : PlanState.Off;
  }

  if (!account) {
    return PlanState.Loading;
  }

  if (account.reach === Reach.NoOrganization) {
    return PlanState.Off;
  }

  return account.reach === Reach.Ok ? UNREAD_PLAN[view] : PlanState.Failed;
}

