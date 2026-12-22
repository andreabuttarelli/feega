import { describe, expect, it } from 'vitest';
import { PaywallView } from '../purchases/paywall';
import { CloudStep, cloudStepOf } from './cloud-step';

describe('cloudStepOf', () => {
  it.each([
    [PaywallView.Sell, CloudStep.Checkout],
    [PaywallView.SignInToBuy, CloudStep.Checkout],
    [PaywallView.OwnerOnly, CloudStep.Checkout],
    [PaywallView.ManagedOnWeb, CloudStep.Open],
    [PaywallView.ManagedInStore, CloudStep.Open],
    [PaywallView.Loading, CloudStep.Checkout],
    [PaywallView.Hidden, CloudStep.Checkout]
  ])('%s leads to %s', (view, step) => {
    expect(cloudStepOf(view)).toBe(step);
  });
});
