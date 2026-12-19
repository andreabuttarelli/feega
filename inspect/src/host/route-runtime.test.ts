import { describe, expect, it } from 'vitest';
import type { PageRoute } from './page-route';
import { generatorPages, routeRuntime } from './route-runtime';

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const BLOG = '/blog/[slug]';
const SHOP = '/shop/[id]';
const FILES = new Map([
  [BLOG, 'src/routes/blog/[slug]/+page.svelte'],
  [SHOP, 'src/routes/shop/[id]/+page.svelte']
]);

type Reply = { entries?: Record<string, string>[]; reasons?: string[] } | 'html';

function setup(replies: Record<string, Reply>, over: { enabled?: boolean; base?: string | null } = {}) {
  const asked: string[] = [];
  let inFlight = 0;
  let overlap = false;
  const shown: PageRoute[][] = [];
  const runtime = routeRuntime({
    base: () => (over.base === undefined ? 'http://127.0.0.1:5173' : over.base),
    enabled: () => over.enabled ?? true,
    files: async () => FILES,
    shown: async (routes) => void shown.push(routes),
    fetcher: async (url) => {
      const file = new URL(String(url)).searchParams.get('file') ?? '';
      if (file === '') {
        return { ok: false } as Response;
      }
      asked.push(file);
      overlap ||= inFlight > 0;
      inFlight++;
      await Promise.resolve();
      inFlight--;
      const reply = replies[file];
      return { ok: reply !== undefined && reply !== 'html', json: async () => (reply === 'html' ? Promise.reject(new Error('not json')) : reply) } as Response;
    }
  });

  return { runtime, asked, shown, overlapped: () => overlap };
}

const dynamic = (route: string, sourced?: string[]): PageRoute => ({ route, dynamic: true, sourced });
const sourcedOf = (routes: PageRoute[], route: string) => routes.find((r) => r.route === route)?.sourced;

