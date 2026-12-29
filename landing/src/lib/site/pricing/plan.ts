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
  name: 'Pro',
  per: 'editor'
};

export const priceLabel = (currency: Currency): string => priceCopy(currency).monthly;

export const priceUnit = (): string => '/mo/seat';

const ALL_DAY = 24;

const CLOUD_NAMES: Record<number, string> = { 20: 'Starter', 50: 'Plus', 100: 'Max' };

export type CloudCard = { name: string; price: string; lines: readonly string[] };

const CREDIT_CURRENCY: Record<Currency, CreditCurrency> = { [Currency.Eur]: CreditCurrency.Eur, [Currency.Usd]: CreditCurrency.Usd };

export const cloudCards = (currency: Currency): readonly CloudCard[] =>
  ADD_ON_PLANS.map((plan) => ({
    name: CLOUD_NAMES[plan.price],
    price: formatMoney(plan.price, currency),
    lines: [
      `${creditsOf(plan, CREDIT_CURRENCY[currency]).toLocaleString('en-US')} credits a month, for AI and cloud machines`,
      `${plan.entitlement.machines} cloud machines at once`,
      plan.entitlement.hoursPerDay === ALL_DAY ? 'No daily hour limit' : `Up to ${plan.entitlement.hoursPerDay} machine hours a day`
    ]
  }));

export const FREE_ROW = 'On your computer, with your own AI agent. Open source, Apache-2.0.';

export const TEAMS_NAME = 'Feega Teams';

export const TEAMS_ROW = 'Live links, real-time collaboration, comments and roles. Viewers free, AI credits not included.';

export const FREE_FOR = 'The editor, plus Feega Cloud in the browser for one editor.';

export const FREE_LINES = [
  'VS Code extension, npx feega and the desktop app',
  'VS Code, Cursor, Windsurf and VSCodium',
  'React, Next.js, SvelteKit, Vue, Nuxt, React Router, Astro and Vite',
  'Tailwind or plain CSS',
  'Every change written to your code, with a diff',
  'Edit in the browser with Feega Cloud',
  'Feega Cloud in the browser (beta, some apps)',
  'Open source, Apache-2.0'
] as const;

export const TEAM_FOR = 'For teams that design in the same codebase. Per editor, clients and viewers free.';

export const TEAM_LINES = [
  'Everything in Free',
  'Live links, anyone with the link, visitors sign in free',
  'Real-time collaboration',
  'Comments',
  'Collaborators-only links',
  'Team members and roles',
  'GitHub sync',
  'Sections and templates',
  'All Pro templates'
] as const;

export const freeAnswer = (price: PriceCopy): string =>
  `Yes. The editor is free: the VS Code extension, npx feega and the desktop app, with no model of its own: bring your own agent, no credits. For a limited time Feega Cloud is free for every team, with live links and real-time collaboration, and Cloud sandboxes are paid. Afterwards Feega Cloud in the browser is free for one editor, in beta, and Live links, comments and real-time collaboration need Pro, ${price.monthly} per editor a month. Viewers are free.`;

export const TRIAL_CTA = `start ${TRIAL_DAYS}-day free trial`;

export const trialNote = (total: string): string => `${TRIAL_DAYS} days free, then ${total}/mo`;
