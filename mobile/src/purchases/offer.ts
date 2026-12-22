export type StoreProduct = {
  identifier: string;
  priceString: string;
  subscriptionPeriod: string | null;
  introPrice: { price: number; cycles: number; periodUnit: string; periodNumberOfUnits: number } | null;
};

export type Offer = { trial: string | null; trialEnds: Date | null; price: string; button: string; terms: string };

const SUBSCRIBE = 'Subscribe';
const DAYS_A_WEEK = 7;
const PERIOD = /^P(\d+)([DWMY])$/;

const UNIT_OF_LETTER: Record<string, string> = { D: 'day', W: 'week', M: 'month', Y: 'year' };

const counted = (count: number, unit: string): string => `${count} ${unit}${count === 1 ? '' : 's'}`;

const billingOf = (period: string | null): string => {
  const [, count, letter] = period?.match(PERIOD) ?? [];
  if (!count) {
    return '';
  }

  const unit = UNIT_OF_LETTER[letter];

  return Number(count) === 1 ? ` a ${unit}` : ` every ${counted(Number(count), unit)}`;
};

type Length = { count: number; unit: string };

function trialOf({ introPrice }: StoreProduct): Length | null {
  if (!introPrice || introPrice.price !== 0) {
    return null;
  }

  const count = introPrice.periodNumberOfUnits * Math.max(1, introPrice.cycles);
  const unit = introPrice.periodUnit.toLowerCase();

  return unit === 'week' ? { count: count * DAYS_A_WEEK, unit: 'day' } : { count, unit };
}

const endOf = ({ count, unit }: Length, now: Date): Date => {
  const end = new Date(now);
  const set = { day: () => end.setDate(end.getDate() + count), month: () => end.setMonth(end.getMonth() + count), year: () => end.setFullYear(end.getFullYear() + count) }[unit];
  set?.();

  return end;
};

export const priceOf = (product: StoreProduct): string => `${product.priceString}${billingOf(product.subscriptionPeriod)}`;

export function offerOf(product: StoreProduct, eligible: boolean, cancelAt: string, now: Date = new Date()): Offer {
  const price = priceOf(product);
  const cancel = `Cancel any time in ${cancelAt}.`;
  const trial = eligible ? trialOf(product) : null;
  if (!trial) {
    return { trial: null, trialEnds: null, price, button: SUBSCRIBE, terms: `${price}. ${cancel}` };
  }

  const length = counted(trial.count, trial.unit);

  return { trial: length, trialEnds: endOf(trial, now), price, button: `Start ${trial.count} ${trial.unit} free trial`, terms: `Free for ${length}, then ${price}. ${cancel}` };
}
