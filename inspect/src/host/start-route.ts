import type { PageRoute } from './page-route';

const NOT_FOUND = 404;
const HOME = '/';
const PROBE_MS = 2000;

export type StartRoute = { route: string; moved: boolean };

export type StatusOf = (path: string) => Promise<number>;

const missing = (status: StatusOf, path: string) => status(path).then((code) => code === NOT_FOUND, () => false);

export async function startRouteOf(asked: string, pages: () => Promise<PageRoute[]>, status: StatusOf): Promise<StartRoute> {
  const stay = { route: asked, moved: false };
  if (asked !== HOME || !(await missing(status, asked))) {
    return stay;
  }
  for (const page of await pages().catch(() => [])) {
    if (page.dynamic || page.route === asked) {
      continue;
    }
    const code = await status(page.route).catch(() => NOT_FOUND);
    if (code !== NOT_FOUND) {
      return { route: page.route, moved: true };
    }
  }
  return stay;
}

export const statusOf: (origin: string, path: string) => Promise<number> = (origin, path) =>
  fetch(new URL(path, origin), { signal: AbortSignal.timeout(PROBE_MS) }).then((reply) => (reply.body?.cancel(), reply.status));
