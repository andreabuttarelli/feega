import type { Currency } from '../../../../../packages/pricing/src/currency';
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

export type AddOn = { title: string; from: number; line: string };

export const ADD_ONS: readonly AddOn[] = [
  { title: 'Feega credits', from: 20, line: 'AI model usage at near cost, no setup' },
  { title: 'Cloud compute', from: 25, line: 'more machine hours and bigger machines for your team' }
];

export const addOnLine = (addon: AddOn, currency: Currency): string => `from ${formatMoney(addon.from, currency)}/mo · ${addon.line}`;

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
