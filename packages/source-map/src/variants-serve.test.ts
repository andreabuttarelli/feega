import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as listen, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createServer, type ViteDevServer } from 'vite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { feegaSource } from './vite.ts';
import { VARIANT_HEADER, VARIANT_QUERY, runInVariant } from './variants-serve.ts';

import { FILES_DIR, VARIANTS_DIR, createVariant, writeOverride } from './variants-store.ts';

const FIXTURES_DIR = fileURLToPath(new URL('../fixtures/', import.meta.url));
const OK = 200;

const cleanups: (() => Promise<void> | void)[] = [];

afterEach(async () => {
  while (cleanups.length) {
    await cleanups.pop()!();
  }
});

async function site(files: Record<string, string>) {
  const root = mkdtempSync(join(FIXTURES_DIR, '.variant-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  const vite: ViteDevServer = await createServer({ root, configFile: false, logLevel: 'silent', server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom', plugins: [svelte(), feegaSource({ root })] });
  const http: Server = listen(vite.middlewares);
  await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(http.address() as AddressInfo).port}`;
  cleanups.push(async () => {
    http.closeAllConnections();
    http.close();
    await vite.close();
    rmSync(root, { recursive: true, force: true });
  });

  return { root, vite, get: (path: string, headers: Record<string, string> = {}) => fetch(`${origin}${path}`, { headers }).then(async (r) => ({ status: r.status, text: await r.text() })) };
}

const PAGE = '<script>import Hero from "./Hero.svelte";</script>\n<Hero />\n';
const HERO = '<h1>Base hero</h1>\n';
const VARIANT_HERO = '<h1>Bold hero</h1>\n';

describe('serving a design variant from the same dev server', () => {
  it('serves the override only to a request that carries the variant', async () => {
    const s = await site({ 'src/Page.svelte': PAGE, 'src/Hero.svelte': HERO });
    const made = await createVariant(s.root, { name: 'bold', routes: ['/'] });
    await writeOverride(s.root, made.id, 'src/Hero.svelte', VARIANT_HERO);

    const base = await s.get('/src/Hero.svelte');
    const variant = await s.get('/src/Hero.svelte', { [VARIANT_HEADER]: made.id });
    const viaQuery = await s.get(`/src/Hero.svelte?${VARIANT_QUERY}=${made.id}`);

    expect(base.text).toContain('Base hero');
    expect(variant.text).toContain('Bold hero');
    expect(variant.text).toContain('data-feega-src="src/Hero.svelte:1:1"');
    expect(viaQuery.text).toContain('Bold hero');
  });

  it('serves the style block of the variant, not the base one', async () => {
    const s = await site({ 'src/Hero.svelte': '<h1>Base</h1>\n<style>h1 { color: red; }</style>\n' });
    const made = await createVariant(s.root, { name: 'bold', routes: [] });
    await writeOverride(s.root, made.id, 'src/Hero.svelte', '<h1>Bold</h1>\n<style>h1 { color: blue; }</style>\n');
    await s.get('/src/Hero.svelte');

    const script = (await s.get('/src/Hero.svelte', { [VARIANT_HEADER]: made.id })).text;
    const styleUrl = script.match(/["'](\/src\/Hero\.svelte\?[^"']*type=style[^"']*)["']/)?.[1];
    const css = (await s.get(styleUrl!.replace(/&amp;/g, '&'), { [VARIANT_HEADER]: made.id })).text;

    expect(css).toContain('blue');
    expect(css).not.toContain('red');
  });

  it('serves the new style block after the variant style is edited', async () => {
    const s = await site({ 'src/Hero.svelte': '<h1>Base</h1>\n<style>h1 { color: red; }</style>\n' });
    const made = await createVariant(s.root, { name: 'bold', routes: [] });
    await writeOverride(s.root, made.id, 'src/Hero.svelte', '<h1>Bold</h1>\n<style>h1 { color: blue; }</style>\n');
    const urlOf = async () => ((await s.get('/src/Hero.svelte', { [VARIANT_HEADER]: made.id })).text.match(/["'](\/src\/Hero\.svelte\?[^"']*type=style[^"']*)["']/)?.[1] ?? '').replace(/&amp;/g, '&');
    await s.get((await urlOf()), { [VARIANT_HEADER]: made.id });

    await writeOverride(s.root, made.id, 'src/Hero.svelte', '<h1>Bold</h1>\n<style>h1 { color: green; }</style>\n');

    await vi.waitFor(async () => expect((await s.get(await urlOf(), { [VARIANT_HEADER]: made.id })).text).toContain('green'), { timeout: 5000 });
  });

  it('serves the base twice after a variant request, with no leftover', async () => {
    const s = await site({ 'src/Hero.svelte': HERO });
    const made = await createVariant(s.root, { name: 'bold', routes: [] });
    await writeOverride(s.root, made.id, 'src/Hero.svelte', VARIANT_HERO);

    await s.get('/src/Hero.svelte', { [VARIANT_HEADER]: made.id });

    expect((await s.get('/src/Hero.svelte')).text).toContain('Base hero');
  });

  it('serves two variants of one file side by side', async () => {
    const s = await site({ 'src/Hero.svelte': HERO });
    const a = await createVariant(s.root, { name: 'a', routes: [] });
    const b = await createVariant(s.root, { name: 'b', routes: [] });
    await writeOverride(s.root, a.id, 'src/Hero.svelte', '<h1>Alpha</h1>\n');
    await writeOverride(s.root, b.id, 'src/Hero.svelte', '<h1>Beta</h1>\n');

    const [fromA, fromB] = await Promise.all([s.get('/src/Hero.svelte', { [VARIANT_HEADER]: a.id }), s.get('/src/Hero.svelte', { [VARIANT_HEADER]: b.id })]);

    expect(fromA.text).toContain('Alpha');
    expect(fromB.text).toContain('Beta');
  });

  it('serves the new override after the variant is edited', async () => {
    const s = await site({ 'src/Hero.svelte': HERO });
    const made = await createVariant(s.root, { name: 'bold', routes: [] });
    await writeOverride(s.root, made.id, 'src/Hero.svelte', VARIANT_HERO);
    await s.get('/src/Hero.svelte', { [VARIANT_HEADER]: made.id });

    await writeOverride(s.root, made.id, 'src/Hero.svelte', '<h1>Edited hero</h1>\n');

    await vi.waitFor(async () => expect((await s.get('/src/Hero.svelte', { [VARIANT_HEADER]: made.id })).text).toContain('Edited hero'), { timeout: 5000 });
  });

  it('tells the previews to reload when a variant gets its first override', async () => {
    const s = await site({ 'src/Hero.svelte': HERO });
    const send = vi.spyOn(s.vite.ws, 'send');
    const made = await createVariant(s.root, { name: 'bold', routes: [] });
    await writeOverride(s.root, made.id, 'src/Hero.svelte', VARIANT_HERO);

    s.vite.watcher.emit('all', 'add', join(s.root, VARIANTS_DIR, made.id, FILES_DIR, 'src', 'Hero.svelte'));

    expect(send).toHaveBeenCalledWith(expect.objectContaining({ type: 'full-reload' }));
  });

  it('serves a file the variant adds', async () => {
    const s = await site({ 'src/Page.svelte': PAGE });
    const made = await createVariant(s.root, { name: 'new', routes: [] });
    await writeOverride(s.root, made.id, 'src/Extra.svelte', '<p>Extra</p>\n');

    expect((await s.get('/src/Extra.svelte', { [VARIANT_HEADER]: made.id })).text).toContain('Extra');
  });

  it('answers the base for an unknown variant id', async () => {
    const s = await site({ 'src/Hero.svelte': HERO });

    const out = await s.get('/src/Hero.svelte', { [VARIANT_HEADER]: 'nope' });

    expect(out.status).toBe(OK);
    expect(out.text).toContain('Base hero');
  });

  it('renders the page on the server with the variant inside, imports included', async () => {
    const s = await site({ 'src/Page.svelte': PAGE, 'src/Hero.svelte': HERO });
    const made = await createVariant(s.root, { name: 'bold', routes: ['/'] });
    await writeOverride(s.root, made.id, 'src/Hero.svelte', VARIANT_HERO);
    const render = async () => {
      const mod = await s.vite.ssrLoadModule('/src/Page.svelte');
      const { render: out } = await s.vite.ssrLoadModule('svelte/server');
      return out(mod.default).body;
    };

    const inVariant = await runInVariant(made.id, render);
    const inBase = await render();

    expect(inVariant).toContain('Bold hero');
    expect(inBase).toContain('Base hero');
  });

  it('renders a variant of a page that imports a file with a query like ?raw', async () => {
    const page = '<script>import Hero from "./Hero.svelte"; import terms from "./terms.html?raw";</script>\n<Hero />\n<div>{terms}</div>\n';
    const s = await site({ 'src/Page.svelte': page, 'src/Hero.svelte': HERO, 'src/terms.html': '<p>Terms text</p>\n' });
    const made = await createVariant(s.root, { name: 'bold', routes: ['/'] });
    await writeOverride(s.root, made.id, 'src/Hero.svelte', VARIANT_HERO);

    const body = await runInVariant(made.id, async () => {
      const mod = await s.vite.ssrLoadModule('/src/Page.svelte');
      const { render: out } = await s.vite.ssrLoadModule('svelte/server');
      return out(mod.default).body;
    });

    expect(body).toContain('Bold hero');
    expect(body).toContain('Terms text');
  });
});
