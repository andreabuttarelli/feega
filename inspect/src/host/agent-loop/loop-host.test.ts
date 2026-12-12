import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createVariant, writeOverride } from '../../../../packages/source-map/src/variants-store';
import { Device } from './frames';
import { agentLoop, type LoopDeps } from './loop-host';
import type { Probe } from './page-probe';

const PNG = 'cG5n';
const BASE = 'http://127.0.0.1:5173';

const raw = { page: { title: 'Home', width: 1440, height: 1200, viewportHeight: 900 }, elements: [{ role: 'heading', level: 1, text: 'Hi', box: { x: 0, y: 0, w: 100, h: 40 }, color: 'rgb(0, 0, 0)', background: 'rgb(255, 255, 255)', font: { family: 'Inter', size: 32, weight: '700', line: 40 }, src: 'src/Hero.svelte:4:2' }], omitted: 0 };

const cleanReport = (path = '/') => ({ path, viewport: { w: 390, h: 844 }, errors: [], links: [], overflow: { page: null, elements: [] }, clipped: [] });

function rig(over: Partial<Probe> = {}, deps: Partial<LoopDeps> = {}) {
  const root = mkdtempSync(join(tmpdir(), 'loop-'));
  const opened: string[] = [];
  const sheets: { label: string; png: string }[][] = [];
  const probe: Probe = {
    look: async (url) => (opened.push(url), { png: PNG, outline: raw }),
    check: async (url) => (opened.push(url), { report: cleanReport(new URL(url).pathname), statuses: {} }),
    sideBySide: async (shots) => (sheets.push(shots), 'c2hlZXQ='),
    close: async () => undefined,
    ...over
  };
  const loop = agentLoop({ probe, base: () => BASE, variantUrl: async (id) => (id === 'bold' ? 'http://127.0.0.1:5999' : null), routes: async () => ['/', '/about'], root: () => root, ...deps });

  return { root, loop, opened, sheets };
}

const write = (root: string, file: string, text: string) => (mkdirSync(dirname(join(root, file)), { recursive: true }), writeFileSync(join(root, file), text));

describe('look', () => {
  it('opens the route of the running app and answers the picture with the outline', async () => {
    const { loop, opened } = rig();

    const out = await loop.look({ route: '/pricing', device: Device.Phone });

    expect(opened).toEqual([`${BASE}/pricing`]);
    expect(out).toMatchObject({ png: PNG, look: { route: '/pricing', device: 'phone', variant: null, page: { title: 'Home' }, elements: ['h1 "Hi" 100x40 @0,0 #000000 on #ffffff Inter 32/40 700 src/Hero.svelte:4'] } });
  });

  it('opens the variant instead of the base when it is asked for', async () => {
    const { loop, opened } = rig();

    const out = await loop.look({ route: '/', device: Device.Desktop, variant: 'bold' });

    expect(opened).toEqual(['http://127.0.0.1:5999/']);
    expect(out).toMatchObject({ look: { variant: 'bold' } });
  });

  it('refuses an unknown variant', async () => {
    const { loop } = rig();

    expect(await loop.look({ route: '/', device: Device.Desktop, variant: 'nope' })).toEqual({ error: expect.stringContaining('No variant nope') });
  });

  it('says so when the dev server is not running', async () => {
    const { loop } = rig({}, { base: () => null });

    expect(await loop.look({ route: '/', device: Device.Desktop })).toEqual({ error: expect.stringContaining('dev server is not running') });
  });

  it('refuses a route that leaves the app', async () => {
    const { loop } = rig();

    expect(await loop.look({ route: '//evil.example/x', device: Device.Desktop })).toEqual({ error: expect.stringContaining('route of the app') });
  });

  it('turns a failure of the page into an answer', async () => {
    const { loop } = rig({ look: async () => Promise.reject(new Error('The page did not answer Feega.')) });

    expect(await loop.look({ route: '/', device: Device.Desktop })).toEqual({ error: 'The page did not answer Feega.' });
  });
});

