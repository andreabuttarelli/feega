import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SITE_PORT = 5281;
const TARGET_PORT = 5282;
const STUDIO_PORT = 5283;
const STUDIO = `http://127.0.0.1:${STUDIO_PORT}`;
const API = `http://127.0.0.1:${TARGET_PORT}`;
const SITE_ORIGIN = `http://localhost:${SITE_PORT}`;
const SLUG = `localhost:${SITE_PORT}`;
const SHOTS = join(process.env.HOME, 'Documents/feega-media/i18n');
const FIXTURE = fileURLToPath(new URL('../../inspect/test/fixtures/next-intl-app', import.meta.url));
const TOOL = fileURLToPath(new URL('../dist-tools/local-target.mjs', import.meta.url));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(SHOTS, { recursive: true });
const failures = [];
const check = (name, ok) => {
  console.log(ok ? 'PASS' : 'FAIL', name);
  if (!ok) failures.push(name);
};

const repo = mkdtempSync(join(tmpdir(), 'i18n-repo-'));
cpSync(FIXTURE, repo, { recursive: true, filter: (path) => !/node_modules|\.next/.test(path) });
writeFileSync(join(repo, 'i18n/routing.ts'), "import { defineRouting } from 'next-intl/routing';\n\nexport const routing = defineRouting({ locales: ['en', 'it'], defaultLocale: 'en', localePrefix: 'as-needed' });\n");
const itFile = join(repo, 'messages/it.json');
writeFileSync(itFile, readFileSync(itFile, 'utf8').replace('"pricing": "Prezzi"', '"pricing": "Pricing"'));

