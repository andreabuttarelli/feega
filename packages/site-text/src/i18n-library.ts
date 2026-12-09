export enum Library {
  NextIntl = 'next-intl',
  I18next = 'i18next',
  ReactIntl = 'react-intl',
  VueI18n = 'vue-i18n',
  SvelteI18n = 'svelte-i18n',
  Paraglide = 'paraglide'
}

export enum NamespaceUse {
  Prefix = 'prefix',
  File = 'file',
  Ignored = 'ignored'
}

export enum Routing {
  Prefix = 'prefix',
  PrefixAsNeeded = 'prefix-as-needed',
  Subdomain = 'subdomain',
  Query = 'query',
  Cookie = 'cookie'
}

export type Route = { routing: Routing; param?: string; cookie?: string };

export type Evidence = { files: string[]; pattern: RegExp; route: Route };

export type Rule = {
  library: Library;
  packages: string[];
  calls: RegExp[];
  scopes: RegExp[];
  namespace: NamespaceUse;
  layouts: string[];
  evidence: Evidence[];
  fallback: Route;
};

const QUOTED = `(['"\`])`;
const KEY = '(?<key>[^\'"`$\\s]+)';
const TAIL = '\\s*(?:,[\\s\\S]*)?\\)';
const call = (fn: string) => new RegExp(`^(?<fn>${fn})\\(\\s*${QUOTED}${KEY}\\2${TAIL}$`);
const element = (tag: string, attribute: string) => new RegExp(`^<${tag}\\b[^>]*?\\s${attribute}=${QUOTED}(?<key>[^'"\`]+)\\1`);

const NEXT_CONFIGS = ['src/i18n/routing.ts', 'i18n/routing.ts', 'src/i18n/routing.js', 'i18n/routing.js', 'src/routing.ts', 'src/i18n.ts', 'next.config.js', 'next.config.mjs', 'next.config.ts'];
const PARAGLIDE_CONFIGS = ['vite.config.ts', 'vite.config.js', 'src/hooks.server.ts', 'src/hooks.ts', 'svelte.config.js', 'src/lib/i18n.ts'];

