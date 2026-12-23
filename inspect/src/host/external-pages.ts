import { originCookies } from './origin-cookies';
import { stampControls } from './external-stamp';
import { devProxy, ProxyRole } from './dev-proxy';
import { externalTarget, refusedOf, sharedOrigins, type ExternalOrigins, type ExternalTarget, type Refused } from './external-origins';

export type ExternalOrigin = { id: string; origin: string; proxy: string };

export type ExternalSync = { origins: ExternalOrigin[]; refused: Refused[] };

type Running = { id: string; origin: string; proxy: string; close: () => void };

type Deps = { bridgeDir: () => string; origins?: ExternalOrigins; start?: typeof devProxy; upstreamOf?: (origin: string) => Promise<string | null>; rootOf?: () => string };

const originOf = (url: string) => new URL(url).origin;

export function externalPages({ bridgeDir, origins = sharedOrigins, start = devProxy, upstreamOf, rootOf }: Deps) {
  const running = new Map<string, Running>();

  async function open(target: ExternalTarget) {
    const proxy = await start((await upstreamOf?.(target.origin)) ?? target.origin, bridgeDir(), async (html) => stampControls(html), { role: ProxyRole.External, cookies: originCookies(), externals: origins, ...(rootOf && { stable: `${rootOf()}|${target.origin}` }) });
    const made = { id: target.id, origin: target.origin, proxy: originOf(proxy.url), close: proxy.close };
    origins.set(target.origin, made.proxy);
    running.set(target.origin, made);
  }

  function close(origin: string) {
    running.get(origin)?.close();
    origins.drop(origin);
    running.delete(origin);
  }

  return {
    async sync(urls: string[]): Promise<ExternalSync> {
      const found = urls.map(externalTarget);
      const wanted = found.filter((one): one is ExternalTarget => !refusedOf(one));
      const origins = new Set(wanted.map((one) => one.origin));

      [...running.keys()].filter((origin) => !origins.has(origin)).forEach(close);
      for (const target of wanted.filter((one) => !running.has(one.origin))) {
        await open(target);
      }

      return { origins: [...running.values()].map(({ id, origin, proxy }) => ({ id, origin, proxy })), refused: found.filter(refusedOf) };
    },
    count: () => running.size,
    stop: () => [...running.keys()].forEach(close)
  };
}
