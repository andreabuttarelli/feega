import { MESSAGE_TOOL } from '../agents/team-roster';
import type { ConnectAction } from '../host/ai/transcript';
import { TITLES, WHY } from './onboarding-colleagues';

export type FirstTask = { slug: string; task: string; offer: string; tip: string; connect: ConnectAction[] };

const COLLABORATION = `Collaboration is essential. Designer, Developer, SEO & GEO and Growth work on this project at the same time. Split the work by role: do only what your role covers and send the rest to the teammate whose role fits it, with ${MESSAGE_TOOL}. Message teammates when you find something that is theirs, and answer theirs. Never edit a file a teammate is editing: ask them first, or hand them the change. When you finish, send each affected teammate a short hand-off with what you changed and what is left.`;

const GROWTH_APPS: ConnectAction[] = [
  { label: 'Google Analytics', toolkit: 'googleanalytics' },
  { label: 'PostHog', toolkit: 'posthog' }
];

export const TASKS: FirstTask[] = [
  { slug: 'designer', task: 'Start with a design pass of the project: spacing, hierarchy, copy, accessibility and translations. Keep every change small.', offer: 'a design pass: spacing, hierarchy, copy, accessibility and translations', tip: 'Designer leads the team: layout, type, colour and mobile.', connect: [] },
  { slug: 'developer', task: 'Start by checking the project for runtime errors, slow pages, layouts that break on a phone and components that leave the design system. Fix what is yours and keep every change small.', offer: 'a check for runtime errors, slow pages and layouts that break on a phone', tip: 'Developer fixes errors, speed and the design system.', connect: [] },
  { slug: 'seo-geo', task: `Your first move: in one or two lines tell the user why you need their tools, starting from this: "${WHY['seo-geo']}" Then ask the user in your chat to connect Google Search Console, and ask if they use other tools to add. Then check titles, meta tags, structured data, links and sitemaps, and how easy the content is for search engines and AI agents to read. Fix what is yours and keep every change small.`, offer: 'a look at titles, meta tags, structured data and sitemaps', tip: 'SEO & GEO works on meta, schema and what AI reads.', connect: [] },
  { slug: 'growth', task: `Your first move: in one or two lines tell the user why you need their analytics, starting from this: "${WHY.growth}" Then ask the user in your chat to connect their analytics (Google Analytics, PostHog), and ask if they use other tools to add. Once one is connected, read the real numbers and say which page loses visitors and why. Until then, work from what the code shows. Never guess numbers.`, offer: 'a read of your analytics to find where visitors drop off', tip: 'Growth reads your analytics and finds where visitors drop off.', connect: GROWTH_APPS }
];

export const taskTextOf = (slug: string): string => `You are the ${TITLES[slug]}. ${TASKS.find((each) => each.slug === slug)!.task}\n\n${COLLABORATION}`;
