import { describe, expect, it } from 'vitest';
import { tierOf } from './bought-tier';

const WEB_50 = 'feega_credits_50_eur';

describe('the tier a team really bought', () => {
  it('is none when nothing is bought', () => {
    expect(tierOf({ webLookupKey: null, webLive: false, storeCredits: [] })).toBeNull();
  });

  it('reads a live web plan', () => {
    expect(tierOf({ webLookupKey: WEB_50, webLive: true, storeCredits: [] })).toEqual({ hoursPerDay: 18, machines: 3, people: 5, size: '4vcpu-8gb' });
  });

  it('ignores a web plan that is no longer live', () => {
    expect(tierOf({ webLookupKey: WEB_50, webLive: false, storeCredits: [] })).toBeNull();
  });

  it('reads a store plan from its credits, s m l following 20 50 100', () => {
    expect(tierOf({ webLookupKey: null, webLive: false, storeCredits: [1300] })).toEqual({ hoursPerDay: 12, machines: 2, people: 3, size: '2vcpu-4gb' });
    expect(tierOf({ webLookupKey: null, webLive: false, storeCredits: [6500] })).toEqual({ hoursPerDay: 24, machines: 4, people: 10, size: '4vcpu-16gb' });
  });

  it('takes the highest when a team has several plans', () => {
    expect(tierOf({ webLookupKey: WEB_50, webLive: true, storeCredits: [6500, 1300] })).toEqual({ hoursPerDay: 24, machines: 4, people: 10, size: '4vcpu-16gb' });
  });
});
