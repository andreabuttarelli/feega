import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';
import { frameSource } from '../../packages/boards/src/frame';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-videos/boards');
const FRAMES = 8;
const NATIVE = 12;
mkdirSync(SHOTS, { recursive: true });

const dir = join(project, '.feega/boards/mixed');
mkdirSync(dir, { recursive: true });
const items: object[] = [];
for (let i = 0; i < FRAMES; i++) {
  const id = `frame${i}x`;
  writeFileSync(join(dir, `${id}.tsx`), frameSource({ w: 1080, h: 1350 }));
  items.push({ id, kind: 'frame', x: (i % 4) * 1200, y: Math.floor(i / 4) * 1500, w: 1080, h: 1350, author: null, source: `${id}.tsx` });
}
for (let i = 0; i < NATIVE; i++) {
  const id = `text-n${i}`;
  writeFileSync(join(dir, `${id}.txt`), `Note ${i}`);
  items.push({ id, kind: 'text', x: i * 300, y: -200, w: 280, h: 60, author: null, source: `${id}.txt` });
}
writeFileSync(join(dir, 'board.json'), JSON.stringify({ title: 'Mixed', items }));

const userData = mkdtempSync(join(tmpdir(), 'boards-perf-user-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));
const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
console.log('pid', app.process().pid);
try {
  await app.firstWindow();
  let page: Page | undefined;
  for (let i = 0; i < 120 && !page; i++) {
    page = app.context().pages().find((one) => isEditorUrl(one.url()));
    page ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
  }
  page!.on('pageerror', (e) => console.log('pageerror', e.message));
  page!.on('console', (m) => m.type() === 'error' && console.log('console', m.text().slice(0, 300)));
  await page!.waitForTimeout(6000);
  await page!.getByText('skip', { exact: true }).click({ timeout: 2000 }).catch(() => undefined);
  await page!.locator('[data-testid=flows-mode]').click();
  await page!.locator('[data-testid=boards-list]').waitFor();
  const WHOLE_TREE = `(() => { const rows = document.querySelectorAll('[data-testid=board-items] [role=treeitem]'); const open = document.querySelectorAll('[data-testid=board-items] [role=treeitem][aria-expanded]'); return rows.length >= ${FRAMES + NATIVE} && open.length >= ${FRAMES} && document.querySelectorAll('[data-testid=layer-state]').length === 0; })()`;
  await page!.evaluate(`(() => { window.__frames = []; window.__run = true; const tick = (t) => { window.__frames.push(t); window.__run && requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`);
  const t0 = Date.now();
  await page!.locator('[data-testid=board-row]').first().click();
  const box0 = (await page!.locator('[data-testid=board-canvas]').boundingBox())!;
  await page!.mouse.move(box0.x + box0.width / 2, box0.y + box0.height / 2);
  let whole = 0;
  while (!whole && Date.now() - t0 < 60000) {
    await page!.mouse.wheel(0, 40);
    (await page!.evaluate(WHOLE_TREE)) ? (whole = Date.now() - t0) : await page!.waitForTimeout(10);
  }
  const during = await page!.evaluate(`(() => { window.__run = false; const f = window.__frames; const span = (f[f.length - 1] - f[0]) / 1000; return { frames: f.length, seconds: span, fps: f.length / span }; })()`);
  console.log('whole tree ready ms', whole, 'items', FRAMES + NATIVE);
  console.log('fps while the tree loads', JSON.stringify(during));
  await page!.screenshot({ path: join(SHOTS, 'tree-20-items.png') });
  await page!.locator('[data-testid=board-fit]').click();
  await page!.waitForTimeout(3000);
  const box = (await page!.locator('[data-testid=board-canvas]').boundingBox())!;
  await page!.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page!.evaluate(`(() => { window.__frames = []; window.__run = true; const tick = (t) => { window.__frames.push(t); window.__run && requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`);
  for (let i = 0; i < 40; i++) {
    await page!.mouse.wheel(i % 2 ? 80 : -80, 0);
    await page!.waitForTimeout(25);
  }
  const fps = await page!.evaluate(`(() => { window.__run = false; const f = window.__frames; const span = (f[f.length - 1] - f[0]) / 1000; return { frames: f.length, seconds: span, fps: f.length / span }; })()`);
  console.log('pan fps', JSON.stringify(fps));
  console.log('live frames', await page!.locator('[data-testid=canvas-frame][data-live=true]').count(), 'of', await page!.locator('[data-testid=canvas-frame]').count());
  await page!.screenshot({ path: join(SHOTS, 'mixed-board-20-items.png') });
} finally {
  await app.close().catch(() => undefined);
}
