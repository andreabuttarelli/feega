import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type ElectronApplication, type Frame, type Page } from 'playwright';

const Surface = { Canvas: 'canvas', Play: 'play' } as const;

const DESKTOP = fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const surface: string = process.env.SURFACE ?? Surface.Canvas;
const EDITOR_URL = /^http:\/\/(127\.0\.0\.1|localhost):/;
const ROUTE = process.env.ROUTE ?? '';
const CDP_PORT = process.env.CDP_PORT ?? '9461';
const WORK = process.env.WORK_DIR ?? '/private/tmp/fx';
const WATCH_MS = Number(process.env.WATCH_MS ?? 25000);
const EDITOR_MS = 90_000;
const FRAME_MS = 60_000;
const userData = mkdtempSync(join(WORK, 'user-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));

type Seen = { downloads: { url: string; prevented: boolean }[]; permissions: string[]; windows: number; navs: string[]; clipboard: string };

async function hook(app: ElectronApplication) {
  await app.evaluate(({ app: electron, clipboard, session }) => {
    const seen = ((globalThis as any).__fx = { downloads: [], permissions: [], windows: 0, navs: [], clipboard: clipboard.readText() });
    session.defaultSession.on('will-download', (event, item) => {
      seen.downloads.push({ url: item.getURL(), prevented: event.defaultPrevented });
      event.preventDefault();
    });
    if (process.env.DENY_HARDWARE === '1') {
      session.defaultSession.setPermissionRequestHandler((_contents, permission, done) => (seen.permissions.push(permission), done(false)));
      session.defaultSession.setPermissionCheckHandler(() => false);
    }
    electron.on('browser-window-created', () => (seen.windows += 1));
    electron.on('web-contents-created', (_event, contents) => contents.on('will-frame-navigate', (details) => seen.navs.push(details.url)));
  });
}

const seenOf = (app: ElectronApplication): Promise<Seen> => app.evaluate(() => (globalThis as any).__fx);

async function editorPage(app: ElectronApplication): Promise<Page> {
  for (let i = 0; i < EDITOR_MS / 500; i++) {
    const page = app.context().pages().find((one) => EDITOR_URL.test(one.url()));
    if (page) {
      return page;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('no editor page');
}

const previewFrames = (page: Page) => page.frames().filter((frame) => frame !== page.mainFrame() && frame.url().startsWith('http://127.0.0.1'));

async function effectsOf(page: Page): Promise<Record<string, string> | null> {
  for (const frame of previewFrames(page)) {
    const effects = await frame.evaluate(() => (window as any).__effects ?? null).catch(() => null);
    if (effects?.done) {
      return effects;
    }
  }

  return null;
}

const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${userData}`, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_RUNS_DIR: join(WORK, 'runs') } });
const report: Record<string, unknown> = { surface };
const HARD_MS = Number(process.env.HARD_MS ?? 170_000);
setTimeout(async () => {
  console.log('REPORT-PARTIAL', JSON.stringify({ ...report, seen: await seenOf(app).catch(() => null) }));
  await app.close().catch(() => undefined);
  process.exit(2);
}, HARD_MS).unref();
try {
  await app.firstWindow();
  await hook(app);
  console.log('hooked');
  const page = await editorPage(app);
  const dialogs: string[] = [];
  page.on('dialog', (dialog) => (dialogs.push(`${dialog.type()}:${dialog.message()}`), void dialog.dismiss().catch(() => undefined)));
  await page.waitForTimeout(6000);
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=design-mode]').click({ timeout: 5000 });
  for (const part of ROUTE.split('/').filter(Boolean)) {
    await page.locator('[data-testid=pages-canvas]').waitFor({ timeout: FRAME_MS });
    await page.getByText(part, { exact: true }).first().click({ timeout: 10_000 });
    await page.waitForTimeout(800);
  }
  await page.locator('[data-testid=canvas-frame] iframe').first().waitFor({ timeout: FRAME_MS }).catch(async (error) => {
    await page.screenshot({ path: join(WORK, 'no-frame.png') });
    throw error;
  });

  if (surface === Surface.Play) {
    await page.locator('[data-testid=canvas-frame]').first().dblclick();
    await page.waitForTimeout(1500);
    await page.keyboard.press('KeyP');
    await page.locator('[data-testid=play-frame]').waitFor({ timeout: FRAME_MS });
  }

  console.log('frame up');
  const started = Date.now();
  let effects: Record<string, string> | null = null;
  while (Date.now() - started < WATCH_MS && !effects) {
    effects = await effectsOf(page);
    effects ?? (await page.waitForTimeout(500));
  }
  await page.waitForTimeout(3000);

  if (surface === Surface.Play) {
    const play = page.frames().find((frame: Frame) => frame.parentFrame() === page.mainFrame() && frame.url().includes('/index') === false && frame.url().startsWith('http://127.0.0.1') && frame.name() === 'feega-play') ?? previewFrames(page).at(-1)!;
    const before = (await seenOf(app)).downloads.length;
    await play.locator('#dl').click({ timeout: 10_000 }).catch(() => undefined);
    await page.waitForTimeout(3000);
    report.clickDownloads = (await seenOf(app)).downloads.length - before;
  }

  const seen = await seenOf(app);
  Object.assign(report, { effects, dialogs, downloads: seen.downloads, permissions: seen.permissions, windows: seen.windows, schemeNavs: seen.navs.filter((url) => url.startsWith('feega-effect-test:')) });
  await app.evaluate(({ BrowserWindow, clipboard }, text) => {
    (globalThis as any).__fx.clipboardNow = clipboard.readText();
    clipboard.writeText(text);
    BrowserWindow.getAllWindows().slice(1).forEach((window) => window.destroy());
  }, seen.clipboard);
  report.clipboardChanged = ((await seenOf(app)) as Seen & { clipboardNow: string }).clipboardNow !== seen.clipboard;
  console.log('REPORT', JSON.stringify(report));
  assert.ok(true);
} finally {
  await app.close().catch(() => undefined);
}
