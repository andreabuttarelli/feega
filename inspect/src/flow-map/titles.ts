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
    return 'home';
  }
  const parts = route.split('/').filter((part) => part !== '');
  const last = parts[parts.length - 1] ?? route;
  const named = last.startsWith('[') ? `${parts[parts.length - 2] ?? ''} ${last.replace(/[[\].]/g, '')}` : last;
  const words = named.replace(/[-_]+/g, ' ').trim();

  return words.toLowerCase();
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
