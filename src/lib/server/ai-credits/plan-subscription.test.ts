import { CreditCurrency } from '$lib/credit-ladder';
import { describe, expect, it, vi } from 'vitest';
import { AddOnKind, plansOf, type CreditPlan } from '$lib/credit-plans';
import { Currency } from '../../../../packages/pricing/src/currency';
import { AddOnState, addOnView, type AddOnRow, type AddOnStore } from './addon-subscription';
import { InvoiceReason, type PlanInvoice } from './plan-invoices';
import { PlanOutcome, PlanRefusal, PlanRefused, cancelPlan, changePlan, resumePlan, startPlan, type PlanDeps, type PlanStripe } from './plan-subscription';

const [SMALL, MIDDLE, LARGE] = plansOf(AddOnKind.AiCredits) as readonly CreditPlan[];
const ORG = 'org-1';
const PERIOD_END = '2027-01-23T12:00:00.000Z';

const row = (over: Partial<AddOnRow> = {}): AddOnRow => ({
  org_id: ORG,
  kind: AddOnKind.AiCredits,
  id: 'sub_credits',
  customer_id: 'cus_1',
  status: 'active',
  item_id: 'si_credits',
  price_id: 'price_small',
  price_lookup_key: SMALL.lookupKeys.eur,
  currency: 'eur',
  billing_interval: 'month',
  item_quantity: 1,
  cancel_at: null,
  cancel_at_period_end: false,
  period_end: PERIOD_END,
  payment_failed_at: null,
  schedule_id: null,
  pending_price_id: null,
  pending_lookup_key: null,
  synced_at: '2026-12-23T00:00:00.000Z',
  ...over
});

const storeOf = (credits: AddOnRow | null): AddOnStore & { asked: AddOnKind[] } => {
  const asked: AddOnKind[] = [];

  return {
    asked,
    ofOrg: async (_org, kind) => {
      asked.push(kind);

      return kind === AddOnKind.AiCredits ? credits : null;
    },
    all: async () => (credits ? [credits] : [])
  };
};

const upgradeInvoice = (over: Partial<PlanInvoice> = {}): PlanInvoice => ({
  id: 'in_up',
  orgId: ORG,
  plan: LARGE,
  currency: CreditCurrency.Eur,
  reason: InvoiceReason.Update,
  paid: true,
  amountPaid: 9760,
  totalExcludingTax: 8000,
  prorationNet: 8000,
  periodEnd: new Date(PERIOD_END),
  ...over
});

const depsOf = (credits: AddOnRow | null, over: Partial<PlanStripe> = {}) => {
  const stripe = {
    checkout: vi.fn(async () => 'https://checkout.test/c'),
    upgrade: vi.fn(async () => upgradeInvoice()),
    scheduleDowngrade: vi.fn(async () => undefined),
    releaseSchedule: vi.fn(async () => undefined),
    cancelAtPeriodEnd: vi.fn(async () => undefined),
    resume: vi.fn(async () => undefined),
    ...over
  } satisfies PlanStripe;
  const ledger = { grantMonthly: vi.fn(async () => true) };
  const store = storeOf(credits);
  const deps: PlanDeps = { store, stripe, ledger };

  return { deps, stripe, ledger, store };
};

const refusal = async (promise: Promise<unknown>): Promise<PlanRefusal | null> => {
  try {
    await promise;
  } catch (e) {
    return e instanceof PlanRefused ? e.refusal : null;
  }

  return null;
};

const START = { orgId: ORG, customerId: 'cus_1', currency: Currency.Eur, successUrl: 'https://feega.test/ok', cancelUrl: 'https://feega.test/no' };

describe('reading a credits subscription from its synced row', () => {
  it('knows the plan from the price lookup key in either currency', () => {
    expect(addOnView(row())?.plan).toBe(SMALL);
    expect(addOnView(row({ price_lookup_key: MIDDLE.lookupKeys.usd, currency: 'usd' }))?.plan).toBe(MIDDLE);
  });

  it('says active, past due, or ending at the period end', () => {
    expect(addOnView(row())?.state).toBe(AddOnState.Active);
    expect(addOnView(row({ status: 'trialing' }))?.state).toBe(AddOnState.Active);
    expect(addOnView(row({ status: 'past_due', payment_failed_at: '2026-12-22T00:00:00.000Z' }))?.state).toBe(AddOnState.PastDue);
    expect(addOnView(row({ status: 'unpaid' }))?.state).toBe(AddOnState.PastDue);
    expect(addOnView(row({ cancel_at_period_end: true }))).toMatchObject({ state: AddOnState.Ending, endsAt: PERIOD_END });
  });

  it('shows a downgrade that waits for the next period', () => {
    const view = addOnView(row({ schedule_id: 'sub_sched_1', pending_price_id: 'price_x', pending_lookup_key: SMALL.lookupKeys.eur, price_lookup_key: LARGE.lookupKeys.eur }));

    expect(view).toMatchObject({ plan: LARGE, pendingPlan: SMALL, scheduleId: 'sub_sched_1' });
  });

  it('reads a subscription whose price is not in the table as having no plan', () => {
    expect(addOnView(row({ price_lookup_key: 'feega_credits_999_eur' }))?.plan).toBeNull();
  });
});

