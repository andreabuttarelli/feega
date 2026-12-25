import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { _electron, chromium, type Page } from 'playwright';
import { exercise, fixture, report } from './surface-probe.mts';

const electronPath: string = createRequire(new URL('../../desktop/package.json', import.meta.url))('electron');
const DESKTOP = fileURLToPath(new URL('../../desktop', import.meta.url));
const OUT = process.env.SHOTS_DIR!;
const PORT = process.env.CDP_PORT ?? '9351';
mkdirSync(OUT, { recursive: true });

const fx = fixture();
const userData = realpathSync(mkdtempSync(join(tmpdir(), 'surface-user-')));
writeFileSync(join(userData, 'editor-settings.json'), '{"feegaInspect.layout":"chat"}');
const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, `--remote-debugging-port=${PORT}`, `--user-data-dir=${userData}`, '--use-mock-keychain', fx.project], env: { ...process.env, ...fx.env, FEEGA_NO_UPDATE: '1' } });
const shell = await app.firstWindow();
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1500, 950));
await shell.waitForTimeout(5000);
await shell.evaluate((dir) => (globalThis as any).feega.openDir(dir), fx.project).catch(() => undefined);
const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
const find = async (): Promise<Page | null> => {
  for (const page of browser.contexts().flatMap((context) => context.pages())) {
    if ((await page.locator('[data-testid=ai-input]').count()) > 0) {
      return page;
    }
  }

  return null;
};
let page = await find();
for (let i = 0; i < 90 && !page; i++) {
  await shell.waitForTimeout(1000);
  page = await find();
}
if (!page) {
  console.log('FAIL editor never showed the chat input');
  await app.close();
  process.exit(1);
}
await page.waitForTimeout(1500);
const trigger = page.locator('[data-testid=ai-agent]').first();
if ((await trigger.count()) > 0) {
  await trigger.click().catch(() => undefined);
  await page.waitForTimeout(600);
  console.log('provider menu:', (await page.locator('[role=menu], [role=listbox], [data-testid=ai-agent-menu]').allInnerTexts()).join(' | ').slice(0, 300));
  const open = page.getByText('OpenCode', { exact: false }).first();
  (await open.count()) > 0 && (await open.click().catch(() => undefined));
  await page.waitForTimeout(800);
}
const rows = await exercise(page, async (name) => void (await page!.waitForTimeout(400), await page!.screenshot({ path: join(OUT, `electron-${name}.png`) })));
report('electron', rows);
await app.close();
process.exit(0);
