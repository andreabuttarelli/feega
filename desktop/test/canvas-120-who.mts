import { _electron, type Page } from 'playwright';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PROJECT = resolve(process.env.PROJECT!);
const HOME = mkdtempSync(join(tmpdir(), 'c120w-home-'));
const userData = mkdtempSync(join(tmpdir(), 'c120w-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [PROJECT], skipped: true, onboarded: true, createdProject: true, inviteDismissed: true }));
mkdirSync(join(HOME, '.config/feega'), { recursive: true });
writeFileSync(join(HOME, '.config/feega/onboarding.json'), JSON.stringify({ seen: 'seen' }));
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));
const app = await _electron.launch({ executablePath: createRequire(import.meta.url)('electron') as string, args: [fileURLToPath(new URL('..', import.meta.url)), `--user-data-dir=${userData}`, PROJECT], env: { ...process.env, FEEGA_HOME: HOME, FEEGA_RUNS_DIR: '/tmp/c120r' } as Record<string, string> });
try {
  await app.firstWindow();
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((one) => one.setBounds({ x: 0, y: 0, width: 2560, height: 1440 })));
  let page: Page | undefined;
  while (!page) {
    page = app.context().pages().find((one) => one.url().startsWith('http://127.0.0.1'));
    page ?? (await sleep(300));
  }
  await page.locator('[data-testid=design-mode]').click({ timeout: 60_000 });
  await page.locator('[data-testid=pages-canvas] iframe.shown').first().waitFor({ timeout: 120_000 });
  await sleep(20_000);
  const spy = () => {
    const w = window as any;
    w.__heard = {};
    addEventListener('message', (e) => {
      const type = String(e.data?.type);
      w.__heard[type] = (w.__heard[type] ?? 0) + 1;
      type === 'feega:inspect' && (((w.__asks ??= {})[JSON.stringify({ ...e.data, id: 0 })] = (w.__asks[JSON.stringify({ ...e.data, id: 0 })] ?? 0) + 1)); type === 'feega:track' && (w.__slots ??= new Set()).add(e.data.slot);
    }, true);
    const native = requestAnimationFrame;
    w.__raf = 0;
    w.requestAnimationFrame = (run: FrameRequestCallback) => ((w.__raf += 1), native(run));
  };
  for (const frame of page.frames()) {
    await frame.evaluate(spy).catch(() => undefined);
  }
  const cdp = await page.context().newCDPSession(page);
  for (let i = 0; i < 240; i++) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 1200, y: 700, deltaX: 0, deltaY: 20 * Math.sin(i / 20), modifiers: 0 });
    await sleep(8);
  }
  for (const frame of page.frames()) {
    const info = await frame.evaluate(() => ({ heard: (window as any).__heard, raf: (window as any).__raf, asks: Object.entries((window as any).__asks ?? {}).sort((a: any, b: any) => b[1] - a[1]).slice(0, 12), distinct: Object.keys((window as any).__asks ?? {}).length, w: innerWidth, h: innerHeight, slots: document.querySelectorAll('[data-feega-source]').length })).catch(() => null);
    const host = await frame.frameElement().then((el) => el.evaluate((node) => `${node.className}|${node.closest('[data-testid]')?.getAttribute('data-testid')}|${node.closest('[data-key]')?.getAttribute('data-key')}|${(node as HTMLElement).dataset.testid ?? ''}`)).catch(() => 'top');
    console.log(frame.url().slice(-70), '<-', frame.parentFrame()?.url().slice(-30) ?? '-', host, JSON.stringify(info));
  }
} finally {
  await app.close().catch(() => undefined);
  rmSync(userData, { recursive: true, force: true });
  rmSync(HOME, { recursive: true, force: true });
}
process.exit(0);
