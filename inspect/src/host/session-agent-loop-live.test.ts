import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { localTools } from '../../../npx/src/mcp/local-tools';
import { Shots } from '../../../npx/src/mcp/shots';
import type { ViewMessage } from '../messages';
import bridgeFiles from './bridge-files.json';
import { chromeBinary } from './agent-loop/chrome';
import { editorRegistry } from './local-bridge/editors';
import { publishLocalTo } from './local-bridge/publish';
import { memoryAccountStore } from './account';
import { memoryOnboardingStore } from './onboarding';
import type { Platform } from './platform';

const BRIDGE_DIR = join(__dirname, '../../../packages/source-map/src');
const BRIDGE_PREFIX = '/__feega/';
const VARIANT_HEADER = 'x-feega-variant';

const page = (heading: string) => `<!doctype html><html><head><title>Northwind</title><script type="module" src="${BRIDGE_PREFIX}bridge.js"></script></head>
<body style="margin:0;font-family:Arial"><main data-feega-src="src/routes/+page.svelte:3:1"><h1 data-feega-src="src/routes/+page.svelte:4:3" style="font-size:40px;margin:24px">${heading}</h1>
<a href="/gone">Docs</a><div style="width:800px;height:30px;background:#eee" data-feega-src="src/routes/+page.svelte:8:3">wide</div></main></body></html>`;

const dev = vi.hoisted(() => ({ upstream: '' }));

vi.mock('./dev-server', async (original) => ({
  ...(await original<typeof import('./dev-server')>()),
  startDev: async () => ({ url: dev.upstream, upstream: dev.upstream, plan: { framework: 'vite', appDir: '' }, launch: 'vite', attached: false, pid: null, command: 'vite', stop: () => undefined, exited: () => undefined })
}));

const { inspectSession } = await import('./session');

const binary = await chromeBinary();

describe.skipIf(!binary)('the design loop on a running app, through the real session', () => {
  let app: Server;
  let session: ReturnType<typeof inspectSession>;
  let tools: ReturnType<typeof localTools>;
  let workspace: string;

  beforeAll(async () => {
    app = createServer((request, response) => {
      const path = request.url ?? '/';
      if (path.startsWith(BRIDGE_PREFIX)) {
        response.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(join(BRIDGE_DIR, path.slice(BRIDGE_PREFIX.length))));
        return;
      }
      if (path === '/gone') {
        response.writeHead(404).end('no');
        return;
      }
      response.writeHead(200, { 'content-type': 'text/html' }).end(page(request.headers[VARIANT_HEADER] ? 'Plan faster' : 'Plan your launch'));
    });
    await new Promise<void>((resolve) => app.listen(0, '127.0.0.1', resolve));
    dev.upstream = `http://127.0.0.1:${(app.address() as { port: number }).port}/`;

    workspace = mkdtempSync(join(tmpdir(), 'feega-loop-live-'));
    mkdirSync(join(workspace, 'src/routes'), { recursive: true });
    writeFileSync(join(workspace, 'package.json'), '{}');
    const launcher = join(workspace, 'node_modules/.feega-inspect');
    mkdirSync(launcher, { recursive: true });
    bridgeFiles.filter((file) => existsSync(join(BRIDGE_DIR, file))).forEach((file) => copyFileSync(join(BRIDGE_DIR, file), join(launcher, file)));
    writeFileSync(join(workspace, 'src/routes/+page.svelte'), '<h1>Plan your launch</h1>\n');
    const registry = editorRegistry({ dir: mkdtempSync(join(tmpdir(), 'feega-reg-')), alive: () => true });
    const platform = { account: memoryAccountStore(), version: '1', launcher: '', send: (_: ViewMessage) => undefined, receive: () => undefined, settings: () => ({}), stored: () => undefined, store: async () => undefined, log: () => undefined, notify: () => undefined, warn: async () => false, localBridge: publishLocalTo(registry), onboarding: memoryOnboardingStore() } as unknown as Platform;
    session = inspectSession(platform, workspace);
    await session.start();
    tools = localTools({ registry, send: fetch, cwd: workspace, git: async () => '', cloud: 'http://localhost:4700' });
  }, 30_000);

  afterAll(async () => {
    await session.stop();
    app.close();
  });

  it('feega_look returns a picture and the outline of the running page', async () => {
    const out = (await tools.feega_look.run({ route: '/', device: 'phone' })) as Shots;

    expect(out).toBeInstanceOf(Shots);
    expect(Buffer.from(out.png, 'base64').subarray(1, 4).toString()).toBe('PNG');
    expect(JSON.stringify(out.data)).toContain('h1 \\"Plan your launch\\"');
    expect(JSON.stringify(out.data)).toContain('src/routes/+page.svelte:4');
  });

  it('feega_check finds the broken link and what sticks out on a phone, with source lines', async () => {
    const { check } = (await tools.feega_check.run({ route: '/' })) as { check: { issues: { kind: string; src: string | null; on: string[] }[] } };

    expect(check.issues).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'link-broken' }), expect.objectContaining({ kind: 'element-overflow', src: 'src/routes/+page.svelte:8', on: ['phone'] })]));
  });

  it('feega_look and feega_compare see a variant the agent wrote', async () => {
    const made = (await tools.feega_variant_create.run({ name: 'Faster', route: '/' })) as { id: string };
    await tools.feega_variant_write.run({ id: made.id, file: 'src/routes/+page.svelte', content: '<h1>Plan faster</h1>\n' });

    const seen = (await tools.feega_look.run({ route: '/', device: 'desktop', variant: made.id })) as Shots;
    const both = (await tools.feega_compare.run({ variant: made.id, route: '/' })) as Shots;

    expect(JSON.stringify(seen.data)).toContain('Plan faster');
    expect(both.data).toMatchObject({ compare: { variant: { id: made.id, name: 'Faster' }, files: [{ path: 'src/routes/+page.svelte', line: 1, removed: ['<h1>Plan your launch</h1>'], added: ['<h1>Plan faster</h1>'] }] } });
    expect(Buffer.from(both.png, 'base64').readUInt32BE(16)).toBeGreaterThan(2 * 1440);
  }, 30_000);
});
