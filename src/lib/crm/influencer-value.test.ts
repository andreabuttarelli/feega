import { describe, expect, it } from 'vitest';
import { CostStatus, Platform } from './influencers';
import { influencer } from './fixtures';
import { ASSUMPTIONS, SPREAD, audienceNumber, costPer1k, expectedOf, reachEstimate, valueScore } from './influencer-value';

describe('audienceNumber', () => {
  it('reads the first number of the text, with k and m suffixes', () => {
    expect(audienceNumber('20k listeners')).toBe(20_000);
    expect(audienceNumber('3M subscribers')).toBe(3_000_000);
    expect(audienceNumber('about 12,500 readers')).toBe(12_500);
    expect(audienceNumber('1.5m')).toBe(1_500_000);
    expect(audienceNumber('small but loyal')).toBeNull();
    expect(audienceNumber(null)).toBeNull();
  });
});

describe('reachEstimate', () => {
  it('prefers the reach, then the average views, then the audience times the platform rate', () => {
    expect(reachEstimate(influencer({ reach: 5000, avgViews: 100, audience: '1M' }))).toBe(5000);
    expect(reachEstimate(influencer({ avgViews: 800, audience: '1M' }))).toBe(800);
    expect(reachEstimate(influencer({ platform: Platform.Newsletter, audience: '10k readers' }))).toBe(10_000 * ASSUMPTIONS[Platform.Newsletter].viewRate);
    expect(reachEstimate(influencer({ audience: 'unknown' }))).toBeNull();
  });
});

describe('costPer1k', () => {
  it('divides the cost by the reach, per thousand', () => {
    expect(costPer1k(influencer({ costEur: 100, reach: 5000 }))).toBe(20);
  });

  it('is unknown without a cost or a reach', () => {
    expect(costPer1k(influencer({ costEur: null, reach: 5000 }))).toBeNull();
    expect(costPer1k(influencer({ costEur: 100 }))).toBeNull();
    expect(costPer1k(influencer({ costEur: 0, reach: 5000 }))).toBe(0);
  });
});

describe('valueScore', () => {
  const base = { costEur: 100, reach: 10_000, costStatus: CostStatus.Public, engagementRate: 4, fitScore: 4 };

  it('stays between 0 and 100', () => {
    for (const row of [influencer(base), influencer({ ...base, costEur: 1_000_000 }), influencer({ ...base, costEur: 0, engagementRate: 50, fitScore: 5 })]) {
      const score = valueScore(row) as number;

      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    }
  });

  it('rises when the cost per 1k falls, the engagement rises or the fit rises', () => {
    const score = (changes: object) => valueScore(influencer({ ...base, ...changes })) as number;

    expect(score({ costEur: 50 })).toBeGreaterThan(score({}));
    expect(score({ engagementRate: 8 })).toBeGreaterThan(score({}));
    expect(score({ fitScore: 5 })).toBeGreaterThan(score({}));
  });

  it('leaves out what is not known and is unknown without a cost per 1k', () => {
    expect(valueScore(influencer({ ...base, engagementRate: null, fitScore: null }))).not.toBeNull();
    expect(valueScore(influencer({ ...base, costEur: null }))).toBeNull();
  });
});

describe('expectedOf', () => {
  it('turns a reach into clicks and signups with a low and high range', () => {
    const { clicks, signups } = expectedOf(10_000, Platform.Newsletter);
    const rates = ASSUMPTIONS[Platform.Newsletter];

    expect(clicks).toBeCloseTo(10_000 * rates.ctr);
    expect(signups.mid).toBeCloseTo(10_000 * rates.ctr * rates.signupRate);
    expect(signups.low).toBeCloseTo(signups.mid * SPREAD.low);
    expect(signups.high).toBeCloseTo(signups.mid * SPREAD.high);
  });
});
