import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Frame, type Page } from 'playwright';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const SETTLE_MS = Number(process.env.SETTLE_MS ?? 25000);
const WAKE_WITHIN_MS = 500;
const userData = mkdtempSync(join(tmpdir(), 'br-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));

const failures: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};

const boardDir = join(project, '.feega/boards/states');
const SIZE = { w: 1280, h: 800 };
rmSync(join(project, '.feega/boards'), { recursive: true, force: true });
mkdirSync(boardDir, { recursive: true });
writeFileSync(join(boardDir, 'home.json'), JSON.stringify({ route: '/', device: 'desktop', scroll: { top: 0, inner: [] }, steps: [] }));
writeFileSync(join(boardDir, 'board.json'), JSON.stringify({ title: 'Landing', items: [{ id: 'home', kind: 'view', x: 0, y: 0, w: SIZE.w, h: SIZE.h, author: null, source: 'home.json' }] }));

const isResting = (frame: Frame) =>
  frame.evaluate(() => {
    const id = window.requestAnimationFrame(() => undefined);
    window.cancelAnimationFrame(id);

    return id < 0;
  });


const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_RUNS_DIR: '/tmp/fr' } });
try {
  await app.firstWindow();
  let page: Page | undefined;
  for (let i = 0; i < 120 && !page; i++) {
    page = app.context().pages().find((one) => isEditorUrl(one.url()));
    page ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
  }
  await page!.waitForTimeout(6000);
  await page!.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  await page!.locator('[data-testid=flows-mode]').click();
  await page!.locator('[data-testid=boards-list] >> text=Landing').first().click();
  await page!.locator('[data-testid=board-canvas]').waitFor();
  await page!.locator('[data-testid=board-fit]').click();
  await page!.waitForTimeout(SETTLE_MS);

  const shown = page!.locator('[data-testid=board-canvas] iframe.shown');
  check((await shown.count()) === 1, 'the view is live');
  const frame = (await (await shown.elementHandle())!.contentFrame())!;
  const empty = await page!.locator('[data-testid=board-canvas]').boundingBox();
  const at = (await page!.locator('[data-testid=board-canvas] [data-testid=canvas-open]').first().boundingBox())!;

  await page!.mouse.move(empty!.x + 4, empty!.y + 4);
  await page!.waitForTimeout(WAKE_WITHIN_MS);
  check(await isResting(frame), 'a view nobody touches rests');

  await page!.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
  await page!.waitForTimeout(WAKE_WITHIN_MS);
  check(!(await isResting(frame)), 'a selected view wakes');

  await page!.mouse.move(empty!.x + 4, empty!.y + 4);
  await page!.mouse.click(empty!.x + 4, empty!.y + 4);
  await page!.waitForTimeout(WAKE_WITHIN_MS);
  check(await isResting(frame), 'it rests again once it is let go');
} finally {
  console.log(failures.length ? `FAILED ${failures.length}` : 'ALL OK');
  await app.close().catch(() => undefined);
  rmSync(userData, { recursive: true, force: true });
}
process.exit(failures.length ? 1 : 0);
