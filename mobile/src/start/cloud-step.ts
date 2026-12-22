import { PaywallView } from '../purchases/paywall';

export enum CloudStep {
  Checkout = 'checkout',
  Open = 'open'
}

const STEP: Record<PaywallView, CloudStep> = {
  [PaywallView.Loading]: CloudStep.Checkout,
  [PaywallView.Sell]: CloudStep.Checkout,
  [PaywallView.SignInToBuy]: CloudStep.Checkout,
  [PaywallView.OwnerOnly]: CloudStep.Checkout,
  [PaywallView.ManagedOnWeb]: CloudStep.Open,
  [PaywallView.ManagedInStore]: CloudStep.Open,
  [PaywallView.Hidden]: CloudStep.Checkout,
  [PaywallView.NotOpen]: CloudStep.Checkout,
  [PaywallView.Unreachable]: CloudStep.Checkout
};

export const cloudStepOf = (view: PaywallView): CloudStep => STEP[view];
