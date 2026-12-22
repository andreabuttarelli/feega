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
const SAVE_WAIT_MS = 15_000;
const EDIT_FILE = join(project, 'src/routes/+page.svelte');
const MARK = '<div style="padding:40px;font-size:60px">EDITED WHILE CLOSED</div>';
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
    const srcOf = () => page!.evaluate(() => document.querySelector('[data-testid=pages-canvas] [data-testid=canvas-frame] img.shot')?.getAttribute('src') ?? null);
    let first: string | null = null;
    let cachedMs: number | string = 'never';
    while (Date.now() - opened < WATCH_MS) {
      first = await srcOf();
      if (first) {
        cachedMs = Date.now() - opened;
        break;
      }
      await sleep(POLL_MS);
    }
    let replacedMs: number | string = 'never';
    let liveMs: number | string = 'never';
    const liveNow = () => page!.evaluate(() => document.querySelectorAll('[data-testid=pages-canvas] [data-testid=canvas-frame][data-live=true]').length);
    while (label === 'edited' && Date.now() - opened < WATCH_MS) {
      const now = await srcOf();
      liveMs === 'never' && (await liveNow()) > 0 && (liveMs = Date.now() - opened);
      if (now && now !== first) {
        replacedMs = Date.now() - opened;
        break;
      }
      await sleep(POLL_MS);
    }
    label === 'first' && (await sleep(SAVE_WAIT_MS));
    console.log(JSON.stringify({ launch: label, cachedMs, liveMs, replacedMs }));
    if (label === 'edited' && (cachedMs === 'never' || replacedMs === 'never')) {
      process.exitCode = 1;
    }
  } finally {
    await app.close().catch(() => undefined);
  }
};
try {
  await run('first');
  writeFileSync(EDIT_FILE, readFileSync(EDIT_FILE, 'utf8') + '\n' + MARK);
  await sleep(3000);
  await run('edited');
} finally {
  rmSync(WORK, { recursive: true, force: true });
}
process.exit(0);
