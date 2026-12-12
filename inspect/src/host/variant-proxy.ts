import { Framework, type RunPlan } from '@feega/dev-run/run-plan';
import { devProxy, type PageBridge } from './dev-proxy';
import { nextPreview } from './variant-next';

type Preview = { url: string; close: () => void; sync?: () => Promise<void> };

type Source = { root: () => string; plan: () => RunPlan | null; launcher: () => string; bridge: () => PageBridge };

const SERVER_PER_VARIANT = new Set([Framework.Next]);
const SERVERS_AT_ONCE = 3;

export function variantPreviews(source: Source) {
  const own = () => SERVER_PER_VARIANT.has(source.plan()?.framework ?? Framework.Generic);

  async function proxy(upstream: string, variant: string): Promise<Preview> {
    const plan = source.plan();
    if (!own() || !plan) {
      return devProxy(upstream, source.launcher(), undefined, { variant, bridge: source.bridge() });
    }
    const server = await nextPreview(source.root(), plan, variant);
    const shown = await devProxy(server.url, source.launcher(), undefined, { bridge: source.bridge() }).catch((error) => (server.close(), Promise.reject(error)));

    return { url: shown.url, sync: server.sync, close: () => (shown.close(), server.close()) };
  }

  return { proxy, previews: () => (own() ? SERVERS_AT_ONCE : Infinity) };
}
