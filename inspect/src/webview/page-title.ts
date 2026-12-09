const HOME = 'Home';
const DYNAMIC = /^\[.*\]$/;
const LOCALE_PARAM = /^\[{1,2}(?:locale|lang)\]{1,2}$/;
const HTML_EXTENSION = /\.html$/;

const words = (segment: string) => {
  const text = segment.replace(/[-_]+/g, ' ').trim();

  return text.charAt(0).toUpperCase() + text.slice(1);
};

const sameLocale = (a: string, b: string) => a.toLowerCase().replace('_', '-') === b.toLowerCase().replace('_', '-');

export function withoutLocale(route: string, locales: string[] = []): string {
  const [path, ...query] = route.split('?');
  const [first, ...rest] = path.split('/').filter(Boolean);
  if (!first || !(LOCALE_PARAM.test(first) || locales.some((locale) => sameLocale(locale, first)))) {
    return route;
  }
  const bare = `/${rest.join('/')}`;

  return query.length ? `${bare}?${query.join('?')}` : bare;
}

export function withLocaleOf(path: string, current: string, locales: string[]): string {
  const first = current.split('?')[0].split('/').filter(Boolean)[0];
  const locale = first && locales.find((one) => sameLocale(one, first));
  if (!locale || withoutLocale(path, locales) !== path) {
    return path;
  }
  const rest = path === '/' ? '' : path;

  return `/${first}${rest}`;
}

export function pageTitle(route: string, locales: string[] = []): string {
  const segments = withoutLocale(route.replace(HTML_EXTENSION, ''), locales).split('/').filter(Boolean);
  const last = segments.at(-1);
  if (!last) {
    return HOME;
  }
  if (!DYNAMIC.test(last)) {
    return words(last);
  }
  const parent = segments.at(-2);

  return parent ? `${words(parent)} page` : 'Page';
}
