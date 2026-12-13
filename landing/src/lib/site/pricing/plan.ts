export type CloudPlan = {
  name: string;
  currency: string;
  price: number;
  annualMonthly: number;
  annualTotal: number;
  per: string;
};

export const PLAN: CloudPlan = {
  name: 'Pro',
  currency: '€',
  price: 15,
  annualMonthly: 12,
  annualTotal: 144,
  per: 'editor'
};

export const priceLabel = (plan: CloudPlan): string => `${plan.currency}${plan.price}`;

export const priceUnit = (plan: CloudPlan): string => `/ ${plan.per} / month`;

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

export const TEAM_FOR = 'For teams that design in the same codebase.';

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

export const freeAnswer = (): string =>
  'Yes. The editor is free: the VS Code extension, npx feega and the desktop app, with no model of its own: bring your own agent, no credits. For a limited time Feega Cloud is free for every team, with live links and real-time collaboration, and Cloud sandboxes are paid. Afterwards Feega Cloud in the browser is free for one editor, in beta, and Live links, comments and real-time collaboration need Pro, €15 per editor a month. Viewers are free.';
