import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { openPanel, DARK } from './harness.mts';
import { Browser } from '../src/messages.ts';
import { cookiesDb, FIXTURE_PASSWORD } from './fixtures/chrome-cookies/make.ts';
import { SESSION_COOKIE } from './fixtures/chrome-cookies/server.ts';

const SHOTS = process.env.SHOTS ?? join(homedir(), 'Documents/feega-videos/redesign/flow-sign-in');
mkdirSync(SHOTS, { recursive: true });
const root = realpathSync(mkdtempSync(join(tmpdir(), 'gated-app-')));
const home = mkdtempSync(join(tmpdir(), 'fake-home-'));
const apps = mkdtempSync(join(tmpdir(), 'fake-apps-'));
mkdirSync(join(apps, 'Google Chrome.app'));

const put = (base: string, path: string, text: string | Uint8Array) => {
  const file = join(base, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};

put(root, 'package.json', JSON.stringify({ name: 'gated', private: true, scripts: { dev: 'vite' }, devDependencies: { '@sveltejs/kit': '*', vite: '*' } }));
put(root, 'src/routes/+page.svelte', '<h1>Home</h1><a href="/dashboard">Dashboard</a><a href="/app/new">New</a>');
put(root, 'src/routes/login/+page.svelte', '<h1>Sign in</h1>');
for (const route of ['dashboard', 'app/new']) {
  put(root, `src/routes/${route}/+page.svelte`, `<h1>${route}</h1>`);
  put(root, `src/routes/${route}/+page.server.ts`, `import { fail, redirect } from '@sveltejs/kit';\nexport const load = async ({ locals }) => {\n  if (!locals.user) {\n    redirect(303, '/login');\n  }\n};\nexport const actions = { default: async () => fail(400, { error: 'That does not look like a public web address.' }) };\n`);
}

let valid = 'first';
const page = (title: string, body: string) => `<!doctype html><html><head><title>${title}</title><style>body{font:40px system-ui;margin:80px;background:#e9f0ff;color:#123}a{margin-right:32px}</style></head><body><h1>${title}</h1>${body}</body></html>`;
const app = createServer((req, res) => {
  const path = (req.url ?? '/').split('?')[0];
  const signed = (req.headers.cookie ?? '').split('; ').includes(`${SESSION_COOKIE}=${valid}`);
  const open = path === '/' || path === '/login';
  if (!open && !signed) {
    res.writeHead(303, { location: '/login' }).end();
    return;
  }
  const body = open ? '<a href="/dashboard">Dashboard</a><a href="/app/new">New</a>' : '<p>Signed in as Ada. This is the real page.</p>';
  res.writeHead(200, { 'content-type': 'text/html' }).end(page(path === '/' ? 'Home' : path === '/login' ? 'Sign in' : `Real ${path}`, body));
});
await new Promise<void>((done) => app.listen(0, 'localhost', done));
const url = `http://localhost:${(app.address() as { port: number }).port}/`;

const store = async (rows: { host: string; name: string; value: string }[]) => put(home, 'Library/Application Support/Google/Chrome/Default/Network/Cookies', await cookiesDb(rows));
await store([]);

const opened: string[] = [];
const panel = await openPanel(root, DARK, undefined, undefined, { attach: url, signIn: { home, appDirs: [apps], defaultBrowser: async () => Browser.Chrome, password: async () => FIXTURE_PASSWORD, openIn: (browser, to) => void opened.push(`${browser} ${to}`) } });
const { page: view } = panel;
view.setDefaultTimeout(20_000);
view.on('pageerror', (error) => console.log('pageerror', error.message.slice(0, 200)));
await view.setViewportSize({ width: 1440, height: 900 });
await view.waitForTimeout(4000);

const shot = (name: string) => view.screenshot({ path: join(SHOTS, `${name}.png`) });
const openMap = async () => {
  await view.locator('[data-testid="tab-plus"]').click();
  await view.getByText('app flows', { exact: true }).first().click();
  await view.locator('[data-testid="flow-map"]').waitFor();
};
const gated = () => view.getByTestId('map-card-sign-in').count();
const say = async (step: string) => console.log(step, '| gate:', await view.getByTestId('map-gate').allInnerTexts(), '| gated cards:', await gated(), '| pictures:', await view.locator('[data-testid="map-screen"] img').count());

try {
  await openMap();
  await view.waitForTimeout(6000);
  await say('gated');
  console.log('chips', await view.locator('[data-testid="map-screen"] .chip').allInnerTexts());
  await shot('1-gated');

  await view.getByTestId('map-card-sign-in').first().click();
  await view.getByTestId('sign-in-dialog').waitFor();
  await shot('2-dialog');

  await view.locator('[data-testid=sign-in-choice][data-browser=chrome]').click();
  await view.getByTestId('sign-in-open-app').waitFor();
  await view.getByTestId('sign-in-open-app').click();
  await view.waitForTimeout(500);
  console.log('opened', opened, 'app is', url);
  await shot('3-not-signed-in');

  await store([{ host: 'localhost', name: SESSION_COOKIE, value: valid }, { host: 'example.com', name: 'bank', value: 'no' }]);
  await view.getByTestId('sign-in-retry').click();
  await view.getByTestId('sign-in-dialog').waitFor({ state: 'detached' });
  await view.waitForTimeout(10_000);
  await say('synced');
  await shot('4-synced');

  valid = 'second';
  await view.getByText('home', { exact: true }).first().click();
  await view.waitForTimeout(1500);
  await view.getByText('app flows', { exact: true }).first().click();
  await view.waitForTimeout(12_000);
  await say('expired');
  await shot('5-expired');
} catch (error) {
  console.log('failed', (error as Error).message.slice(0, 600));
  await shot('failed');
  process.exitCode = 1;
}
await panel.close();
app.close();
process.exit();