const messages = (locale) => JSON.parse(readFileSync(join(repo, `messages/${locale}.json`), 'utf8'));
const html = (locale, lang) => {
  const m = messages(locale);
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>Site</title></head><body style="font-family:system-ui;padding:48px"><main><h1>${m.Hero.title}</h1><p>${m.Hero.lead}</p><button>${m.Hero.cta}</button><footer><p>${m.Footer.greeting.replace('{name}', 'Anna')}</p><a href="#p">${m.Footer.pricing}</a></footer></main><script src="${STUDIO}/feega-site.js" defer></script></body></html>`;
};
const siteDir = mkdtempSync(join(tmpdir(), 'i18n-site-'));
mkdirSync(join(siteDir, 'it'));
writeFileSync(join(siteDir, 'index.html'), html('en', 'en'));
writeFileSync(join(siteDir, 'it/index.html'), html('it', 'it'));

const env = { ...process.env, FEEGA_STUDIO_ALLOW_PRIVATE_SITES: '1', FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', LOCAL_TARGET_REPO_DIR: repo, GH_TOKEN: 'x' };
const server = spawn('python3', ['-m', 'http.server', String(SITE_PORT), '--bind', '127.0.0.1', '--directory', siteDir], { stdio: 'ignore' });
const target = spawn('node', [TOOL, `--port=${TARGET_PORT}`, '--as=bea@client.test'], { stdio: 'inherit', env });
const studioServer = spawn('npx', ['vite', 'dev', '--port', String(STUDIO_PORT), '--host', '127.0.0.1', '--strictPort'], { cwd: fileURLToPath(new URL('../../', import.meta.url)), stdio: 'ignore', env: { ...env, PUBLIC_API_BASE: API, PUBLIC_SUPABASE_URL: API, PUBLIC_SUPABASE_ANON_KEY: 'anon' } });
for (let tries = 0; tries < 90; tries += 1) {
  if (await fetch(`${STUDIO}/feega-site.js`).then((r) => r.ok, () => false)) break;
  await wait(1000);
}

async function signInAs(ctx, email) {
  const session = await (await fetch(`${API}/__test/session?as=${email}`)).json();
  const value = `base64-${Buffer.from(JSON.stringify({ access_token: session.access_token, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: session.user })).toString('base64url')}`;
  await ctx.addCookies([{ name: 'sb-127-auth-token', value, domain: '127.0.0.1', path: '/' }]);
  return session.access_token;
}
const api = async (token, method, path, body) => (await fetch(`${API}${path}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) })).json();

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 1500, height: 900 } });
  const ada = await signInAs(ctx, 'ada@agency.test');
  await fetch(`${API}/__test/github`, { method: 'POST', body: JSON.stringify({ login: true }) });
  await api(ada, 'PUT', '/api/v1/site-edit/sites', { origin: SITE_ORIGIN, repo: 'feega/i18n-sandbox', branch: 'main' });
  const studio = await ctx.newPage();
  await studio.addInitScript(() => window.addEventListener('unhandledrejection', (e) => console.log('UNHANDLED', String((e.reason && e.reason.stack) || e.reason))));
  studio.on('console', (m) =>  console.log('console', m.type(), m.text().slice(0, 300)));
  studio.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 300)));
  await studio.goto(`${STUDIO}/studio/${SLUG}`);
  await studio.waitForSelector('[data-testid="preview-frame"]', { timeout: 60000 });
  const frame = studio.frameLocator('[data-testid="preview-frame"]');
  await frame.locator('[data-feega]').first().waitFor({ state: 'attached', timeout: 60000 });
  await studio.waitForSelector('[data-testid="locale-select"]', { timeout: 20000 }).catch(async (e) => { await studio.screenshot({ path: join(SHOTS, 'studio-debug.png') }); throw e; });
  await studio.waitForTimeout(800);
  await studio.screenshot({ path: join(SHOTS, 'studio-01-english.png') });
  check('the switcher lists the locales from the message files', (await studio.locator('[data-testid="locale-select"] option').allInnerTexts()).join('|') === 'English (en)|Italian (it)');

  await studio.locator('[data-testid="locale-select"]').selectOption('it');
  await frame.locator('h1').filter({ hasText: 'Pianifica il lancio' }).waitFor({ timeout: 20000 });
  await frame.locator('[data-feega]').first().waitFor({ state: 'attached', timeout: 20000 });
  await studio.waitForTimeout(1200);
  await studio.screenshot({ path: join(SHOTS, 'studio-02-italian.png') });
  check('switching moves the preview to the Italian page', (await frame.locator('h1').first().textContent()).includes('Pianifica'));
  const fieldWith = async (value) => {
    const all = studio.locator('[data-field-at]');
    for (let i = 0; i < (await all.count()); i += 1) {
      if ((await all.nth(i).locator('> input.input, > textarea').first().inputValue().catch(() => '')) === value) return all.nth(i);
    }
    throw new Error(`no field with ${value}`);
  };
  const pricing = await fieldWith('Pricing');
  check('"Pricing" is editable in Italian although en.json has the same text', (await pricing.locator('> input.input').isEnabled()) && (await pricing.locator('[data-testid="field-locale"]').textContent()) === 'it');

  await pricing.locator('summary').click();
  await studio.screenshot({ path: join(SHOTS, 'studio-03-other-languages.png') });
  const sibling = pricing.locator('[data-testid="sibling-input"][data-locale="en"]');
  check('the English value of the same key is shown', (await sibling.inputValue()) === 'Pricing');
  await sibling.fill('Plans');
  await sibling.blur();
  await pricing.locator('> input.input').fill('Prezzi');
  await pricing.locator('> input.input').blur();

  const greeting = studio.locator('[data-testid="template-input"]').first();
  check('the greeting shows {name} as a locked chip', (await greeting.locator('[data-testid="template-token"]').innerText()) === '{name}');
  const texts = greeting.locator('[data-testid="template-text"]');
  await texts.last().fill(', ben tornato su Feega');
  await texts.last().blur();
  await studio.waitForTimeout(1200);
  await studio.screenshot({ path: join(SHOTS, 'studio-04-edits.png') });

  await studio.click('[data-testid="publish"]');
  await studio.waitForSelector('[data-testid="send-message"]', { timeout: 30000 });
  await studio.screenshot({ path: join(SHOTS, 'studio-05-published.png') });
  const files = await (await fetch(`${API}/__test/files`)).json();
  const it = JSON.parse(files['messages/it.json']);
  const en = JSON.parse(files['messages/en.json']);
  check('Italian pricing written to it.json', it.Footer.pricing === 'Prezzi');
  check('English sibling written to en.json', en.Footer.pricing === 'Plans');
  check('the template kept its token', it.Footer.greeting === 'Ciao {name}, ben tornato su Feega');
  check('other keys untouched', it.Hero.title === 'Pianifica il lancio' && en.Hero.title === 'Plan your launch');
  console.log('it.json after:', files['messages/it.json']);
} finally {
  await browser.close();
  server.kill();
  target.kill();
  studioServer.kill();
}
console.log(failures.length ? `FAILED: ${failures.join('; ')}` : 'ALL PASSED');
process.exit(failures.length ? 1 : 0);
