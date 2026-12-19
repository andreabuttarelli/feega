import { Currency } from './currency';

export enum CloudInterval {
  Monthly = 'monthly',
  Annual = 'annual'
}

export type CloudIntervalName = `${CloudInterval}`;

export type EditorPrice = { perMonth: number; perYear: number };

const MONTHS_PER_YEAR = 12;
const PERCENT = 100;
const MONTHLY_PER_EDITOR = 15;
const ANNUAL_PER_EDITOR = 12;

const editorPrices = (monthly: number, annual: number): Record<CloudInterval, EditorPrice> => ({
  [CloudInterval.Monthly]: { perMonth: monthly, perYear: monthly * MONTHS_PER_YEAR },
  [CloudInterval.Annual]: { perMonth: annual, perYear: annual * MONTHS_PER_YEAR }
});

export const PRICES: Record<Currency, Record<CloudInterval, EditorPrice>> = {
  [Currency.Eur]: editorPrices(MONTHLY_PER_EDITOR, ANNUAL_PER_EDITOR),
  [Currency.Usd]: editorPrices(MONTHLY_PER_EDITOR, ANNUAL_PER_EDITOR)
};

export const priceOf = (currency: Currency, interval: CloudInterval): EditorPrice => PRICES[currency][interval];

export const ANNUAL_SAVING_PERCENT = Math.round(
  (1 - PRICES[Currency.Eur][CloudInterval.Annual].perYear / PRICES[Currency.Eur][CloudInterval.Monthly].perYear) * PERCENT
);

const PRICE_LOCALE = 'en-US';

const formatters = new Map<Currency, Intl.NumberFormat>();

function formatterOf(currency: Currency): Intl.NumberFormat {
  const known = formatters.get(currency);
  if (known) {
    return known;
  }

  const made = new Intl.NumberFormat(PRICE_LOCALE, { style: 'currency', currency, minimumFractionDigits: 0, maximumFractionDigits: 0 });
  formatters.set(currency, made);

  return made;
}

export const formatMoney = (amount: number, currency: Currency): string => formatterOf(currency).format(amount);

const CENTS_DIGITS = 2;

export const formatMoneyExact = (amount: number, currency: Currency): string =>
  Number.isInteger(amount)
    ? formatMoney(amount, currency)
    : new Intl.NumberFormat(PRICE_LOCALE, { style: 'currency', currency, minimumFractionDigits: CENTS_DIGITS, maximumFractionDigits: CENTS_DIGITS }).format(amount);

export type PriceCopy = { monthly: string; annual: string; yearly: string };

const copyIn = (currency: Currency): PriceCopy => ({
  monthly: formatMoney(priceOf(currency, CloudInterval.Monthly).perMonth, currency),
  annual: formatMoney(priceOf(currency, CloudInterval.Annual).perMonth, currency),
  yearly: formatMoney(priceOf(currency, CloudInterval.Annual).perYear, currency)
});

export const priceCopy = (currency: Currency): PriceCopy => copyIn(currency);

const joined = (pick: (copy: PriceCopy) => string): string => Object.values(Currency).map((currency) => pick(copyIn(currency))).join(' or ');

export const priceCopyAny = (): PriceCopy => ({
  monthly: joined((copy) => copy.monthly),
  annual: joined((copy) => copy.annual),
  yearly: joined((copy) => copy.yearly)
});
