import { ADD_ON_PLANS } from './credit-plans';
import { Currency } from '../../packages/pricing/src/currency';
import { formatMoney } from '../../packages/pricing/src/prices';

const CHEAPEST = Math.min(...ADD_ON_PLANS.map((plan) => plan.price));

export const cloudFrom = (currency: Currency): string => formatMoney(CHEAPEST, currency);

export const cloudFromAny = (): string => Object.values(Currency).map(cloudFrom).join(' or ');