export const RULES: Rule[] = [
  {
    library: Library.NextIntl,
    packages: ['next-intl'],
    calls: [call('\\w+(?:\\.rich|\\.raw|\\.markup)?')],
    scopes: [/(?:const|let|var)\s+(?<var>\w+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*(?:\{[^)]*?namespace:\s*)?(?:['"](?<ns>[\w.]+)['"])?/g],
    namespace: NamespaceUse.Prefix,
    layouts: ['messages/{locale}.json', 'src/messages/{locale}.json', 'i18n/messages/{locale}.json', 'src/i18n/messages/{locale}.json'],
    evidence: [
      { files: NEXT_CONFIGS, pattern: /localePrefix:\s*['"]never['"]/, route: { routing: Routing.Cookie, cookie: 'NEXT_LOCALE' } },
      { files: NEXT_CONFIGS, pattern: /localePrefix:\s*['"]as-needed['"]/, route: { routing: Routing.PrefixAsNeeded } },
      { files: NEXT_CONFIGS, pattern: /domains:\s*\[/, route: { routing: Routing.Subdomain } }
    ],
    fallback: { routing: Routing.Prefix }
  },
  {
    library: Library.I18next,
    packages: ['i18next', 'react-i18next', 'next-i18next'],
    calls: [call('(?:i18n(?:ext)?\\.)?t'), element('Trans', 'i18nKey')],
    scopes: [/(?:const|let|var)\s*\{[^}]*?\bt(?:\s*:\s*(?<var>\w+))?[^}]*\}\s*=\s*(?:await\s+)?useTranslation\(\s*\[?\s*(?:['"](?<ns>[\w-]+)['"])?/g],
    namespace: NamespaceUse.File,
    layouts: ['public/locales/{locale}/{ns}.json', 'locales/{locale}/{ns}.json', 'src/locales/{locale}/{ns}.json', 'src/i18n/locales/{locale}/{ns}.json', 'locales/{locale}.json', 'src/locales/{locale}.json', 'src/i18n/{locale}.json'],
    evidence: [
      { files: ['src/i18n/settings.ts', 'src/i18n/index.ts', 'src/i18n.ts', 'i18n.ts', 'next-i18next.config.js'], pattern: /order:\s*\[[^\]]*['"]cookie['"]/, route: { routing: Routing.Cookie, cookie: 'i18next' } },
      { files: ['next.config.js', 'next.config.mjs'], pattern: /i18n:\s*\{[\s\S]*?locales/, route: { routing: Routing.PrefixAsNeeded } }
    ],
    fallback: { routing: Routing.Query, param: 'lng' }
  },
  {
    library: Library.ReactIntl,
    packages: ['react-intl'],
    calls: [element('FormattedMessage', 'id'), /^(?:intl\.)?formatMessage\(\s*\{\s*id:\s*(['"`])(?<key>[^'"`]+)\1/],
    scopes: [],
    namespace: NamespaceUse.Ignored,
    layouts: ['lang/{locale}.json', 'src/lang/{locale}.json', 'translations/{locale}.json', 'src/translations/{locale}.json', 'src/i18n/{locale}.json', 'i18n/{locale}.json', 'src/locales/{locale}.json', 'locales/{locale}.json'],
    evidence: [],
    fallback: { routing: Routing.Query, param: 'locale' }
  },
  {
    library: Library.VueI18n,
    packages: ['vue-i18n', '@nuxtjs/i18n'],
    calls: [call('\\$?t'), call('(?:\\$)?i18n\\.t'), element('i18n-t', 'keypath')],
    scopes: [],
    namespace: NamespaceUse.Ignored,
    layouts: ['i18n/locales/{locale}.json', 'locales/{locale}.json', 'src/locales/{locale}.json', 'src/i18n/locales/{locale}.json', 'i18n/{locale}.json', 'lang/{locale}.json'],
    evidence: [
      { files: ['nuxt.config.ts', 'nuxt.config.js'], pattern: /strategy:\s*['"]no_prefix['"]/, route: { routing: Routing.Cookie, cookie: 'i18n_redirected' } },
      { files: ['nuxt.config.ts', 'nuxt.config.js'], pattern: /strategy:\s*['"]prefix_except_default['"]/, route: { routing: Routing.PrefixAsNeeded } },
      { files: ['nuxt.config.ts', 'nuxt.config.js'], pattern: /strategy:\s*['"]prefix['"]/, route: { routing: Routing.Prefix } }
    ],
    fallback: { routing: Routing.Query, param: 'lang' }
  },
  {
    library: Library.SvelteI18n,
    packages: ['svelte-i18n'],
    calls: [call('\\$_|\\$t|\\$format|_')],
    scopes: [],
    namespace: NamespaceUse.Ignored,
    layouts: ['src/lib/i18n/{locale}.json', 'src/lib/i18n/locales/{locale}.json', 'src/locales/{locale}.json', 'locales/{locale}.json', 'lang/{locale}.json'],
    evidence: [],
    fallback: { routing: Routing.Query, param: 'lang' }
  },
  {
    library: Library.Paraglide,
    packages: ['@inlang/paraglide-js', '@inlang/paraglide-sveltekit', '@inlang/paraglide-next'],
    calls: [/^m\.(?<key>\w+)\(/, /^m\[\s*(['"])(?<key>[\w.-]+)\1\s*\]\(/],
    scopes: [],
    namespace: NamespaceUse.Ignored,
    layouts: ['messages/{locale}.json'],
    evidence: [
      { files: PARAGLIDE_CONFIGS, pattern: /strategy:\s*\[\s*['"]cookie['"]/, route: { routing: Routing.Cookie, cookie: 'PARAGLIDE_LOCALE' } },
      { files: PARAGLIDE_CONFIGS, pattern: /strategy:\s*\[[^\]]*['"]url['"]/, route: { routing: Routing.PrefixAsNeeded } }
    ],
    fallback: { routing: Routing.Cookie, cookie: 'PARAGLIDE_LOCALE' }
  }
];

export const ROUTE_DIRS: { pattern: RegExp; route: Route }[] = [
  { pattern: /(?:^|\/)routes\/(?:\(\w+\)\/)?\[\[(?:lang|locale)\]\](?:\/|$)/, route: { routing: Routing.PrefixAsNeeded } },
  { pattern: /(?:^|\/)(?:routes|app|pages|src\/app|src\/pages)\/(?:\(\w+\)\/)?\[(?:lang|locale)\](?:\/|$)/, route: { routing: Routing.Prefix } }
];

export const INLANG_SETTINGS = 'project.inlang/settings.json';
export const INLANG_PATTERN_KEY = 'plugin.inlang.messageFormat';
