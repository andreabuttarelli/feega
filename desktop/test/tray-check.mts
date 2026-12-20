import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { _electron } from 'playwright';

const electronPath: string = createRequire(import.meta.url)('electron');

const DESKTOP = fileURLToPath(new URL('..', import.meta.url));
const SHOT = process.env.SHOT ?? join(tmpdir(), 'feega-wake-settings.png');
const SETTLE_MS = 1500;

const project = mkdtempSync(join(tmpdir(), 'tray-project-'));
const userData = mkdtempSync(join(tmpdir(), 'tray-user-'));
writeFileSync(join(project, 'package.json'), JSON.stringify({ name: 'shop', devDependencies: { vite: '^5.0.0' } }));
writeFileSync(join(project, 'index.html'), '<h1>shop</h1>');
mkdirSync(join(project, '.feega', 'proposals'), { recursive: true });
writeFileSync(join(project, '.feega', 'proposals', 'p1.json'), JSON.stringify({ id: 'p1', agent: 'Designer', project: 'shop', route: '/pricing', line: 'Tightened the pricing hero', variant: 'v1', signal: { kind: 'new-commits', fingerprint: 'x' }, state: 'ready', at: '2026-12-20T10:00:00.000Z' }));

const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
const pid = app.process().pid;
console.log('launched pid', pid);

try {
  const window = await app.firstWindow();
  await window.waitForTimeout(SETTLE_MS * 2);
  await window.evaluate((dir) => (globalThis as any).feega.openDir(dir), project);
  await window.waitForTimeout(SETTLE_MS * 3);

  const notified = join(project, '.feega', 'signals', 'notified.json');
  console.log('announced once:', existsSync(notified) ? readFileSync(notified, 'utf8') : 'NOT ANNOUNCED');

  const other = mkdtempSync(join(tmpdir(), 'tray-other-'));
  writeFileSync(join(other, 'package.json'), JSON.stringify({ name: 'blog', devDependencies: { vite: '^5.0.0' } }));
  writeFileSync(join(other, 'index.html'), '<h1>blog</h1>');
  const tabsBefore: { tabs: unknown[] } = await window.evaluate(() => (globalThis as any).feega.state());
  const link = 'feega://proposal?' + new URLSearchParams({ dir: other, id: 'p9' });
  spawn(electronPath, [DESKTOP, '--user-data-dir=' + userData, link], { stdio: 'ignore', env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
  await window.waitForTimeout(SETTLE_MS * 3);
  const tabsAfter: { tabs: unknown[] } = await window.evaluate(() => (globalThis as any).feega.state());
  console.log('tabs before and after the deep link:', tabsBefore.tabs.length, tabsAfter.tabs.length);

  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  const hidden = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().map((w) => ({ visible: w.isVisible(), destroyed: w.isDestroyed() })));
  console.log('after closing the window the process is alive; windows:', JSON.stringify(hidden));

  const opened = app.waitForEvent('window');
  await app.evaluate(({ Menu }) => Menu.getApplicationMenu()!.getMenuItemById('wake-settings')!.click());
  const settings = await opened;
  await settings.waitForLoadState('load');
  await settings.waitForTimeout(SETTLE_MS);

  console.log('budget field', await settings.inputValue('#budget'), 'tokens field', await settings.inputValue('#tokens'));
  await settings.fill('#budget', '5');
  await settings.dispatchEvent('#budget', 'change');
  await settings.fill('#tokens', '90000');
  await settings.dispatchEvent('#tokens', 'change');
  await settings.click('[data-pause="1h"]');
  await settings.waitForTimeout(SETTLE_MS);
  console.log(await settings.textContent('#status'));
  await settings.screenshot({ path: SHOT });
  console.log('screenshot', SHOT);
  console.log('project', project);
} finally {
  await app.evaluate(({ app: electron }) => electron.exit(0)).catch(() => undefined);
}
