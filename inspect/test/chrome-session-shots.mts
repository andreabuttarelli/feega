import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openPanel } from './harness.mts';
import { cookiesDb, FIXTURE_PASSWORD } from './fixtures/chrome-cookies/make.ts';
import { sessionApp, SESSION_COOKIE, SESSION_VALUE } from './fixtures/chrome-cookies/server.ts';

const SHOTS = process.env.SHOTS ?? join(homedir(), 'Documents/feega-media/chrome-session');
const APP_ROOT = fileURLToPath(new URL('./fixtures/chrome-cookies/app', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

const home = mkdtempSync(join(tmpdir(), 'fake-home-'));
const apps = mkdtempSync(join(tmpdir(), 'fake-apps-'));
mkdirSync(join(apps, 'Safari.app'));
const chromeCookies = join(home, 'Library/Application Support/Google/Chrome/Default/Network/Cookies');
mkdirSync(dirname(chromeCookies), { recursive: true });
writeFileSync(chromeCookies, await cookiesDb([{ host: 'localhost', name: SESSION_COOKIE, value: SESSION_VALUE }, { host: 'example.com', name: 'bank', value: 'not-for-this-app' }]));

const app = sessionApp();
await new Promise<void>((r) => app.listen(0, 'localhost', r));
const url = `http://localhost:${(app.address() as { port: number }).port}/`;

const panel = await openPanel(APP_ROOT, undefined, undefined, undefined, { attach: url, signIn: { home, apps, password: async () => FIXTURE_PASSWORD } });
const { page, frame } = panel;

await page.locator('[data-testid=sign-in-dialog]').waitFor();
await page.waitForTimeout(500);
console.log('before:', await frame.locator('h1').textContent());
await page.screenshot({ path: join(SHOTS, '1-first-open-dialog.png') });

await page.locator('[data-testid=sign-in-choice][data-browser=chrome]').click();
await page.locator('[data-testid=sign-in-synced]').waitFor();
await page.waitForTimeout(800);
console.log('after:', await frame.locator('h1').textContent());
await page.locator('[data-testid=sign-in-icon][data-browser=chrome]').click();
await page.locator('[data-testid=sign-in-forget]').waitFor();
await page.screenshot({ path: join(SHOTS, '2-address-bar-popover.png') });

await page.locator('[data-testid=sign-in-forget]').click();
await page.waitForTimeout(300);
await page.keyboard.press('Escape');
await panel.close();
app.close();
