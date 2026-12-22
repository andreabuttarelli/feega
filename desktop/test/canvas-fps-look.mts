import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const userData = mkdtempSync(join(tmpdir(), 'fps-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));
const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, `--user-data-dir=${userData}`, `--remote-debugging-port=9732`, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_RUNS_DIR: '/tmp/fr' } });
await app.firstWindow();
let page: Page | undefined;
for (let i = 0; i < 600 && !page; i++) {
  page = app.context().pages().find((one) => one.url().startsWith('http://127.0.0.1'));
  page ?? (await new Promise((done) => setTimeout(done, 500)));
}
page!.setDefaultTimeout(240_000);
await page!.waitForTimeout(8000);
await page!.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
await page!.locator('[data-testid=design-mode]').click();
for (const wait of [10_000, 20_000]) {
  await page!.waitForTimeout(wait);
  const info = await page!.evaluate(() => ({ testids: [...new Set([...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')))].slice(0, 60), iframes: [...document.querySelectorAll('iframe')].map((f) => `${f.className}|${f.closest('[data-testid]')?.getAttribute('data-testid')}|${f.getAttribute('src')?.slice(0, 50)}`), frames: [...document.querySelectorAll('[data-testid=canvas-frame]')].map((f) => (f as HTMLElement).dataset.key + ':' + (f as HTMLElement).style.width + 'x' + (f as HTMLElement).style.height + ':live=' + (f as HTMLElement).dataset.live) }));
  console.log(wait, JSON.stringify(info));
}
await page!.screenshot({ path: process.env.SHOT ?? '/tmp/fps-look.png' });
await app.close();
