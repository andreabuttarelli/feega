import { PaywallView } from '../purchases/paywall';

export enum CloudStep {
  Wait = 'wait',
  Checkout = 'checkout',
  Open = 'open',
  None = 'none'
}

const STEP: Record<PaywallView, CloudStep> = {
  [PaywallView.Loading]: CloudStep.Wait,
  [PaywallView.Sell]: CloudStep.Checkout,
  [PaywallView.SignInToBuy]: CloudStep.Checkout,
  [PaywallView.OwnerOnly]: CloudStep.Checkout,
  [PaywallView.ManagedOnWeb]: CloudStep.Open,
  [PaywallView.ManagedInStore]: CloudStep.Open,
  [PaywallView.Hidden]: CloudStep.None
};

export const cloudStepOf = (view: PaywallView): CloudStep => STEP[view];
