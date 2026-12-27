import type { ProjectFiles } from './i18n-files';
import { INLANG_SETTINGS, RULES, ROUTE_DIRS, Routing, type Library, type Route } from './i18n-library';

export type PageContext = { lang?: string; route?: string };

const same = (a: string, b: string) => a.toLowerCase().replace('_', '-') === b.toLowerCase().replace('_', '-');
const primary = (code: string) => code.toLowerCase().split(/[-_]/)[0];

function fromRoute(route: string | undefined, locales: string[]): string | null {
  const first = (route ?? '').split('?')[0].split('/').filter(Boolean)[0];

  return first ? (locales.find((locale) => same(locale, first)) ?? null) : null;
}

function fromQuery(route: string | undefined, locales: string[]): string | null {
  const query = new URLSearchParams((route ?? '').split('?')[1] ?? '');
  const given = ['lang', 'lng', 'locale', 'hl'].map((name) => query.get(name)).find(Boolean);

  return given ? (locales.find((locale) => same(locale, given)) ?? null) : null;
}

function fromLang(lang: string | undefined, locales: string[]): string | null {
  if (!lang) {
    return null;
  }

  return locales.find((locale) => same(locale, lang)) ?? locales.find((locale) => primary(locale) === primary(lang)) ?? null;
}

const DEFAULT_PATTERNS = [/(?:defaultLocale|defaultLanguage|fallbackLng|baseLocale|sourceLanguageTag)['"]?\s*[:=]\s*['"]([\w-]+)['"]/];
const DEFAULT_FILES = ['src/routing.ts', 'routing.ts', 'src/i18n/routing.ts', 'i18n/routing.ts', 'src/i18n/routing.js', 'i18n/routing.js', 'src/i18n/settings.ts', 'src/i18n/index.ts', 'src/i18n.ts', 'i18n.ts', 'next.config.js', 'next.config.mjs', 'nuxt.config.ts', 'nuxt.config.js', 'src/lib/i18n.ts', 'src/lib/i18n/index.ts', 'vite.config.ts', 'svelte.config.js'];

export const configPaths = (): string[] => [...new Set([INLANG_SETTINGS, ...DEFAULT_FILES, ...RULES.flatMap((rule) => rule.evidence.flatMap((evidence) => evidence.files))])];

export function defaultLocaleOf(files: ProjectFiles, locales: string[]): string | null {
  const sources = [files.read(INLANG_SETTINGS), ...DEFAULT_FILES.map((path) => files.read(path))];
  for (const text of sources) {
    for (const pattern of DEFAULT_PATTERNS) {
      const code = text?.match(pattern)?.[1];
      const known = code && locales.find((locale) => same(locale, code));
      if (known) {
        return known;
      }
    }
  }

  return null;
}

export type Clash = { route: string; lang: string };

export function localeClash(context: PageContext, locales: string[]): Clash | null {
  const route = fromRoute(context.route, locales);
  const lang = fromLang(context.lang, locales);

  return route && lang && !same(route, lang) ? { route, lang } : null;
}

export type Detection = { locale: string | null; from: 'route' | 'query' | 'lang' | 'config' | 'only' | null };

export function detectLocale(context: PageContext, locales: string[], files: ProjectFiles): Detection {
  const steps: [Detection['from'], () => string | null][] = [
    ['route', () => fromRoute(context.route, locales)],
    ['query', () => fromQuery(context.route, locales)],
    ['lang', () => fromLang(context.lang, locales)],
    ['config', () => defaultLocaleOf(files, locales)],
    ['only', () => (locales.length === 1 ? locales[0] : null)]
  ];
  for (const [from, run] of steps) {
    const locale = run();
    if (locale) {
      return { locale, from };
    }
  }

  return { locale: null, from: null };
}

export type RoutingChoice = { route: Route; defaultLocale: string | null };

export function routingOf(files: ProjectFiles, libraries: Library[], locales: string[]): RoutingChoice {
  const defaultLocale = defaultLocaleOf(files, locales);
  const rules = RULES.filter((rule) => libraries.includes(rule.library));
  for (const rule of rules) {
    for (const { files: candidates, pattern, route } of rule.evidence) {
      for (const path of candidates) {
        if (pattern.test(files.read(path) ?? '')) {
          return { route, defaultLocale };
        }
      }
    }
  }
  const dir = ROUTE_DIRS.find(({ pattern }) => files.paths.some((path) => pattern.test(path)));

  return { route: dir?.route ?? rules[0]?.fallback ?? { routing: Routing.Query, param: 'lang' }, defaultLocale };
}

export type Switch = { url: string; cookie?: { name: string; value: string } };

const stripPrefix = (path: string, locales: string[]): string => {
  const parts = path.split('/');
  const first = parts[1];

  return locales.some((locale) => same(locale, first)) ? `/${parts.slice(2).join('/')}` : path;
};

const withPrefix = (path: string, locale: string): string => `/${locale}${path === '/' ? '' : path}`;

const subdomainOf = (host: string, locales: string[], locale: string): string => {
  const labels = host.split('.');
  const bare = locales.some((code) => same(code, labels[0])) ? labels.slice(1) : labels;

  return [locale, ...bare].join('.');
};

type Input = { current: string; locale: string; locales: string[]; defaultLocale: string | null; route: Route };

const SWITCHES: Record<Routing, (url: URL, input: Input) => Switch> = {
  [Routing.Prefix]: (url, { locale, locales }) => ((url.pathname = withPrefix(stripPrefix(url.pathname, locales), locale)), { url: url.toString() }),
  [Routing.PrefixAsNeeded]: (url, { locale, locales, defaultLocale }) => {
    const bare = stripPrefix(url.pathname, locales);
    url.pathname = defaultLocale && same(defaultLocale, locale) ? bare : withPrefix(bare, locale);

    return { url: url.toString() };
  },
  [Routing.Subdomain]: (url, { locale, locales, defaultLocale }) => {
    url.hostname = defaultLocale && same(defaultLocale, locale) ? subdomainOf(url.hostname, locales, '').replace(/^\./, '') : subdomainOf(url.hostname, locales, locale);

    return { url: url.toString() };
  },
  [Routing.Query]: (url, { locale, route }) => (url.searchParams.set(route.param ?? 'lang', locale), { url: url.toString() }),
  [Routing.Cookie]: (url, { locale, route }) => ({ url: url.toString(), cookie: { name: route.cookie ?? 'locale', value: locale } })
};

export function switchTo(input: Input): Switch {
  return SWITCHES[input.route.routing](new URL(input.current), input);
}
