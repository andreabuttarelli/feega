import type { FileChange } from '@feega/live-edit/files';
import { applyPlan, createVariant, staleReason, discardVariant, listVariants, overridesOf, setShared } from '../../../packages/source-map/src/variants-store';
import { Framework } from '@feega/dev-run/run-plan';
import type { DynamicChoice, SharedChoice } from './variant-choice';
import { isPageFile, pageShape, variantToPage, type PageShape } from './variant-page';
import type { Written } from './file-edits';
import { watchVariants } from './variants-watch';

export type VariantRow = { id: string; name: string; routes: string[]; files: number; components: number; url: string | null; shared: boolean; page: PageShape };

export type VariantsView = { rows: VariantRow[]; active: string | null; supported: boolean };

type Proxy = { url: string; close: () => void; sync?: () => Promise<void> };

type Deps = {
  root: () => string;
  upstream: () => string | null;
  previews?: () => number;
  supported: () => boolean;
  proxy: (upstream: string, variant: string) => Promise<Proxy>;
  write: (route: string, changes: FileChange[]) => Promise<Written>;
};

const SUPPORTED: Record<Framework, boolean> = {
  [Framework.SvelteKit]: true,
  [Framework.Astro]: true,
  [Framework.ReactRouter]: true,
  [Framework.Vite]: true,
  [Framework.Nuxt]: false,
  [Framework.Next]: true,
  [Framework.Gatsby]: false,
  [Framework.Angular]: false,
  [Framework.Cra]: false,
  [Framework.Expo]: false,
  [Framework.Generic]: false
};

export const variantsSupported = (framework: Framework): boolean => SUPPORTED[framework];

export type Applied = { ok: true } | { ok: false; reason: string };

export type Saved = { ok: true; route: string } | { ok: false; reason: string };

const NOT_AVAILABLE = 'Page variants are not available for this app yet';
const NO_SERVER = 'Start the app to preview a variant';

export function pageVariants(deps: Deps) {
  const proxies = new Map<string, Proxy>();
  let active: string | null = null;

  async function proxyOf(id: string): Promise<Proxy | null> {
    const upstream = deps.upstream();
    if (!upstream) {
      return null;
    }
    const known = proxies.get(id);
    if (known) {
      return known;
    }
    const made = await deps.proxy(upstream, id);
    proxies.set(id, made);
    trim();

    return made;
  }

  function trim() {
    const newest = [...proxies.keys()].reverse();
    const kept = new Set([...new Set([active, ...newest])].filter((id): id is string => id !== null && proxies.has(id)).slice(0, (deps.previews ?? (() => Infinity))()));
    newest.filter((id) => !kept.has(id)).forEach((id) => {
      proxies.get(id)?.close();
      proxies.delete(id);
    });
  }

  const roomForPreview = () => proxies.size < (deps.previews ?? (() => Infinity))();

  function forget(id: string) {
    proxies.get(id)?.close();
    proxies.delete(id);
    active = active === id ? null : active;
  }

  async function view(): Promise<VariantsView> {
    if (!deps.supported()) {
      return { rows: [], active: null, supported: false };
    }
    const manifests = await listVariants(deps.root());
    if (active !== null && !manifests.some((m) => m.id === active)) {
      forget(active);
    }
    const previews = new Map<string, string | null>();
    for (const m of manifests) {
      previews.set(m.id, proxies.has(m.id) || roomForPreview() ? ((await proxyOf(m.id))?.url ?? null) : null);
    }
    const rows = await Promise.all(
      manifests.map(async (m) => {
        const files = await overridesOf(deps.root(), m.id);
        const page = await pageShape(deps.root(), m);

        return { id: m.id, name: m.name, routes: m.routes, files: files.length, components: files.filter((file) => !isPageFile(file) && !page.files.includes(file)).length, url: previews.get(m.id) ?? null, shared: m.shared, page };
      })
    );

    return { rows, active, supported: true };
  }

  async function create(name: string, route: string): Promise<VariantRow> {
    if (!deps.supported()) {
      throw new Error(NOT_AVAILABLE);
    }
    if (!deps.upstream()) {
      throw new Error(NO_SERVER);
    }
    const made = await createVariant(deps.root(), { name, routes: [route] });
    active = made.id;

    return { id: made.id, name, routes: made.routes, files: 0, components: 0, url: (await proxyOf(made.id))?.url ?? null, shared: false, page: await pageShape(deps.root(), made) };
  }

  async function use(id: string | null): Promise<void> {
    if (id !== null && !(await listVariants(deps.root())).some((m) => m.id === id)) {
      throw new Error(`no variant ${id}`);
    }
    active = id;
    if (id !== null) {
      await (await proxyOf(id))?.sync?.();
    }
  }

  async function apply(id: string): Promise<Applied> {
    const plan = await applyPlan(deps.root(), id);
    if (!plan.ok) {
      return { ok: false, reason: staleReason(plan.conflicts) };
    }
    const route = (await listVariants(deps.root())).find((m) => m.id === id)?.routes[0] ?? '/';
    active = null;
    const out = await deps.write(route, plan.changes);
    if (!out.ok) {
      return out;
    }
    await discardVariant(deps.root(), id);
    forget(id);

    return { ok: true };
  }

  async function toPage(id: string, route: string, shared: SharedChoice, dynamic?: DynamicChoice): Promise<Saved> {
    const plan = await variantToPage(deps.root(), { id, route, shared, dynamic });
    if (!plan.ok) {
      return plan;
    }
    active = null;
    const out = await deps.write(plan.route, plan.changes);
    if (!out.ok) {
      return out;
    }
    await discardVariant(deps.root(), id);
    forget(id);

    return { ok: true, route: plan.route };
  }

  async function discard(id: string): Promise<void> {
    await discardVariant(deps.root(), id);
    forget(id);
  }

  async function share(id: string, shared: boolean): Promise<void> {
    await setShared(deps.root(), id, shared);
  }

  const watch = (changed: () => void) => watchVariants(deps.root(), () => void Promise.all([...proxies.values()].map((p) => p.sync?.())).then(changed, changed));

  return { view, create, use, apply, toPage, discard, share, watch, active: () => active, activeUrl: async () => (active ? ((await proxyOf(active))?.url ?? null) : null), stop: () => [...proxies.keys()].forEach(forget) };
}
