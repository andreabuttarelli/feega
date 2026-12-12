import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { Attach, startDev } from '../src/host/dev-server.ts';
import { InstallPolicy } from '../src/host/install-policy.ts';
import { startRouteOf, statusOf } from '../src/host/start-route.ts';
import { listRoutes } from '../src/host/project-routes.ts';

const FIXTURE = join(import.meta.dirname, 'fixtures/sveltekit-css');
const MODULES = process.env.MODULES!;
const LAUNCHER = process.env.LAUNCHER!;
const SHOT = process.env.SHOT!;
const DECOY_PORT = 4917;

const base = realpathSync(mkdtempSync(join(tmpdir(), 'feega-two-tabs-')));
const root = join(base, 'repo');
const landing = join(root, 'landing');
cpSync(FIXTURE, landing, { recursive: true });
cpSync(FIXTURE, root, { recursive: true, filter: (src) => !src.includes('routes/') && !src.endsWith('+layout.svelte') });
rmSync(join(landing, 'src/routes'), { recursive: true, force: true });
mkdirSync(join(landing, 'src/routes'), { recursive: true });
writeFileSync(join(landing, 'src/routes/+page.svelte'), '<h1 style="font:700 48px system-ui;padding:40px">Landing home</h1>');
mkdirSync(join(root, 'src/routes/login'), { recursive: true });
writeFileSync(join(root, 'src/routes/login/+page.svelte'), '<h1 style="font:700 48px system-ui;padding:40px">Root app login</h1>');
const manifest = { name: 'fixture', private: true, type: 'module', scripts: { dev: 'vite dev' }, devDependencies: { '@sveltejs/kit': '*', '@sveltejs/vite-plugin-svelte': '*', svelte: '*', vite: '*' } };
for (const dir of [root, landing]) {
  writeFileSync(join(dir, 'package.json'), JSON.stringify(dir === root ? { ...manifest, workspaces: ['landing'] } : manifest));
  writeFileSync(join(dir, 'svelte.config.js'), 'export default {};');
  writeFileSync(join(dir, 'vite.config.js'), "import { sveltekit } from '@sveltejs/kit/vite';\nexport default { plugins: [sveltekit()], server: { fs: { allow: ['.'] } } };");
  rmSync(join(dir, 'src/lib'), { recursive: true, force: true });
  symlinkSync(MODULES, join(dir, 'node_modules'));
}

const hooks = { log: (l: string) => process.env.VERBOSE && process.stdout.write(l), installing: () => undefined, waiting: () => undefined, declined: () => undefined, spawned: () => undefined, install: InstallPolicy.Skip, signal: new AbortController().signal };
const decoy = spawn(join(MODULES, '.bin/vite'), ['dev', '--port', String(DECOY_PORT), '--strictPort', '--host', 'localhost'], { cwd: landing, stdio: 'ignore', env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
const alive = async (url: string) => fetch(url).then((r) => r.status, () => 0);
for (let i = 0; i < 60 && (await alive(`http://localhost:${DECOY_PORT}/`)) !== 200; i++) {
  await new Promise((r) => setTimeout(r, 500));
}

const results: string[] = [];
const check = (label: string, ok: boolean) => (results.push(`${ok ? 'ok  ' : 'FAIL'} ${label}`), ok || (process.exitCode = 1));
const stops: (() => void)[] = [];
try {
  const tabRoot = await startDev(root, LAUNCHER, hooks, '', Attach.IfRunning, '');
  if ('refused' in tabRoot) {
    throw new Error(tabRoot.refused);
  }
  stops.push(tabRoot.stop);
  check('root tab did not attach to the landing server', !tabRoot.attached && !tabRoot.upstream.includes(String(DECOY_PORT)));
  const tabLanding = await startDev(root, LAUNCHER, hooks, '', Attach.IfRunning, 'landing');
  if ('refused' in tabLanding) {
    throw new Error(tabLanding.refused);
  }
  stops.push(tabLanding.stop);
  check('landing tab attached to its own server', tabLanding.attached && tabLanding.upstream.includes(String(DECOY_PORT)));
  check('two tabs, two proxies', tabRoot.url !== tabLanding.url);

  const start = await startRouteOf('/', await listRoutes(root), (p) => statusOf(tabRoot.url, p));
  check('root has no home, opens /login', start.route === '/login' && start.moved);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1000, height: 400 } });
  await page.goto(new URL(start.route, tabRoot.url).href);
  check('root preview renders its login', (await page.locator('h1').innerText()) === 'Root app login');
  await page.screenshot({ path: SHOT.replace('.png', '-root.png') });
  await page.goto(tabLanding.url);
  await page.screenshot({ path: SHOT.replace('.png', '-landing.png') });
  check('landing tab renders the landing home', (await page.locator('h1').innerText()) === 'Landing home');
  await browser.close();
} finally {
  stops.forEach((s) => s());
  decoy.kill('SIGTERM');
  console.log(results.join('\n'));
  rmSync(base, { recursive: true, force: true });
}
