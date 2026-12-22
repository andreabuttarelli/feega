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
const run = async (label: string) => {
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
    let liveAtFill = -1;
    let picturesMs: number | string = 'never';
    while (Date.now() - opened < WATCH_MS) {
      const now = await page!.evaluate((count) => {
        const frames = [...document.querySelectorAll('[data-testid=pages-canvas] [data-testid=canvas-frame]')].slice(0, count);

        return { total: frames.length, snaps: frames.filter((f) => f.getAttribute('data-snap') === 'true').length, live: frames.filter((f) => f.getAttribute('data-live') === 'true').length };
      }, DEVICES);
      if (now.total >= DEVICES && now.snaps >= DEVICES) {
        picturesMs = Date.now() - opened;
        liveAtFill = now.live;
        break;
      }
      await sleep(POLL_MS);
    }
    console.log(JSON.stringify({ launch: label, picturesMs, liveWhenPictured: liveAtFill }));
  } finally {
    await app.close().catch(() => undefined);
  }
};
try {
  await run('first');
  await sleep(3000);
  await run('reopened');
} finally {
  rmSync(WORK, { recursive: true, force: true });
}
process.exit(0);
