import { mkdirSync, readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(DESKTOP + '/package.json')('electron');
const project = process.env.PROJECT!;
const WORK = mkdtempSync(join(tmpdir(), 'df-'));
const WATCH_MS = 90_000;
const POLL_MS = 100;
const DEVICES = 2;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

mkdirSync(join(WORK, 'user'), { recursive: true });
writeFileSync(join(WORK, 'user/settings.json'), JSON.stringify({ openDirs: [project], skipped: true, onboarded: true, createdProject: true, inviteDismissed: true }));
mkdirSync(join(WORK, 'home/.config/feega'), { recursive: true });
writeFileSync(join(WORK, 'home/.config/feega/onboarding.json'), JSON.stringify({ seen: 'seen' }));
const app = await _electron.launch({
  executablePath: electronPath,
  args: [DESKTOP, '--user-data-dir=' + join(WORK, 'user'), project],
  env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_HOME: join(WORK, 'home'), FEEGA_RUNS_DIR: join(WORK, 'r') }
});
try {
  let page: Page | undefined;
  for (let i = 0; i < 240 && !page; i++) {
    page = app.context().pages().find((one) => /^http:\/\/127\.0\.0\.1/.test(one.url()));
    page ?? (await sleep(250));
  }
  await page!.locator('[data-testid=design-mode]').click();
  const opened = Date.now();
  const firstSeconds = { shown: 0, filled: 0 };
  const states = () =>
    page!.evaluate((count) => {
      const frames = [...document.querySelectorAll('[data-testid=pages-canvas] [data-testid=canvas-frame]')].slice(0, count);

      return { total: frames.length, filled: frames.filter((f) => f.getAttribute('data-live') === 'true' || f.getAttribute('data-snap') === 'true').length, snaps: frames.filter((f) => f.getAttribute('data-snap') === 'true').length };
    }, DEVICES);
  let picturesMs: number | string = 'never';
  while (Date.now() - opened < WATCH_MS) {
    const now = await states();
    const at = Date.now() - opened;
    if (now.total >= DEVICES && !firstSeconds.shown) {
      firstSeconds.shown = at;
    }
    if (now.total >= DEVICES && now.filled >= DEVICES && !firstSeconds.filled) {
      firstSeconds.filled = at;
    }
    if (now.total >= DEVICES && now.snaps >= DEVICES) {
      picturesMs = at;
      break;
    }
    await sleep(POLL_MS);
  }
  console.log(JSON.stringify({ boxesShownMs: firstSeconds.shown, filledMs: firstSeconds.filled || 'never', picturesMs }));
if (process.env.EDIT) {
    const file = process.env.EDIT;
    const marker = 'MARK' + Date.now();
    const original = readFileSync(file, 'utf8');
    const showing = async () => {
      const boxes = await page!.locator('[data-testid=pages-canvas] [data-testid=canvas-frame]').all();
      let count = 0;
      for (const box of boxes.slice(0, DEVICES)) {
        const handle = await box.locator('iframe.shown').first().elementHandle({ timeout: 50 }).catch(() => null);
        const inner = handle ? await handle.contentFrame() : null;
        count += inner && (await inner.evaluate((m) => document.body?.innerText.includes(m) ?? false, marker).catch(() => false)) ? 1 : 0;
      }

      return count;
    };
    const started = Date.now();
    writeFileSync(file, original.replace('design in your codebase.', 'design in your codebase. ' + marker));
    let shownMs: number | string = 'never';
    while (Date.now() - started < 30_000 && shownMs === 'never') {
      (await showing()) >= DEVICES && (shownMs = Date.now() - started);
      await sleep(POLL_MS);
    }
    console.log(JSON.stringify({ editToEveryVisibleDeviceMs: shownMs }));
    process.env.SHOT && (await page!.screenshot({ path: process.env.SHOT }));
    writeFileSync(file, original);
  }
} finally {
  await app.close().catch(() => undefined);
  rmSync(WORK, { recursive: true, force: true });
}
process.exit(0);
