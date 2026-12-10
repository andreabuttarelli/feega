import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type ViteDevServer } from 'vite';
import { feegaRouterBase } from './router-base.ts';

const BASE = '/preview/32769/';
const ROUTER_STUB = [
  'export const BrowserRouter = (props) => ({ kind: "browser", props });',
  'export const createBrowserRouter = (routes, opts) => ({ routes, opts });',
  'export const Link = "link";'
].join('\n');
const REACT_STUB = 'export const createElement = (type, props) => type(props);';
const APP = [
  "import { BrowserRouter, createBrowserRouter, Link } from 'react-router-dom';",
  'export const wrapped = BrowserRouter({});',
  'export const explicit = BrowserRouter({ basename: "/mine" });',
  'export const created = createBrowserRouter([], undefined);',
  'export const createdExplicit = createBrowserRouter([], { basename: "/mine" });',
  'export const other = Link;'
].join('\n');

let root: string;
let vite: ViteDevServer;

function stubPackage(name: string, code: string) {
  const dir = join(root, 'node_modules', name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, version: '1.0.0', type: 'module', main: 'index.js' }));
  writeFileSync(join(dir, 'index.js'), code);
}

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'feega-router-base-'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ dependencies: { 'react-router-dom': '1.0.0', react: '1.0.0' } }));
  stubPackage('react-router-dom', ROUTER_STUB);
  stubPackage('react', REACT_STUB);
  writeFileSync(join(root, 'app.js'), APP);
  vite = await createServer({ root, base: BASE, configFile: false, logLevel: 'silent', server: { middlewareMode: true, hmr: false }, optimizeDeps: { noDiscovery: true }, ssr: { noExternal: true }, plugins: [feegaRouterBase({ base: BASE, root })] });
});

afterAll(async () => {
  await vite.close();
  rmSync(root, { recursive: true, force: true });
});

describe('react-router in an app served under a base, as in Feega Cloud', () => {
  it('BrowserRouter takes the base as its basename', async () => {
    const app = await vite.ssrLoadModule('/app.js');

    expect(app.wrapped.props.basename).toBe('/preview/32769');
  });

  it('BrowserRouter keeps a basename the app sets', async () => {
    const app = await vite.ssrLoadModule('/app.js');

    expect(app.explicit.props.basename).toBe('/mine');
  });

  it('createBrowserRouter takes the base as its basename', async () => {
    const app = await vite.ssrLoadModule('/app.js');

    expect(app.created.opts.basename).toBe('/preview/32769');
  });

  it('createBrowserRouter keeps a basename the app sets', async () => {
    const app = await vite.ssrLoadModule('/app.js');

    expect(app.createdExplicit.opts.basename).toBe('/mine');
  });

  it('everything else comes from the real package', async () => {
    const app = await vite.ssrLoadModule('/app.js');

    expect(app.other).toBe('link');
  });
});
