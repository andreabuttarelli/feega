import { devProxy, PageBridge } from './dev-proxy';

type Served = { url: string; upstream: string };

type Deps = { served: () => Served | null; bridgeDir: () => string; wanted: () => boolean; rootOf?: () => string; start?: typeof devProxy };

type Front = { url: string; close: () => void };

export function externalFront({ served, bridgeDir, wanted, rootOf, start = devProxy }: Deps) {
  let front: Front | null = null;

  const unproxied = (now: Served | null): now is Served => now !== null && now.url === now.upstream;

  return {
    async url(): Promise<string | null> {
      const now = served();
      if (!unproxied(now) || !wanted()) {
        return null;
      }
      front ??= await start(now.upstream, bridgeDir(), undefined, { bridge: PageBridge.Present, ...(rootOf && { stable: `${rootOf()}|front` }) });

      return front.url;
    },
    active: () => front !== null,
    stop() {
      front?.close();
      front = null;
    }
  };
}
