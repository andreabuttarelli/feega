import { AddOnKind, PlanChange, changeBetween, sellable, type AddOnPlan, type CreditPlan } from '$lib/credit-plans';
import type { Currency } from '../../../../packages/pricing/src/currency';
import { AddOnState, addOnView, type AddOnStore, type AddOnView } from './addon-subscription';
import { grantOf, type PlanInvoice } from './plan-invoices';
import type { PlanLedger } from './plan-ledger';

export enum PlanRefusal {
  NotSellable = 'not_sellable',
  AlreadySubscribed = 'already_subscribed',
  NoSubscription = 'no_subscription',
  UnknownPlan = 'unknown_plan',
  SamePlan = 'same_plan',
  PaymentFailed = 'payment_failed',
  NotEnding = 'not_ending'
}

export class PlanRefused extends Error {
  constructor(readonly refusal: PlanRefusal) {
    super(refusal);
  }
}

export enum PlanOutcome {
  Upgraded = 'upgraded',
  Scheduled = 'scheduled',
  Kept = 'kept'
}

export type PlanChanged = { outcome: PlanOutcome.Upgraded; credits: number } | { outcome: PlanOutcome.Scheduled; effectiveAt: string | null } | { outcome: PlanOutcome.Kept };

export type CheckoutRequest = { orgId: string; customerId: string; plan: CreditPlan; currency: Currency; successUrl: string; cancelUrl: string };

export type PlanStripe = {
  checkout: (request: CheckoutRequest) => Promise<string>;
  upgrade: (subscription: AddOnView, plan: CreditPlan) => Promise<PlanInvoice | null>;
  scheduleDowngrade: (subscription: AddOnView, plan: CreditPlan) => Promise<void>;
  releaseSchedule: (subscription: AddOnView) => Promise<void>;
  cancelAtPeriodEnd: (subscriptionId: string) => Promise<void>;
  resume: (subscriptionId: string) => Promise<void>;
};

export type PlanDeps = { store: AddOnStore; stripe: PlanStripe; ledger: Pick<PlanLedger, 'grantMonthly'> };

const KIND = AddOnKind.AiCredits;

async function currentOf(deps: PlanDeps, orgId: string): Promise<AddOnView> {
  const view = addOnView(await deps.store.ofOrg(orgId, KIND));
  if (!view) {
    throw new PlanRefused(PlanRefusal.NoSubscription);
  }

  return view;
}

function sellableOrRefuse(plan: AddOnPlan): CreditPlan {
  if (!sellable(plan)) {
    throw new PlanRefused(PlanRefusal.NotSellable);
  }

  return plan;
}

export async function startPlan(deps: PlanDeps, request: Omit<CheckoutRequest, 'plan'> & { plan: AddOnPlan }): Promise<string> {
  const plan = sellableOrRefuse(request.plan);
  if (await deps.store.ofOrg(request.orgId, KIND)) {
    throw new PlanRefused(PlanRefusal.AlreadySubscribed);
  }

  return deps.stripe.checkout({ ...request, plan });
}

async function moveUp(deps: PlanDeps, view: AddOnView, plan: CreditPlan): Promise<PlanChanged> {
  if (view.scheduleId) {
    await deps.stripe.releaseSchedule(view);
  }

  const invoice = await deps.stripe.upgrade(view, plan);
  const grant = invoice ? grantOf(invoice) : null;
  if (!grant) {
    return { outcome: PlanOutcome.Upgraded, credits: 0 };
  }

  await deps.ledger.grantMonthly(grant.orgId, grant.credits, grant.invoiceId, grant.periodEnd);

  return { outcome: PlanOutcome.Upgraded, credits: grant.credits };
}

async function moveDown(deps: PlanDeps, view: AddOnView, plan: CreditPlan): Promise<PlanChanged> {
  await deps.stripe.scheduleDowngrade(view, plan);

  return { outcome: PlanOutcome.Scheduled, effectiveAt: view.renewsAt };
}

async function keep(deps: PlanDeps, view: AddOnView): Promise<PlanChanged> {
  if (!view.scheduleId) {
    throw new PlanRefused(PlanRefusal.SamePlan);
  }

  await deps.stripe.releaseSchedule(view);

  return { outcome: PlanOutcome.Kept };
}

const MOVES: Record<PlanChange, (deps: PlanDeps, view: AddOnView, plan: CreditPlan) => Promise<PlanChanged>> = {
  [PlanChange.Up]: moveUp,
  [PlanChange.Down]: moveDown,
  [PlanChange.Same]: (deps, view) => keep(deps, view)
};

export async function changePlan(deps: PlanDeps, orgId: string, wanted: AddOnPlan): Promise<PlanChanged> {
  const plan = sellableOrRefuse(wanted);
  const view = await currentOf(deps, orgId);
  if (view.state === AddOnState.PastDue) {
    throw new PlanRefused(PlanRefusal.PaymentFailed);
  }
  if (!view.plan) {
    throw new PlanRefused(PlanRefusal.UnknownPlan);
  }

  return MOVES[changeBetween(view.plan, plan)](deps, view, plan);
}

export async function cancelPlan(deps: PlanDeps, orgId: string): Promise<void> {
  await deps.stripe.cancelAtPeriodEnd((await currentOf(deps, orgId)).id);
}

export async function resumePlan(deps: PlanDeps, orgId: string): Promise<void> {
  const view = await currentOf(deps, orgId);
  if (view.state !== AddOnState.Ending) {
    throw new PlanRefused(PlanRefusal.NotEnding);
  }

  await deps.stripe.resume(view.id);
}
