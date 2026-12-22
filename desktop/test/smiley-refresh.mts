import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(DESKTOP + '/package.json')('electron');
const project = process.env.PROJECT!;
const WORK = mkdtempSync(join(tmpdir(), 'sr-'));
const WATCH_MS = 90_000;
const POLL_MS = 250;
const HERO = join(project, 'src/lib/site/home/HeroTitle.svelte');
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

mkdirSync(join(WORK, 'user'), { recursive: true });
writeFileSync(join(WORK, 'user/settings.json'), JSON.stringify({ openDirs: [project], skipped: true, onboarded: true, createdProject: true, inviteDismissed: true }));
mkdirSync(join(WORK, 'home/.config/feega'), { recursive: true });
writeFileSync(join(WORK, 'home/.config/feega/onboarding.json'), JSON.stringify({ seen: 'seen' }));
const original = readFileSync(HERO, 'utf8');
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
  await page!.locator('[data-testid=page-row]').first().waitFor({ timeout: 90_000 });
  await page!.locator('[data-testid=page-row]').first().click();
  const frames = page!.locator('[data-testid=pages-canvas] [data-testid=canvas-frame]');
  const picturesReady = async () => (await frames.evaluateAll((all) => all.slice(0, 2).filter((f) => f.getAttribute('data-snap') === 'true').length)) >= 2;
  const waitFor = async (what: string, ready: () => Promise<boolean>) => {
    const started = Date.now();
    while (Date.now() - started < WATCH_MS && !(await ready())) {
      await sleep(POLL_MS);
    }
    console.log(what, Date.now() - started, 'ms');
  };
  await waitFor('pictures ready', picturesReady);
  await sleep(1500);
  await page!.screenshot({ path: process.env.SHOT_BEFORE ?? join(WORK, 'before.png') });

  const imageSizes = () => frames.evaluateAll((all) => all.slice(0, 2).map((f) => (f.querySelector('img.shot') as HTMLImageElement | null)?.src.length ?? 0).join(','));
  const before = await imageSizes();
  writeFileSync(HERO, original.replace('design in your codebase.', 'design in your codebase. EDITED'));
  await waitFor('picture refreshed', async () => (await imageSizes()) !== before && (await picturesReady()));
  await sleep(6000);
  await page!.screenshot({ path: process.env.SHOT_AFTER ?? join(WORK, 'after.png') });
} finally {
  writeFileSync(HERO, original);
  await app.close().catch(() => undefined);
  rmSync(WORK, { recursive: true, force: true });
}
process.exit(0);
