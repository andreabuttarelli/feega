import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(DESKTOP + '/package.json')('electron');
const project = process.env.PROJECT!;
const BLOCK_MS = 300;
const BLOCKS = 6;
const WORK = mkdtempSync(join(tmpdir(), 'ps-'));
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

mkdirSync(join(WORK, 'user'), { recursive: true });
writeFileSync(join(WORK, 'user/settings.json'), JSON.stringify({ openDirs: [project], skipped: true, onboarded: true, createdProject: true, inviteDismissed: true }));
mkdirSync(join(WORK, 'home/.config/feega'), { recursive: true });
writeFileSync(join(WORK, 'home/.config/feega/onboarding.json'), JSON.stringify({ seen: 'seen' }));
const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + join(WORK, 'user'), project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_HOME: join(WORK, 'home'), FEEGA_RUNS_DIR: join(WORK, 'r') } });
try {
  await app.firstWindow();
  let page: Page | undefined;
  for (let i = 0; i < 240 && !page; i++) {
    page = app.context().pages().find((one) => isEditorUrl(one.url()));
    page ?? (await sleep(250));
  }
  await page!.locator('[data-testid=design-mode]').click();
  await page!.locator('[data-testid=layers-section] [role=treeitem]').first().waitFor({ timeout: 90_000 });
  await sleep(8000);

  const procs = await app.evaluate(({ webContents }) => webContents.getAllWebContents().flatMap((wc) => wc.mainFrame.framesInSubtree.map((f) => ({ wc: wc.id, url: f.url.slice(0, 60), pid: f.osProcessId }))));
  console.log('frames by process', JSON.stringify(procs));

  const child = page!.frames().find((frame) => frame !== page!.mainFrame() && isEditorUrl(frame.url()));
  console.log('app frame', child?.url());
  console.log('originAgentCluster editor', await page!.evaluate(() => (window as unknown as { originAgentCluster: boolean }).originAgentCluster), 'app', await child!.evaluate(() => (window as unknown as { originAgentCluster: boolean }).originAgentCluster));
  await page!.evaluate(() => {
    const w = window as unknown as { __lag: number[] };
    w.__lag = [];
    let last = performance.now();
    setInterval(() => {
      const now = performance.now();
      w.__lag.push(now - last - 10);
      last = now;
    }, 10);
  });
  await sleep(500);
  for (let i = 0; i < BLOCKS; i++) {
    await child!.evaluate((ms) => { const end = performance.now() + ms; while (performance.now() < end) { /* busy */ } }, BLOCK_MS);
    await sleep(200);
  }
  const lag = (await page!.evaluate(() => (window as unknown as { __lag: number[] }).__lag)) as number[];
  console.log('editor timer lag max ms', Math.round(Math.max(...lag)), 'blocks of', BLOCK_MS);
} finally {
  await app.close().catch(() => undefined);
  rmSync(WORK, { recursive: true, force: true });
}
process.exit(0);
