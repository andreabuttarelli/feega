import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLAN_CREDITS_PER_EURO, TOP_UPS, TOP_UP_CREDITS_PER_EURO } from './credit-ladder';
import { ADD_ON_PLANS, AddOnKind, Availability, LOOKUP_PREFIX, PlanChange, changeBetween, planForLookupKey, plansOf, sellable } from './credit-plans';

describe('the monthly plan table', () => {
  it('sells AI credits at 20, 50 and 100 and Cloud compute at 25, 50 and 100', () => {
    expect(plansOf(AddOnKind.AiCredits).map((plan) => plan.price)).toEqual([20, 50, 100]);
    expect(plansOf(AddOnKind.Compute).map((plan) => plan.price)).toEqual([25, 50, 100]);
  });

  it('gives plans 100 credits per euro and top-ups 60, so a plan always costs less per credit', () => {
    expect(new Set(TOP_UPS.map((pack) => pack.credits / pack.price))).toEqual(new Set([TOP_UP_CREDITS_PER_EURO]));
    expect(TOP_UPS.map((pack) => pack.credits)).toEqual([600, 1200, 3000]);
    for (const plan of plansOf(AddOnKind.AiCredits)) {
      expect(plan.credits / plan.price).toBe(PLAN_CREDITS_PER_EURO);
    }
    expect(TOP_UP_CREDITS_PER_EURO).toBeLessThan(PLAN_CREDITS_PER_EURO);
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
