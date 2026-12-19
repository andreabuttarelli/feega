import { env } from '$env/dynamic/private';
import { Currency } from '../../../packages/pricing/src/currency';
import { CloudInterval } from '../../../packages/pricing/src/prices';

const PRICE_ENV: Record<Currency, Record<CloudInterval, () => string | undefined>> = {
  [Currency.Eur]: {
    [CloudInterval.Monthly]: () => env.STRIPE_PRICE_CLOUD_MONTHLY,
    [CloudInterval.Annual]: () => env.STRIPE_PRICE_CLOUD_ANNUAL
  },
  [Currency.Usd]: {
    [CloudInterval.Monthly]: () => env.STRIPE_PRICE_CLOUD_MONTHLY_USD,
    [CloudInterval.Annual]: () => env.STRIPE_PRICE_CLOUD_ANNUAL_USD
  }
};

const INTERVALS = Object.values(CloudInterval);

export const cloudPriceFor = (currency: Currency, interval: CloudInterval): string | undefined => PRICE_ENV[currency][interval]() || undefined;

export const allCloudPriceIds = (): string[] =>
  Object.values(Currency).flatMap((currency) => INTERVALS.map((interval) => cloudPriceFor(currency, interval))).filter((id): id is string => Boolean(id));

const fullyPriced = (currency: Currency): boolean => INTERVALS.every((interval) => cloudPriceFor(currency, interval));

export const sellableCurrencies = (): Currency[] => [Currency.Eur, ...(fullyPriced(Currency.Usd) ? [Currency.Usd] : [])];

export const intervalOfPriceId = (priceId: string): CloudInterval | null =>
  INTERVALS.find((interval) => Object.values(Currency).some((currency) => cloudPriceFor(currency, interval) === priceId)) ?? null;
