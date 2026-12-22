import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CreditCurrency, PLAN_CREDITS_PER_UNIT, TOP_UP_CREDITS_PER_UNIT, topUpFor, topUpsIn } from './credit-ladder';
import { ADD_ON_PLANS, AddOnKind, Availability, LOOKUP_PREFIX, PlanChange, changeBetween, planForLookupKey, plansOf, sellable } from './credit-plans';

describe('the monthly plan table', () => {
  it('sells AI credits at 20, 50 and 100 and Cloud compute at 25, 50 and 100', () => {
    expect(plansOf(AddOnKind.AiCredits).map((plan) => plan.price)).toEqual([20, 50, 100]);
    expect(plansOf(AddOnKind.Compute).map((plan) => plan.price)).toEqual([25, 50, 100]);
  });

  it('gives plans 100 credits per euro and 90 per dollar, and top ups 60 and 54, so a plan always costs less per credit', () => {
    expect(topUpsIn(CreditCurrency.Eur).map((pack) => pack.credits)).toEqual([600, 1200, 3000]);
    expect(topUpsIn(CreditCurrency.Usd).map((pack) => pack.credits)).toEqual([540, 1080, 2700]);
    expect(plansOf(AddOnKind.AiCredits).map((plan) => plan.creditsIn[CreditCurrency.Eur])).toEqual([2000, 5000, 10000]);
    expect(plansOf(AddOnKind.AiCredits).map((plan) => plan.creditsIn[CreditCurrency.Usd])).toEqual([1800, 4500, 9000]);
    for (const currency of Object.values(CreditCurrency)) {
      expect(TOP_UP_CREDITS_PER_UNIT[currency]).toBeLessThan(PLAN_CREDITS_PER_UNIT[currency]);
    }
  });

  it('finds a top up by its credits in either currency', () => {
    expect(topUpFor(540)?.currency).toBe(CreditCurrency.Usd);
    expect(topUpFor(600)?.currency).toBe(CreditCurrency.Eur);
    expect(topUpFor(1000)).toBeUndefined();
  });

  it('puts compute on the table with no hours and no way to buy it', () => {
    for (const plan of plansOf(AddOnKind.Compute)) {
      expect(plan.availability).toBe(Availability.ComingSoon);
      expect(plan).not.toHaveProperty('hours');
      expect(plan).not.toHaveProperty('credits');
      expect(sellable(plan)).toBe(false);
    }
    expect(plansOf(AddOnKind.AiCredits).every(sellable)).toBe(true);
  });

  it('has one lookup key per plan and currency, found again from the key', () => {
    const keys = ADD_ON_PLANS.flatMap((plan) => [plan.lookupKeys.eur, plan.lookupKeys.usd]);

    expect(new Set(keys).size).toBe(keys.length);
    for (const plan of ADD_ON_PLANS) {
      expect(planForLookupKey(plan.lookupKeys.usd)).toBe(plan);
      expect(planForLookupKey(plan.lookupKeys.eur)).toBe(plan);
    }
    expect(planForLookupKey('feega_monthly_9')).toBeUndefined();
    expect(planForLookupKey(null)).toBeUndefined();
  });

  it('keeps every lookup key under the prefix the database uses to tell add-ons from Pro', () => {
    const sql = readFileSync(join(process.cwd(), 'supabase/migrations/20261223130000_feega_addon_subscriptions.sql'), 'utf8');

    for (const prefix of Object.values(LOOKUP_PREFIX)) {
      expect(sql).toContain(`'${prefix}%'`);
    }
    for (const plan of ADD_ON_PLANS) {
      expect(plan.lookupKeys.eur.startsWith(LOOKUP_PREFIX[plan.kind])).toBe(true);
    }
  });

  it('tells a move up from a move down inside one kind', () => {
    const [small, middle, large] = plansOf(AddOnKind.AiCredits);

    expect(changeBetween(small, large)).toBe(PlanChange.Up);
    expect(changeBetween(large, middle)).toBe(PlanChange.Down);
    expect(changeBetween(middle, middle)).toBe(PlanChange.Same);
  });
});
