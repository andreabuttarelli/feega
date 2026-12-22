import { CreditCurrency, PLAN_CREDITS_PER_UNIT } from './credit-ladder';

export enum AddOnKind {
  AiCredits = 'ai_credits',
  Compute = 'compute'
}

export enum Availability {
  Available = 'available',
  ComingSoon = 'coming_soon'
}

export enum AddOnState {
  Active = 'active',
  Ending = 'ending',
  PastDue = 'past_due'
}

export enum PlanChange {
  Up = 'up',
  Down = 'down',
  Same = 'same'
}

export const LOOKUP_PREFIX: Record<AddOnKind, string> = {
  [AddOnKind.AiCredits]: 'feega_credits_',
  [AddOnKind.Compute]: 'feega_compute_'
};

type LookupKeys = { eur: string; usd: string };

type PlanBase = { id: string; price: number; lookupKeys: LookupKeys };

export type CreditPlan = PlanBase & { kind: AddOnKind.AiCredits; availability: Availability.Available; credits: number; creditsIn: Record<CreditCurrency, number> };

export type ComputePlan = PlanBase & { kind: AddOnKind.Compute; availability: Availability.ComingSoon };

export type AddOnPlan = CreditPlan | ComputePlan;

const lookupKeys = (kind: AddOnKind, price: number): LookupKeys => ({
  eur: `${LOOKUP_PREFIX[kind]}${price}_eur`,
  usd: `${LOOKUP_PREFIX[kind]}${price}_usd`
});

const creditPlan = (price: number): CreditPlan => ({
  id: `credits_${price}`,
  kind: AddOnKind.AiCredits,
  availability: Availability.Available,
  price,
  credits: price * PLAN_CREDITS_PER_UNIT[CreditCurrency.Eur],
  creditsIn: { [CreditCurrency.Eur]: price * PLAN_CREDITS_PER_UNIT[CreditCurrency.Eur], [CreditCurrency.Usd]: price * PLAN_CREDITS_PER_UNIT[CreditCurrency.Usd] },
  lookupKeys: lookupKeys(AddOnKind.AiCredits, price)
});

const computePlan = (price: number): ComputePlan => ({
  id: `compute_${price}`,
  kind: AddOnKind.Compute,
  availability: Availability.ComingSoon,
  price,
  lookupKeys: lookupKeys(AddOnKind.Compute, price)
});

export const ADD_ON_PLANS: readonly AddOnPlan[] = [...[20, 50, 100].map(creditPlan), ...[25, 50, 100].map(computePlan)];

export const plansOf = <K extends AddOnKind>(kind: K): readonly Extract<AddOnPlan, { kind: K }>[] =>
  ADD_ON_PLANS.filter((plan): plan is Extract<AddOnPlan, { kind: K }> => plan.kind === kind);

export const sellable = (plan: AddOnPlan): plan is CreditPlan => plan.availability === Availability.Available;

export const planForId = (id: unknown): AddOnPlan | undefined => ADD_ON_PLANS.find((plan) => plan.id === id);

export const planForLookupKey = (key: string | null | undefined): AddOnPlan | undefined =>
  ADD_ON_PLANS.find((plan) => plan.lookupKeys.eur === key || plan.lookupKeys.usd === key);

export const isAddOnLookupKey = (key: string | null | undefined): boolean => Object.values(LOOKUP_PREFIX).some((prefix) => !!key?.startsWith(prefix));

export function changeBetween(from: AddOnPlan, to: AddOnPlan): PlanChange {
  if (to.price === from.price) {
    return PlanChange.Same;
  }

  return to.price > from.price ? PlanChange.Up : PlanChange.Down;
}

export const creditsOf = (plan: CreditPlan, currency: CreditCurrency): number => plan.creditsIn[currency];
