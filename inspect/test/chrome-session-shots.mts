import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPanel } from './harness.mts';
import { Browser } from '../src/messages.ts';
import { browserIcons } from '../src/host/chrome-session/browser-icons.ts';
import { runTool } from '../src/host/chrome-session/keychain.ts';
import { binaryCookies } from './fixtures/chrome-cookies/safari.ts';
import { safariFile } from '../src/host/chrome-session/browsers.ts';
import { cookiesDb, FIXTURE_PASSWORD } from './fixtures/chrome-cookies/make.ts';
import { firefoxFiles } from './fixtures/chrome-cookies/firefox.ts';
import { loginApp, SESSION_COOKIE, SESSION_VALUE } from './fixtures/chrome-cookies/server.ts';

const SHOTS = process.env.SHOTS ?? join(homedir(), 'Documents/feega-media/chrome-session');
const APP_ROOT = fileURLToPath(new URL('./fixtures/chrome-cookies/app', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

const home = mkdtempSync(join(tmpdir(), 'fake-home-'));
const apps = mkdtempSync(join(tmpdir(), 'fake-apps-'));
['Safari', 'Google Chrome', 'Firefox', 'Brave Browser', 'Arc', 'Opera'].forEach((name) => mkdirSync(join(apps, `${name}.app`)));

function put(path: string, bytes: Uint8Array) {
  const file = join(home, 'Library', path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, bytes);
}

const session = [{ host: 'localhost', name: SESSION_COOKIE, value: SESSION_VALUE }, { host: 'example.com', name: 'bank', value: 'not-for-this-app' }];
const safari = safariFile(home);
mkdirSync(dirname(safari), { recursive: true });
writeFileSync(safari, binaryCookies([[]]));
const ICON_DIRS = ['/Applications', '/System/Volumes/Preboot/Cryptexes/App/System/Applications'];
const iconCache = mkdtempSync(join(tmpdir(), 'icon-cache-'));

put('Application Support/Google/Chrome/Default/Network/Cookies', await cookiesDb(session));
put('Application Support/BraveSoftware/Brave-Browser/Default/Cookies', await cookiesDb([]));
put('Application Support/Arc/User Data/Default/Cookies', await cookiesDb([]));
put('Application Support/com.operasoftware.Opera/Cookies', await cookiesDb([]));
put('Application Support/Firefox/profiles.ini', Buffer.from('[Install1]\nDefault=Profiles/a.default-release\n'));
put('Application Support/Firefox/Profiles/a.default-release/cookies.sqlite', firefoxFiles([]).db);

const app = loginApp();
await new Promise<void>((r) => app.listen(0, 'localhost', r));
const url = `http://localhost:${(app.address() as { port: number }).port}/`;

const panel = await openPanel(APP_ROOT, undefined, undefined, undefined, { attach: url, signIn: { home, appDirs: [apps], defaultBrowser: async () => Browser.Firefox, password: async () => FIXTURE_PASSWORD, icons: (browsers) => browserIcons(browsers, { appDirs: ICON_DIRS, cacheDir: iconCache, run: runTool }) } });
const { page, frame } = panel;

await page.locator('[data-testid=sign-in-dialog]').waitFor();
await page.waitForTimeout(600);
console.log('preview shows:', await frame.locator('h1').textContent());
console.log('dialog heading:', await page.locator('[data-testid=sign-in-heading]').textContent());
console.log('dialog browsers:', await page.locator('[data-testid=sign-in-choice]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.browser)));
await page.screenshot({ path: join(SHOTS, '5-dialog-real-icons.png') });

await page.locator('[data-testid=sign-in-choice][data-browser=chrome]').click();
await page.locator('[data-testid=sign-in-synced]').waitFor();
await page.waitForTimeout(800);
console.log('after sync:', await frame.locator('h1').textContent());
await page.locator('[data-testid=sign-in-more]').click();
await page.locator('[data-testid=sign-in-other]').first().waitFor();
await page.screenshot({ path: join(SHOTS, '6-popover-real-icons.png') });

await page.keyboard.press('Escape');
await panel.close();
app.close();
