import { resolve } from './resolve';

const BASE = 'http://flow.local';

function pathOf(url: string): string | null {
  try {
    return new URL(url, BASE).pathname;
  } catch {
    return null;
  }
}

export function routesOf(urls: string[], routes: string[]): string[] {
  const found = urls.flatMap((url) => {
    const path = pathOf(url);
    const route = path === null ? null : resolve(routes, path);

    return route === null ? [] : [route];
  });

  return found.filter((route, at) => route !== found[at - 1]);
}