describe('runtime route entries', () => {
  it('adds the entries a route generates, ahead of the ones found in source', async () => {
    const { runtime } = setup({ [FILES.get(BLOG)!]: { entries: [{ slug: 'hello' }, { slug: 'world' }] } });
    const routes = [dynamic(BLOG, ['/blog/linked'])];
    await runtime.run(routes);

    expect(sourcedOf(runtime.overlay(routes), BLOG)).toEqual(['/blog/hello', '/blog/world', '/blog/linked']);
  });

  it('asks the endpoint at the root of a dev server url that ends with a slash', async () => {
    let asked = '';
    const runtime = routeRuntime({
      base: () => 'http://localhost:5173/',
      enabled: () => true,
      files: async () => FILES,
      shown: async () => undefined,
      fetcher: async (url) => (new URL(String(url)).searchParams.has('file') ? ((asked = String(url)), { ok: true, json: async () => ({ entries: [] }) } as Response) : ({ ok: false } as Response))
    });
    await runtime.run([dynamic(BLOG)]);

    expect(new URL(asked).pathname).toBe('/__feega/route-entries');
  });

  it('asks one route at a time and shows the list after each answer', async () => {
    const { runtime, shown, overlapped } = setup({ [FILES.get(BLOG)!]: { entries: [{ slug: 'a1' }] }, [FILES.get(SHOP)!]: { entries: [{ id: '42' }] } });
    await runtime.run([dynamic(BLOG), dynamic(SHOP)]);

    expect(overlapped()).toBe(false);
    expect(shown.map((routes) => routes.flatMap((r) => r.sourced ?? []))).toEqual([['/blog/a1'], ['/blog/a1', '/shop/42']]);
  });

  it('leaves out a route that already has enough examples and a static route', async () => {
    const { runtime, asked } = setup({});
    const full = Array.from({ length: 10 }, (_, i) => `/blog/p${i}`);
    await runtime.run([dynamic(BLOG, full), { route: '/about', dynamic: false }]);

    expect(asked).toEqual([]);
  });

  it('asks nothing when the setting is off', async () => {
    const { runtime, asked } = setup({}, { enabled: false });
    await runtime.run([dynamic(BLOG)]);

    expect(asked).toEqual([]);
  });

  it('asks nothing while there is no dev server, and asks again once there is', async () => {
    let base: string | null = null;
    const asked: string[] = [];
    const runtime = routeRuntime({
      base: () => base,
      enabled: () => true,
      files: async () => FILES,
      shown: async () => undefined,
      fetcher: async (url) => (new URL(String(url)).searchParams.has('file') ? (asked.push(String(url)), { ok: true, json: async () => ({ entries: [] }) } as Response) : ({ ok: false } as Response))
    });
    await runtime.run([dynamic(BLOG)]);
    base = 'http://127.0.0.1:5173';
    await runtime.run([dynamic(BLOG)]);

    expect(asked).toHaveLength(1);
  });

  it('keeps going when a route answers with something that is not JSON', async () => {
    const { runtime } = setup({ [FILES.get(BLOG)!]: 'html', [FILES.get(SHOP)!]: { entries: [{ id: '42' }] } });
    const routes = [dynamic(BLOG), dynamic(SHOP)];
    await runtime.run(routes);

    expect(sourcedOf(runtime.overlay(routes), SHOP)).toEqual(['/shop/42']);
  });

  it('drops an entry that does not fill every parameter of the route', async () => {
    const { runtime } = setup({ [FILES.get(BLOG)!]: { entries: [{ other: 'x' }, { slug: 'ok' }] } });
    const routes = [dynamic(BLOG)];
    await runtime.run(routes);

    expect(sourcedOf(runtime.overlay(routes), BLOG)).toEqual(['/blog/ok']);
  });

  it('asks a route only once until one of its files changes', async () => {
    const { runtime, asked } = setup({});
    const routes = [dynamic(BLOG), dynamic(SHOP)];
    await runtime.run(routes);
    await runtime.run(routes);
    await runtime.touched(['src/routes/blog/[slug]/+page.ts']);

    expect(asked).toEqual([FILES.get(BLOG), FILES.get(SHOP), FILES.get(BLOG)]);
  });

  it('asks again every route under a changed layout', async () => {
    const { runtime, asked } = setup({});
    await runtime.run([dynamic(BLOG), dynamic(SHOP)]);
    asked.length = 0;
    await runtime.touched(['src/routes/+layout.ts']);

    expect(asked).toEqual([FILES.get(BLOG), FILES.get(SHOP)]);
  });

  it('ignores a change to a file that is not a route file', async () => {
    const { runtime, asked } = setup({});
    await runtime.run([dynamic(BLOG)]);
    asked.length = 0;
    await runtime.touched(['src/lib/utils.ts']);

    expect(asked).toEqual([]);
  });

  it('shows the source examples only when the setting is off', async () => {
    let on = true;
    const runtime = routeRuntime({
      base: () => 'http://127.0.0.1:5173',
      enabled: () => on,
      files: async () => FILES,
      shown: async () => undefined,
      fetcher: async () => ({ ok: true, json: async () => ({ entries: [{ slug: 'hello' }] }) }) as Response
    });
    const routes = [dynamic(BLOG, ['/blog/linked'])];
    await runtime.run(routes);
    on = false;

    expect(sourcedOf(runtime.overlay(routes), BLOG)).toEqual(['/blog/linked']);
  });

  it('drops the old examples of a changed route that now generates none', async () => {
    const replies: Record<string, Reply> = { [FILES.get(BLOG)!]: { entries: [{ slug: 'hello' }] } };
    const { runtime } = setup(replies);
    const routes = [dynamic(BLOG)];
    await runtime.run(routes);
    replies[FILES.get(BLOG)!] = { entries: [] };
    await runtime.touched(['src/routes/blog/[slug]/+page.ts']);

    expect(sourcedOf(runtime.overlay(routes), BLOG)).toBeUndefined();
  });
});

describe('generatorPages', () => {
  it('maps a dynamic SvelteKit or Astro page to its route and leaves the rest out', () => {
    const files = ['src/routes/blog/[slug]/+page.svelte', 'src/routes/blog/[slug]/+page.ts', 'src/routes/about/+page.svelte', 'src/pages/p/[id].astro', 'app/shop/[id]/page.tsx'];

    expect([...generatorPages(files)]).toEqual([
      ['/blog/[slug]', 'src/routes/blog/[slug]/+page.svelte'],
      ['/p/[id]', 'src/pages/p/[id].astro']
    ]);
  });
});

