import { ADD_ON_PLANS, creditsOf } from '../../../../../src/lib/credit-plans';
import { CreditCurrency } from '../../../../../src/lib/credit-ladder';
import { Currency } from '../../../../../packages/pricing/src/currency';
import { TRIAL_DAYS } from '../../../../../packages/pricing/src/trial';
import { formatMoney, priceCopy, type PriceCopy } from '../../../../../packages/pricing/src/prices';

export type CloudPlan = {
  name: string;
  per: string;
};

export const PLAN: CloudPlan = {
  name: 'Feega Teams',
  per: 'editor'
};

export const priceLabel = (currency: Currency): string => priceCopy(currency).monthly;

const ALL_DAY = 24;

const CLOUD_NAMES: Record<number, string> = { 20: 'Starter', 50: 'Plus', 100: 'Max' };

export type CloudCard = { name: string; price: string; lines: readonly string[] };

const CREDIT_CURRENCY: Record<Currency, CreditCurrency> = { [Currency.Eur]: CreditCurrency.Eur, [Currency.Usd]: CreditCurrency.Usd };

export const cloudCards = (currency: Currency): readonly CloudCard[] =>
  ADD_ON_PLANS.map((plan) => ({
    name: CLOUD_NAMES[plan.price],
    price: formatMoney(plan.price, currency),
    lines: [
      `${creditsOf(plan, CREDIT_CURRENCY[currency]).toLocaleString('en-US')} credits a month, for AI and the cloud`,
      `${plan.entitlement.machines} cloud projects running at once`,
      plan.entitlement.hoursPerDay === ALL_DAY ? 'No daily hour limit' : `Up to ${plan.entitlement.hoursPerDay} hours a day in the cloud`
    ]
  }));

export const FREE_ROW = 'On your computer, with your own AI agent. Open source, Apache-2.0.';

export const TEAMS_ROW = 'Live links, real-time collaboration, comments and roles. Viewers free, AI credits not included.';

export const freeAnswer = (price: PriceCopy): string =>
  `Yes. The editor is free on your computer: the VS Code extension, npx feega and the desktop app, with your own AI agent. Feega Cloud adds AI credits and projects that run in the cloud. Feega Teams, from ${price.monthly} per editor a month after a ${TRIAL_DAYS}-day free trial, adds live links and real-time collaboration. Viewers are free.`;

export const TRIAL_CTA = `start ${TRIAL_DAYS}-day free trial`;
