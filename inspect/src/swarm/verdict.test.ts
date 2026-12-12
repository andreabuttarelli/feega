import { describe, expect, it } from 'vitest';
import { Buy, Price, aggregateOf, hasObjection, parseVerdict, type Verdict } from './verdict';

const wire = { would_buy: 'maybe', would_sign_up: 'no', need_fit: 4, price_reaction: { reaction: 'expensive', reason: '39 a month for a team of two' }, trust: 3, top_objection: 'No price on the home page', what_would_change_my_mind: 'A free plan', quote: 'Looks nice but I could not tell what it costs, so I left.', nps: 6 };

const verdict = (over: Partial<Verdict> = {}): Verdict => ({ wouldBuy: Buy.Yes, wouldSignUp: true, needFit: 4, price: null, trust: 4, topObjection: 'Price', changeMyMind: 'x', quote: 'q', nps: 8, ...over });

describe('parseVerdict', () => {
  it('reads the verdict an agent sends', () => {
    expect(parseVerdict(wire)).toEqual({ wouldBuy: Buy.Maybe, wouldSignUp: false, needFit: 4, price: { reaction: Price.Expensive, reason: '39 a month for a team of two' }, trust: 3, topObjection: 'No price on the home page', changeMyMind: 'A free plan', quote: wire.quote, nps: 6 });
  });

  it('allows no price reaction when no price was seen', () => {
    const { price_reaction: _, ...rest } = wire;

    expect(parseVerdict(rest)?.price).toBeNull();
  });

  it('accepts a boolean for would_sign_up', () => {
    expect(parseVerdict({ ...wire, would_sign_up: true })?.wouldSignUp).toBe(true);
  });

  it('refuses a missing field, a rating out of range, a bad nps or a price without a reason', () => {
    expect(parseVerdict({ ...wire, quote: '' })).toBeNull();
    expect(parseVerdict({ ...wire, need_fit: 6 })).toBeNull();
    expect(parseVerdict({ ...wire, trust: 0 })).toBeNull();
    expect(parseVerdict({ ...wire, nps: 11 })).toBeNull();
    expect(parseVerdict({ ...wire, would_buy: 'definitely' })).toBeNull();
    expect(parseVerdict({ ...wire, price_reaction: { reaction: 'cheap' } })).toBeNull();
    expect(parseVerdict('yes')).toBeNull();
  });
});

describe('aggregateOf', () => {
  it('counts buy intent, averages need fit and nps and finds the most common objection', () => {
    const all = aggregateOf([verdict(), verdict({ wouldBuy: Buy.No, needFit: 2, nps: 3 }), verdict({ wouldBuy: Buy.No, topObjection: 'Price', needFit: 3, nps: 4 }), verdict({ wouldBuy: Buy.Maybe, topObjection: 'Trust' })]);

    expect(all.buy).toEqual({ yes: 1, maybe: 1, no: 2 });
    expect(all.needFit).toBe(3.3);
    expect(all.nps).toBe(5.8);
    expect(all.objection).toBe('Price');
    expect(all.count).toBe(4);
  });

  it('has no averages without verdicts', () => {
    expect(aggregateOf([])).toMatchObject({ needFit: null, nps: null, objection: null, count: 0 });
  });
});

describe('empty objections', () => {
  it('treats none-style answers as no objection', () => {
    expect(['None', 'none.', 'None really', 'No objections', 'N/A', 'nothing', ' '].map(hasObjection)).toEqual([false, false, false, false, false, false, false]);
    expect(['None, it did what I came for', 'None. Everything worked', 'Nothing, it was clear', 'No objections, looks good'].map(hasObjection)).toEqual([false, false, false, false]);
    expect(hasObjection('Nothing on the page says what it costs')).toBe(true);
    expect(hasObjection('No price on the home page')).toBe(true);
  });

  it('keeps them out of the aggregate', () => {
    const all = aggregateOf([verdict({ topObjection: 'None' }), verdict({ topObjection: 'None' }), verdict({ topObjection: 'Price' })]);

    expect(all.objection).toBe('Price');
    expect(aggregateOf([verdict({ topObjection: 'None.' })]).objection).toBeNull();
  });
});
