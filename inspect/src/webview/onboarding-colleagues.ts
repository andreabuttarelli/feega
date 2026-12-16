import { siGithub, siGoogleanalytics, siGooglesearchconsole, siPosthog } from 'simple-icons';

export enum App {
  GoogleAnalytics = 'googleanalytics',
  PostHog = 'posthog',
  SearchConsole = 'googlesearchconsole',
  GitHub = 'github'
}

export type AppMark = { label: string; path: string; fill: string };

export const APPS: Record<App, AppMark> = {
  [App.GoogleAnalytics]: { label: 'Google Analytics', path: siGoogleanalytics.path, fill: `#${siGoogleanalytics.hex}` },
  [App.PostHog]: { label: 'PostHog', path: siPosthog.path, fill: '#F54E00' },
  [App.SearchConsole]: { label: 'Search Console', path: siGooglesearchconsole.path, fill: `#${siGooglesearchconsole.hex}` },
  [App.GitHub]: { label: 'GitHub', path: siGithub.path, fill: '#FFFFFF' }
};

export type Part = string | { app: App };

export type Colleague = { id: string; parts: Part[] };

export const COLLEAGUES: Colleague[] = [
  { id: 'developer', parts: ['Developer fixes errors, speed and the design system. Connect me to ', { app: App.GitHub }, ' and I follow your code there.'] },
  { id: 'seo-geo', parts: ['SEO & GEO handles meta, schema and what AI reads. Connect me to ', { app: App.SearchConsole }, ' and I see what Google sees.'] },
  { id: 'growth', parts: ['Growth finds where visitors drop off. Connect me to ', { app: App.GoogleAnalytics }, ' or ', { app: App.PostHog }, ' and I read your real numbers.'] }
];

export const textOf = (parts: Part[]): string => parts.map((part) => (typeof part === 'string' ? part : APPS[part.app].label)).join('');
