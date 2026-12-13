import { describe, expect, it } from 'vitest';
import { CostStatus, InfluencerStage, Platform } from './influencers';
import { influencer } from './fixtures';
import { BUDGET_EUR, budgetOf, costLabel, filterInfluencers, sortInfluencers } from './influencer-board';

const ids = (rows: readonly { id: string }[]) => rows.map((row) => row.id);

describe('sortInfluencers', () => {
  it('puts the best value score first, then the best fit, then the cheapest, unscored rows last', () => {
    const rows = [
      influencer({ id: 'unscored-fit5', fitScore: 5 }),
      influencer({ id: 'unscored-fit3', fitScore: 3, costEur: 1 }),
      influencer({ id: 'cheap', costEur: 10, reach: 10_000, fitScore: 3 }),
      influencer({ id: 'dear', costEur: 900, reach: 10_000, fitScore: 3 }),
      influencer({ id: 'cheap-fit5', costEur: 10, reach: 10_000, fitScore: 5 })
    ];

    expect(ids(sortInfluencers(rows))).toEqual(['cheap-fit5', 'cheap', 'dear', 'unscored-fit5', 'unscored-fit3']);
  });

  it('breaks a tie of score by fit and then by the lower cost', () => {
    const rows = [influencer({ id: 'b', fitScore: 2, costEur: 50 }), influencer({ id: 'a', fitScore: 4, costEur: 90 }), influencer({ id: 'c', fitScore: 4, costEur: 20 })];

    expect(ids(sortInfluencers(rows))).toEqual(['c', 'a', 'b']);
  });

  it('does not change the list it is given', () => {
    const rows = [influencer({ id: 'a', fitScore: 1 }), influencer({ id: 'b', fitScore: 5 })];

    sortInfluencers(rows);

    expect(ids(rows)).toEqual(['a', 'b']);
  });
});

describe('filterInfluencers', () => {
  const rows = [
    influencer({ id: 'a', platform: Platform.Podcast, costStatus: CostStatus.Public }),
    influencer({ id: 'b', platform: Platform.Youtube, costStatus: CostStatus.Public }),
    influencer({ id: 'c', platform: Platform.Podcast, costStatus: CostStatus.Asked })
  ];

  it('keeps what matches every filter given', () => {
    expect(ids(filterInfluencers(rows, { platform: Platform.Podcast }))).toEqual(['a', 'c']);
    expect(ids(filterInfluencers(rows, { platform: Platform.Podcast, costStatus: CostStatus.Public }))).toEqual(['a']);
    expect(ids(filterInfluencers(rows, {}))).toEqual(['a', 'b', 'c']);
  });
});

describe('costLabel', () => {
  it('shows a question mark while the price is unknown or only asked', () => {
    expect(costLabel(influencer({ costStatus: CostStatus.Unknown }))).toBe('?');
    expect(costLabel(influencer({ costStatus: CostStatus.Asked, costEur: 90 }))).toBe('?');
    expect(costLabel(influencer({ costStatus: CostStatus.Public, costEur: null }))).toBe('?');
  });

  it('shows the amount, marking an estimate', () => {
    expect(costLabel(influencer({ costStatus: CostStatus.Public, costEur: 120 }))).toBe('€120');
    expect(costLabel(influencer({ costStatus: CostStatus.Estimated, costEur: 80.5 }))).toBe('~€80.5');
  });
});

describe('budgetOf', () => {
  it('sums the cost of booked and published creators against the 150 euro budget', () => {
    const rows = [
      influencer({ stage: InfluencerStage.Booked, costEur: 100, costStatus: CostStatus.Public }),
      influencer({ stage: InfluencerStage.Published, costEur: 30, costStatus: CostStatus.Public }),
      influencer({ stage: InfluencerStage.Quoted, costEur: 500, costStatus: CostStatus.Public }),
      influencer({ stage: InfluencerStage.Booked, costEur: null })
    ];

    expect(budgetOf(rows)).toEqual({ spent: 130, limit: BUDGET_EUR, left: 20, over: false });
    expect(BUDGET_EUR).toBe(150);
  });

  it('says when the budget is exceeded', () => {
    const rows = [influencer({ stage: InfluencerStage.Booked, costEur: 180, costStatus: CostStatus.Public })];

    expect(budgetOf(rows)).toEqual({ spent: 180, limit: 150, left: -30, over: true });
  });
});
