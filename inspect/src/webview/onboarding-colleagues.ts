import { siFigma, siFramer, siGithub, siGoogleanalytics, siGooglesearchconsole, siPosthog, siWebflow } from 'simple-icons';

export enum App {
  GoogleAnalytics = 'googleanalytics',
  PostHog = 'posthog',
  SearchConsole = 'googlesearchconsole',
  GitHub = 'github',
  Figma = 'figma',
  Framer = 'framer',
  Webflow = 'webflow',
  Lovable = 'lovable'
}

export type AppMark = { label: string; path: string | null; fill: string };

export const APPS: Record<App, AppMark> = {
  [App.GoogleAnalytics]: { label: 'Google Analytics', path: siGoogleanalytics.path, fill: `#${siGoogleanalytics.hex}` },
  [App.PostHog]: { label: 'PostHog', path: siPosthog.path, fill: '#F54E00' },
  [App.SearchConsole]: { label: 'Search Console', path: siGooglesearchconsole.path, fill: `#${siGooglesearchconsole.hex}` },
  [App.GitHub]: { label: 'GitHub', path: siGithub.path, fill: '#FFFFFF' },
  [App.Figma]: { label: 'Figma', path: siFigma.path, fill: `#${siFigma.hex}` },
  [App.Framer]: { label: 'Framer', path: siFramer.path, fill: '#FFFFFF' },
  [App.Webflow]: { label: 'Webflow', path: siWebflow.path, fill: `#${siWebflow.hex}` },
  [App.Lovable]: { label: 'Lovable', path: null, fill: '#FFFFFF' }
};

export const TITLES: Record<string, string> = {
  designer: 'Design lead',
  developer: 'Lead engineer',
  'seo-geo': 'Search and AI visibility specialist',
  growth: 'Growth lead'
};

export type Part = string | { app: App };

export type Colleague = { id: string; avatar?: string; parts: Part[] };

export const COLLEAGUES: Colleague[] = [
  { id: 'who', avatar: 'designer', parts: ['I look after layout, type, colour and mobile. Connect me to ', { app: App.Figma }, ', ', { app: App.Framer }, ', ', { app: App.Webflow }, ' or ', { app: App.Lovable }, ' and I read your designs.'] },
  { id: 'developer', parts: [`${TITLES.developer} here. I fix errors, speed and the design system. Connect me to `, { app: App.GitHub }, ' and I follow your code there.'] },
  { id: 'seo-geo', parts: [`${TITLES['seo-geo']} here. I handle meta, schema and what AI reads. Connect me to `, { app: App.SearchConsole }, ' and I see what Google sees.'] },
  { id: 'growth', parts: [`${TITLES.growth} here. I find where visitors drop off. Connect me to `, { app: App.GoogleAnalytics }, ' or ', { app: App.PostHog }, ' and I read your real numbers.'] }
];

export const WHY: Record<string, string> = {
  growth: 'To tell you which pages bring visitors and where they drop off, I need your analytics. Connect one of these:',
  'seo-geo': 'To see which searches show your site and which pages Google indexes, I need your Search Console.'
};

export const textOf = (parts: Part[]): string => parts.map((part) => (typeof part === 'string' ? part : APPS[part.app].label)).join('');