describe('runtime matchers', () => {
  const TEMPLATE = '/t/[id=ab]';
  const HUB = '/t/[slug=cd]';
  const files = new Map([
    [TEMPLATE, 'src/routes/t/[id=ab]/+page.svelte'],
    [HUB, 'src/routes/t/[slug=cd]/+page.svelte']
  ]);
  const accepted: Record<string, string[]> = { ab: ['a'], cd: ['c'] };

  it('keeps for each route only the examples the dev server says its matcher accepts', async () => {
    const runtime = routeRuntime({
      base: () => 'http://127.0.0.1:5173',
      enabled: () => true,
      files: async () => files,
      shown: async () => undefined,
      fetcher: async (url) => {
        const target = new URL(String(url));
        const matcher = target.searchParams.get('matcher');
        const html = target.pathname === '/t' ? '<a href="/t/a">a</a><a href="/t/c">c</a>' : '';

        return { ok: true, status: 200, json: async () => (matcher ? { match: accepted[matcher].includes(target.searchParams.get('value')!) } : { entries: [] }), text: async () => html } as Response;
      }
    });
    const routes = [dynamic(TEMPLATE), dynamic(HUB)];
    await runtime.run(routes);

    expect([sourcedOf(runtime.overlay(routes), TEMPLATE), sourcedOf(runtime.overlay(routes), HUB)]).toEqual([['/t/a'], ['/t/c']]);
  });
});

describe('runtime pending state', () => {
  const finding = (routes: PageRoute[], route: string) => routes.find((r) => r.route === route)?.finding;

  it('marks a route as being resolved until the server has answered', async () => {
    const { runtime } = setup({ [FILES.get(BLOG)!]: { entries: [{ slug: 'hello' }] } });
    const routes = [dynamic(BLOG)];
    const before = finding(runtime.overlay(routes), BLOG);
    await runtime.run(routes);

    expect([before, finding(runtime.overlay(routes), BLOG)]).toEqual([true, undefined]);
  });

  it('does not mark anything without a dev server', () => {
    const { runtime } = setup({}, { base: null });

    expect(finding(runtime.overlay([dynamic(BLOG)]), BLOG)).toBeUndefined();
  });
});

describe('runtime probing', () => {
  it('drops a source example the server answers 404 and takes a listed one that works', async () => {
    const runtime = routeRuntime({
      base: () => 'http://127.0.0.1:5173',
      enabled: () => true,
      files: async () => FILES,
      shown: async () => undefined,
      fetcher: async (url) => {
        const { pathname } = new URL(String(url));
        const html = pathname === '/blog' ? '<a href="/blog/bad-one">x</a><a href="/blog/good-one">y</a>' : '';
        const missing = pathname === '/blog/bad-one';

        return { ok: !missing, status: missing ? 404 : 200, json: async () => ({ entries: [] }), text: async () => html } as Response;
      }
    });
    const routes = [dynamic(BLOG, ['/blog/bad-one'])];
    await runtime.run(routes);

    expect(sourcedOf(runtime.overlay(routes), BLOG)).toEqual(['/blog/good-one']);
  });
});

describe('runtime listing fallback', () => {
  it('takes examples from the parent listing page when the server generates none', async () => {
    const runtime = routeRuntime({
      base: () => 'http://127.0.0.1:5173',
      enabled: () => true,
      files: async () => FILES,
      shown: async () => undefined,
      fetcher: async (url) => {
        const { pathname } = new URL(String(url));
        const html = pathname === '/blog' ? '<a href="/blog/first-post">One</a><a href="/about">About</a>' : '';

        return { ok: true, json: async () => ({ entries: [] }), text: async () => html } as Response;
      }
    });
    const routes = [dynamic(BLOG)];
    await runtime.run(routes);

    expect(sourcedOf(runtime.overlay(routes), BLOG)).toEqual(['/blog/first-post']);
  });
  it('never lets a late answer from a project left behind land in the next one', async () => {
    let releaseFirst: () => void = () => undefined;
    let calls = 0;
    const shown: PageRoute[][] = [];
    const runtime = routeRuntime({
      base: () => 'http://127.0.0.1:5173',
      enabled: () => true,
      files: async () => FILES,
      shown: async (routes) => void shown.push(routes),
      fetcher: async (url) => {
        if (!new URL(String(url)).searchParams.has('file')) {
          return { ok: false } as Response;
        }
        if (calls++ > 0) {
          return { ok: true, json: async () => ({ entries: [] }) } as Response;
        }
        await new Promise<void>((resolve) => (releaseFirst = resolve));
        return { ok: true, json: async () => ({ entries: [{ slug: 'old' }] }) } as Response;
      }
    });
    const left = runtime.run([dynamic(BLOG)]);
    await pause(0);
    runtime.reset();
    const next = [dynamic(BLOG)];
    const current = runtime.run(next);
    releaseFirst();
    await Promise.all([left, current]);

    expect(shown.flat().flatMap((r) => r.sourced ?? [])).not.toContain('/blog/old');
    expect(sourcedOf(runtime.overlay(next), BLOG)).toBeUndefined();
  });
});
