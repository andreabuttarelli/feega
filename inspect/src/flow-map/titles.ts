const TITLE = /<title>([^<]*)<\/title>/i;
const HEADING = /<h1\b[^>]*>([^<]*)<\/h1>/i;
const SITE_SUFFIX = /\s+[|·–—-]\s+.*$/;
const HOLES = /\{[^}]*\}/g;

const tidy = (raw: string): string | null => {
  const text = raw.replace(HOLES, '').replace(SITE_SUFFIX, '').replace(/\s+/g, ' ').trim();

  return text.length >= 2 ? text : null;
};

const humanized = (route: string): string => {
  if (route === '/') {
    return 'Home';
  }
  const last = route.split('/').filter((part) => !part.startsWith('[')).pop() ?? route;
  const words = last.replace(/[-_]+/g, ' ');

  return words.charAt(0).toUpperCase() + words.slice(1);
};

export function titleOf(route: string, sources: string[]): string {
  for (const pattern of [TITLE, HEADING]) {
    for (const source of sources) {
      const found = pattern.exec(source)?.[1];
      const title = found === undefined ? null : tidy(found);
      if (title) {
        return title;
      }
    }
  }

  return humanized(route);
}
