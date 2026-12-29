export const CREDITS_PER_USD_GRANT = 100;

export enum CreditCurrency {
  Eur = 'eur',
  Usd = 'usd'
}

export const PLAN_CREDITS_PER_UNIT: Record<CreditCurrency, number> = { [CreditCurrency.Eur]: 100, [CreditCurrency.Usd]: 90 };

export const TOP_UP_CREDITS_PER_UNIT: Record<CreditCurrency, number> = { [CreditCurrency.Eur]: 60, [CreditCurrency.Usd]: 54 };

const CURRENCIES = Object.values(CreditCurrency);

export const PLAN_CURRENCY = 'eur';

export type Plan = { price: number; credits: number; lookupKey: string };

export type TopUp = { price: number; credits: number; currency: CreditCurrency };

const monthlyLookupKey = (price: number) => `feega_monthly_${price}`;

export const PLAN: Plan = { price: 9, credits: 500, lookupKey: monthlyLookupKey(9) };

export const FREE_EDITOR_SEATS = 1;

const TOP_UP_PRICES = [10, 20, 50];

export const topUpsIn = (currency: CreditCurrency): readonly TopUp[] => TOP_UP_PRICES.map((price) => ({ price, credits: price * TOP_UP_CREDITS_PER_UNIT[currency], currency }));

export const TOP_UPS: readonly TopUp[] = topUpsIn(CreditCurrency.Eur);

export const TOP_UPS_ON: boolean = false;

export const topUpsOnSale = (currency: CreditCurrency): readonly TopUp[] => (TOP_UPS_ON ? topUpsIn(currency) : []);

export const RETIRED_PLANS: readonly Plan[] = [8, 16, 32, 64, 128, 256].map((price) => ({
  price,
  credits: price * CREDITS_PER_USD_GRANT,
  lookupKey: monthlyLookupKey(price)
}));

export const topUpFor = (credits: number): TopUp | undefined => CURRENCIES.flatMap(topUpsIn).find((topUp) => topUp.credits === credits);

export const creditCurrencyOf = (code: string | null | undefined): CreditCurrency => (code?.toLowerCase() === CreditCurrency.Usd ? CreditCurrency.Usd : CreditCurrency.Eur);

export const planForLookupKey = (lookupKey: string | null | undefined): Plan | undefined =>
  [PLAN, ...RETIRED_PLANS].find((plan) => plan.lookupKey === lookupKey);

export const FREE_ORGS_PER_USER = 2;
