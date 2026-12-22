import { describe, expect, it } from 'vitest';
import { CreditCurrency, topUpsIn } from './credit-ladder';
import { AddOnKind, plansOf } from './credit-plans';
import { Access, accessOf, editorAccessOf, RECOMMENDED_PLAN_PRICE, Square, columnsOf, daysUntil, perThousand, smallEdits, squaresOf, usageOf } from './credits-view';

describe('what a team can do when its plan has a problem', () => {
  const ok = { paymentFailed: false, planEnded: false, editors: 3, seatsPaid: 3 };

  it.each([
    ['everything in order', ok, Access.Full],
    ['a failed payment', { ...ok, paymentFailed: true }, Access.ReadAndExport],
    ['a plan that ended', { ...ok, planEnded: true }, Access.ReadAndExport],
    ['more editors than paid seats', { ...ok, editors: 5 }, Access.ReadOnly],
    ['a free team with editors', { ...ok, seatsPaid: 0, editors: 2 }, Access.Full]
  ])('%s', (_name, input, access) => {
    expect(accessOf(input)).toBe(access);
  });
});

describe('what one editor can do when the team has more editors than seats', () => {
  const over = { paymentFailed: false, planEnded: false, editors: 4, seatsPaid: 2 };

  it.each([
    ['the owner, even last', { rank: 4, isOwner: true }, Access.Full],
    ['the first editor', { rank: 1, isOwner: false }, Access.Full],
    ['the second editor', { rank: 2, isOwner: false }, Access.Full],
    ['the third, joined later', { rank: 3, isOwner: false }, Access.ReadOnly],
    ['the newest', { rank: 4, isOwner: false }, Access.ReadOnly]
  ])('%s', (_name, who, access) => {
    expect(editorAccessOf(over, who)).toBe(access);
  });

  it('keeps everyone to read and export after a failed payment, the owner too', () => {
    expect(editorAccessOf({ ...over, paymentFailed: true }, { rank: 1, isOwner: true })).toBe(Access.ReadAndExport);
  });
});

describe('what a plan buys, in small edits', () => {
  it('counts about 790 small edits for 2,000 credits, rounded to ten', () => {
    expect(smallEdits(2000)).toBe(790);
    expect(smallEdits(5000)).toBe(1980);
    expect(smallEdits(10000)).toBe(3950);
  });
});

describe('the price of 1,000 credits', () => {
  it('is 10 on a euro plan, 11.11 on a dollar plan, and dearer on every top up', () => {
    for (const plan of plansOf(AddOnKind.AiCredits)) {
      expect(perThousand(plan.price, plan.creditsIn[CreditCurrency.Eur])).toBe(10);
      expect(perThousand(plan.price, plan.creditsIn[CreditCurrency.Usd])).toBeCloseTo(11.11, 2);
    }
    for (const pack of topUpsIn(CreditCurrency.Eur)) {
      expect(perThousand(pack.price, pack.credits)).toBeCloseTo(16.67, 2);
    }
    for (const pack of topUpsIn(CreditCurrency.Usd)) {
      expect(perThousand(pack.price, pack.credits)).toBeCloseTo(18.52, 2);
    }
  });
});

describe('the usage of the month', () => {
  it('splits the plan credits into used and left, never below zero or past the plan', () => {
    expect(usageOf(5000, 3100)).toEqual({ used: 1900, left: 3100, usedPercent: 38 });
    expect(usageOf(5000, 6000)).toEqual({ used: 0, left: 5000, usedPercent: 0 });
    expect(usageOf(5000, 0)).toEqual({ used: 5000, left: 0, usedPercent: 100 });
  });
});

describe('days until the renewal', () => {
  it('counts whole days, today at zero', () => {
    const now = new Date('2027-01-01T10:00:00.000Z');

    expect(daysUntil('2027-01-23T12:00:00.000Z', now)).toBe(22);
    expect(daysUntil('2026-12-01T00:00:00.000Z', now)).toBe(0);
    expect(daysUntil(null, now)).toBeNull();
  });

  it('recommends the middle plan', () => {
    expect(RECOMMENDED_PLAN_PRICE).toBe(50);
  });
});

describe('the squares, one for 100 credits', () => {
  it('lights what is left and darkens what is used, with a half square', () => {
    const squares = squaresOf(5000, 3150);

    expect(squares).toHaveLength(50);
    expect(squares.filter((square) => square === Square.Used)).toHaveLength(18);
    expect(squares[18]).toBe(0.5);
    expect(squares.filter((square) => square === Square.Left)).toHaveLength(31);
  });

  it('tells the squares used by AI from the ones used by machines, in the order of their share', () => {
    const squares = squaresOf(5000, 3150, { ai: 1300, machines: 550 });

    expect(squares.filter((square) => square === Square.UsedAi)).toHaveLength(13);
    expect(squares.filter((square) => square === Square.UsedMachine)).toHaveLength(5);
    expect(squares.filter((square) => square === Square.Used)).toHaveLength(0);
    expect(squares.slice(0, 13).every((square) => square === Square.UsedAi)).toBe(true);
  });

  it('leaves the used squares plain when nothing says what used them', () => {
    expect(squaresOf(5000, 3150, { ai: 0, machines: 0 }).filter((square) => square === Square.Used)).toHaveLength(18);
  });

  it('keeps every square lit when the balance is over the plan', () => {
    expect(squaresOf(2000, 2600).every((square) => square === Square.Left)).toBe(true);
    expect(squaresOf(2000, 2600)).toHaveLength(20);
  });

  it('has a hundred squares for a plan of 10,000 and lays them in rows of at most 25', () => {
    expect(squaresOf(10000, 10000)).toHaveLength(100);
    expect(columnsOf(100)).toBe(25);
    expect(columnsOf(50)).toBe(25);
    expect(columnsOf(18)).toBe(9);
  });
});
