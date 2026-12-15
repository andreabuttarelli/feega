export const DISCOVERY_CAP = 20;

const HOME = '/';

const slashed = (route: string): string => (route.startsWith('/') ? route : `/${route}`);

type Sources = { given: string[]; found: string[] };

export function routesToCheck({ given, found }: Sources): string[] {
  if (given.length) {
    return [...new Set(given.map(slashed))];
  }
  const discovered = [...new Set(found)].filter((route) => route !== HOME).slice(0, DISCOVERY_CAP);

  return [HOME, ...discovered];
}