describe('check', () => {
  const sick = {
    ...cleanReport('/'),
    errors: [{ kind: 'console', message: 'hydration failed', count: 2, src: 'src/App.svelte:7:1' }],
    links: [{ path: '/gone', src: 'src/Nav.svelte:3:1', text: 'Docs' }],
    overflow: { page: null, elements: [{ src: 'src/Wide.svelte:9:1', tag: 'div', overflow: 120 }] }
  };

  it('lists the issues of one route with the line each comes from', async () => {
    const { loop } = rig({ check: async () => ({ report: sick, statuses: { '/gone': 404 } }) });

    const out = (await loop.check({ route: '/', device: Device.Phone })) as { check: { issues: Record<string, unknown>[]; counts: Record<string, number> } };

    expect(out.check.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ route: '/', kind: 'link-broken', severity: 'error', src: 'src/Nav.svelte:3', on: ['phone'] }),
        expect.objectContaining({ kind: 'console', src: 'src/App.svelte:7', count: 2 }),
        expect.objectContaining({ kind: 'element-overflow', src: 'src/Wide.svelte:9' })
      ])
    );
    expect(out.check.counts).toEqual({ error: 1, warning: 2 });
  });

  it('checks a route on phone and desktop by default and merges what both saw', async () => {
    const seen: Device[] = [];
    const { loop } = rig({ check: async (_, device) => (seen.push(device), { report: { ...sick, links: [], overflow: { page: null, elements: [] } }, statuses: {} }) });

    const out = (await loop.check({ route: '/' })) as { check: { issues: { on: string[] }[]; checked: unknown[] } };

    expect(seen).toEqual([Device.Phone, Device.Desktop]);
    expect(out.check.issues).toEqual([expect.objectContaining({ on: ['phone', 'desktop'] })]);
  });

  it('walks every static route of the app on phone when no route is given', async () => {
    const { loop, opened } = rig();

    const out = (await loop.check({})) as { check: { checked: { route: string }[] } };

    expect(opened).toEqual([`${BASE}/`, `${BASE}/about`]);
    expect(out.check.checked.map((c) => c.route)).toEqual(['/', '/about']);
  });

  it('checks the variant instead of the base when it is asked for', async () => {
    const { loop, opened } = rig();

    await loop.check({ route: '/', variant: 'bold', device: Device.Phone });

    expect(opened).toEqual(['http://127.0.0.1:5999/']);
  });

  it('reports a route that would not load and goes on', async () => {
    const { loop } = rig({ check: async (url) => (url.endsWith('/about') ? Promise.reject(new Error('net::ERR_FAILED')) : { report: cleanReport(), statuses: {} }) });

    const out = (await loop.check({})) as { check: { issues: Record<string, unknown>[] } };

    expect(out.check.issues).toEqual([expect.objectContaining({ route: '/about', kind: 'unreachable', severity: 'error', message: 'net::ERR_FAILED' })]);
  });
});

describe('compare', () => {
  it('puts the base and the variant side by side with the changed lines', async () => {
    const { root, sheets, loop } = rig({}, { variantUrl: async () => 'http://127.0.0.1:5999' });
    write(root, 'src/Hero.svelte', '<h1>Hi</h1>\n<p>Same</p>\n');
    const made = await createVariant(root, { name: 'Bold', routes: ['/'] });
    await writeOverride(root, made.id, 'src/Hero.svelte', '<h1 class="big">Hi</h1>\n<p>Same</p>\n');

    const out = await loop.compare({ route: '/', variant: made.id, device: Device.Desktop });

    expect(sheets[0].map((s) => s.label)).toEqual(['Base', 'Bold']);
    expect(out).toEqual({ png: 'c2hlZXQ=', compare: { route: '/', device: 'desktop', variant: { id: made.id, name: 'Bold' }, files: [{ path: 'src/Hero.svelte', line: 1, removed: ['<h1>Hi</h1>'], added: ['<h1 class="big">Hi</h1>'] }] } });
  });

  it('refuses a variant that does not exist', async () => {
    const { loop } = rig();

    expect(await loop.compare({ route: '/', variant: 'ghost', device: Device.Desktop })).toEqual({ error: expect.stringContaining('No variant ghost') });
  });
});
