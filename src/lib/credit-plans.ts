import { MachineSize } from './machine-rates';
import { CreditCurrency, PLAN_CREDITS_PER_UNIT } from './credit-ladder';

export enum AddOnKind {
  AiCredits = 'ai_credits'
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
  [AddOnKind.AiCredits]: 'feega_credits_'
};

type LookupKeys = { eur: string; usd: string };

export type Entitlement = { hoursPerDay: number; machines: number; people: number; size: MachineSize };

export type CreditPlan = { id: string; kind: AddOnKind.AiCredits; price: number; lookupKeys: LookupKeys; credits: number; creditsIn: Record<CreditCurrency, number>; entitlement: Entitlement };

export type AddOnPlan = CreditPlan;

const lookupKeys = (kind: AddOnKind, price: number): LookupKeys => ({
  eur: `${LOOKUP_PREFIX[kind]}${price}_eur`,
  usd: `${LOOKUP_PREFIX[kind]}${price}_usd`
});

export const ENTITLEMENT_OF_PRICE: Record<number, Entitlement> = {
  20: { hoursPerDay: 12, machines: 2, people: 3, size: MachineSize.TwoCpuFourGb },
  50: { hoursPerDay: 18, machines: 3, people: 5, size: MachineSize.FourCpuEightGb },
  100: { hoursPerDay: 24, machines: 4, people: 10, size: MachineSize.FourCpuSixteenGb }
};

const creditPlan = (price: number): CreditPlan => ({
  entitlement: ENTITLEMENT_OF_PRICE[price],
  id: `credits_${price}`,
  kind: AddOnKind.AiCredits,
  price,
  credits: price * PLAN_CREDITS_PER_UNIT[CreditCurrency.Eur],
  creditsIn: { [CreditCurrency.Eur]: price * PLAN_CREDITS_PER_UNIT[CreditCurrency.Eur], [CreditCurrency.Usd]: price * PLAN_CREDITS_PER_UNIT[CreditCurrency.Usd] },
  lookupKeys: lookupKeys(AddOnKind.AiCredits, price)
});

export const ADD_ON_PLANS: readonly AddOnPlan[] = [20, 50, 100].map(creditPlan);

export const plansOf = (kind: AddOnKind): readonly CreditPlan[] => ADD_ON_PLANS.filter((plan) => plan.kind === kind);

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

export const STORE_PLAN_PRICE: Readonly<Record<string, number>> = {
  'app.feega.mobile.credits.s.monthly': 20,
  'app.feega.mobile.credits.m.monthly': 50,
  'app.feega.mobile.credits.l.monthly': 100
};
