export type CloudPlan = {
  name: string;
  currency: string;
  price: number;
  annualMonthly: number;
  annualTotal: number;
  per: string;
};

export const PLAN: CloudPlan = {
  name: 'Team',
  currency: '€',
  price: 15,
  annualMonthly: 12,
  annualTotal: 144,
  per: 'editor'
};

export const priceLabel = (plan: CloudPlan): string => `${plan.currency}${plan.price}`;

export const priceUnit = (plan: CloudPlan): string => `/ ${plan.per} / month`;

export const annualLine = (plan: CloudPlan): string =>
  `or ${plan.currency}${plan.annualMonthly} a month billed annually, ${plan.currency}${plan.annualTotal} a year. Starts from the 2nd editor and you pay for every editor. Viewers are free and unlimited.`;

export const earlyLine = (): string => 'Early users: code EARLY, 40% off forever, €9 per editor a month, until 3 March 2027.';

export const FREE_FOR = 'The editor, plus Feega Cloud for one editor.';

export const FREE_NOTE = 'No card.';

export const FREE_LINES = [
  'VS Code extension, npx feega and the desktop app',
  'VS Code, Cursor, Windsurf and VSCodium',
  'React, Next.js, SvelteKit, Vue, Nuxt, React Router, Astro and Vite',
  'Tailwind or plain CSS',
  'Every change written to your code, with a diff',
  'Share live links, anyone with the link, visitors sign in free',
  'Comments',
  'Open source, Apache-2.0'
] as const;

export const TEAM_FOR = 'For teams that design in the same codebase.';

export const TEAM_LINES = [
  'Everything in Free',
  'Collaborators-only links',
  'Team members and roles',
  'GitHub sync',
  'Sections and templates',
  'All Pro templates'
] as const;

export const freeAnswer = (): string =>
  'Yes. The editor is free: the VS Code extension, npx feega and the desktop app, with no AI. Feega Cloud is free for one editor, with live links and comments. Team is €15 per editor a month, from the 2nd editor.';
