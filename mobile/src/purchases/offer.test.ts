import { describe, expect, it } from 'vitest';
import { offerOf, type StoreProduct } from './offer';

const APPLE = 'your Apple subscriptions';
const week = { price: 0, cycles: 1, periodUnit: 'WEEK', periodNumberOfUnits: 1 };
const monthly: StoreProduct = { identifier: 'small', priceString: '€11.99', subscriptionPeriod: 'P1M', introPrice: week };

describe('offerOf', () => {
  it('names the trial and the price that follows it', () => {
    expect(offerOf(monthly, true, APPLE, new Date(2026, 11, 22))).toEqual({
      trial: '7 days',
      trialEnds: new Date(2026, 11, 29),
      price: '€11.99 a month',
      button: 'Start 7 day free trial',
      terms: 'Free for 7 days, then €11.99 a month. Cancel any time in your Apple subscriptions.'
    });
  });

  it('follows the length the store gives', () => {
    const offer = offerOf({ ...monthly, introPrice: { ...week, periodUnit: 'DAY', periodNumberOfUnits: 3 } }, true, APPLE);

    expect(offer.button).toBe('Start 3 day free trial');
  });

  it('says Subscribe to someone who already used the trial', () => {
    expect(offerOf(monthly, false, APPLE)).toEqual({ trial: null, trialEnds: null, price: '€11.99 a month', button: 'Subscribe', terms: '€11.99 a month. Cancel any time in your Apple subscriptions.' });
  });

  it('says Subscribe when the store gives no trial, or a paid one', () => {
    expect(offerOf({ ...monthly, introPrice: null }, true, APPLE).button).toBe('Subscribe');
    expect(offerOf({ ...monthly, introPrice: { ...week, price: 1 } }, true, APPLE).trial).toBeNull();
  });

  it('reads the billing period from the store', () => {
    expect(offerOf({ ...monthly, subscriptionPeriod: 'P1Y', introPrice: null }, false, APPLE).terms).toContain('€11.99 a year.');
    expect(offerOf({ ...monthly, subscriptionPeriod: 'P3M', introPrice: null }, false, APPLE).terms).toContain('€11.99 every 3 months.');
  });
});