describe('subscribing', () => {
  it('opens a checkout for the chosen plan and currency, for this team and customer', async () => {
    const { deps, stripe } = depsOf(null);

    expect(await startPlan(deps, { ...START, plan: MIDDLE })).toBe('https://checkout.test/c');
    expect(stripe.checkout).toHaveBeenCalledWith({ ...START, plan: MIDDLE });
  });

  it('works for a team that has no Pro, and asks only about the credits subscription', async () => {
    const { deps, store } = depsOf(null);

    await startPlan(deps, { ...START, plan: SMALL });

    expect(store.asked).toEqual([AddOnKind.AiCredits]);
  });

  it('refuses a plan that is coming soon', async () => {
    const compute = plansOf(AddOnKind.Compute)[0];
    const { deps, stripe } = depsOf(null);

    expect(await refusal(startPlan(deps, { ...START, plan: compute }))).toBe(PlanRefusal.NotSellable);
    expect(stripe.checkout).not.toHaveBeenCalled();
  });

  it('refuses a second credits subscription and points to changing the plan', async () => {
    const { deps, stripe } = depsOf(row());

    expect(await refusal(startPlan(deps, { ...START, plan: LARGE }))).toBe(PlanRefusal.AlreadySubscribed);
    expect(stripe.checkout).not.toHaveBeenCalled();
  });
});

describe('changing the plan', () => {
  it('moves up at once and grants the difference that was charged, once', async () => {
    const { deps, stripe, ledger } = depsOf(row());

    const outcome = await changePlan(deps, ORG, LARGE);

    expect(stripe.upgrade).toHaveBeenCalledWith(expect.objectContaining({ id: 'sub_credits', itemId: 'si_credits' }), LARGE);
    expect(ledger.grantMonthly).toHaveBeenCalledWith(ORG, 8000, 'in_up', new Date(PERIOD_END));
    expect(outcome).toEqual({ outcome: PlanOutcome.Upgraded, credits: 8000 });
  });

  it('moves up without granting when Stripe has not charged yet', async () => {
    const { deps, ledger } = depsOf(row(), { upgrade: vi.fn(async () => null) });

    expect(await changePlan(deps, ORG, LARGE)).toEqual({ outcome: PlanOutcome.Upgraded, credits: 0 });
    expect(ledger.grantMonthly).not.toHaveBeenCalled();
  });

  it('releases a waiting downgrade before moving up', async () => {
    const { deps, stripe } = depsOf(row({ price_lookup_key: MIDDLE.lookupKeys.eur, schedule_id: 'sub_sched_1', pending_lookup_key: SMALL.lookupKeys.eur, pending_price_id: 'price_s' }));

    await changePlan(deps, ORG, LARGE);

    expect(stripe.releaseSchedule).toHaveBeenCalledWith(expect.objectContaining({ scheduleId: 'sub_sched_1' }));
  });

  it('moves down at the next period and grants nothing now', async () => {
    const { deps, stripe, ledger } = depsOf(row({ price_lookup_key: LARGE.lookupKeys.eur }));

    expect(await changePlan(deps, ORG, SMALL)).toEqual({ outcome: PlanOutcome.Scheduled, effectiveAt: PERIOD_END });
    expect(stripe.scheduleDowngrade).toHaveBeenCalledWith(expect.objectContaining({ id: 'sub_credits' }), SMALL);
    expect(stripe.upgrade).not.toHaveBeenCalled();
    expect(ledger.grantMonthly).not.toHaveBeenCalled();
  });

  it('cancels a waiting downgrade when the customer picks the current plan again', async () => {
    const { deps, stripe } = depsOf(row({ price_lookup_key: LARGE.lookupKeys.eur, schedule_id: 'sub_sched_1', pending_lookup_key: SMALL.lookupKeys.eur, pending_price_id: 'price_s' }));

    expect(await changePlan(deps, ORG, LARGE)).toEqual({ outcome: PlanOutcome.Kept });
    expect(stripe.releaseSchedule).toHaveBeenCalledTimes(1);
  });

  it('refuses the plan the customer already has when nothing waits', async () => {
    const { deps } = depsOf(row());

    expect(await refusal(changePlan(deps, ORG, SMALL))).toBe(PlanRefusal.SamePlan);
  });

  it('refuses a change while the last payment has failed', async () => {
    const { deps, stripe } = depsOf(row({ status: 'past_due' }));

    expect(await refusal(changePlan(deps, ORG, LARGE))).toBe(PlanRefusal.PaymentFailed);
    expect(stripe.upgrade).not.toHaveBeenCalled();
  });

  it('refuses a change to a plan that is coming soon, or when there is no subscription', async () => {
    const compute = plansOf(AddOnKind.Compute)[0];

    expect(await refusal(changePlan(depsOf(row()).deps, ORG, compute))).toBe(PlanRefusal.NotSellable);
    expect(await refusal(changePlan(depsOf(null).deps, ORG, LARGE))).toBe(PlanRefusal.NoSubscription);
  });
});

describe('cancelling and resuming', () => {
  it('cancels at the end of the period, on the credits subscription only', async () => {
    const { deps, stripe, store } = depsOf(row());

    await cancelPlan(deps, ORG);

    expect(stripe.cancelAtPeriodEnd).toHaveBeenCalledWith('sub_credits');
    expect(store.asked).toEqual([AddOnKind.AiCredits]);
  });

  it('resumes a subscription that was going to end', async () => {
    const { deps, stripe } = depsOf(row({ cancel_at_period_end: true }));

    await resumePlan(deps, ORG);

    expect(stripe.resume).toHaveBeenCalledWith('sub_credits');
  });

  it('refuses to cancel or resume what does not exist', async () => {
    expect(await refusal(cancelPlan(depsOf(null).deps, ORG))).toBe(PlanRefusal.NoSubscription);
    expect(await refusal(resumePlan(depsOf(null).deps, ORG))).toBe(PlanRefusal.NoSubscription);
  });

  it('does not resume what is not ending', async () => {
    const { deps, stripe } = depsOf(row());

    expect(await refusal(resumePlan(deps, ORG))).toBe(PlanRefusal.NotEnding);
    expect(stripe.resume).not.toHaveBeenCalled();
  });
});
