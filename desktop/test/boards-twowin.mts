import { spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, chromium, type Page } from 'playwright';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const CLI = join(DESKTOP, '..', 'npx/dist/cli.cjs');
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const SHOTS = process.env.SHOTS_DIR!;
const SYNC_MS = 2500;
const SETTLE_MS = 4000;
const ITEM_W = 240;
mkdirSync(SHOTS, { recursive: true });

const dir = join(project, '.feega/boards/plan');
mkdirSync(dir, { recursive: true });
const items = Array.from({ length: 8 }, (_, i) => {
  const id = `t${i}`;
  writeFileSync(join(dir, `${id}.txt`), `Note ${i}`);

  return { id, kind: 'text', x: (i % 4) * 300 - 600, y: Math.floor(i / 4) * 200 - 150, w: ITEM_W, h: 100, author: null, source: `${id}.txt` };
});
writeFileSync(join(dir, 'board.json'), JSON.stringify({ title: 'Plan', items }));

const failures: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};
const disk = (id: string) => (JSON.parse(readFileSync(join(dir, 'board.json'), 'utf8')) as { items: { id: string; x: number; y: number }[] }).items.find((one) => one.id === id)!;

const userData = mkdtempSync(join(tmpdir(), 'bj4-twowin-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));
const env = { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' };
const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env });
let cli: ChildProcess | null = null;
const browser = await chromium.launch();

async function openBoard(p: Page) {
  await p.waitForTimeout(5000);
  await p.getByText('skip', { exact: true }).click({ timeout: 2000 }).catch(() => undefined);
  await p.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  await p.locator('[data-testid=flows-mode]').click();
  await p.locator('[data-testid=board-row]').first().click();
  await p.locator('[data-testid=board-item]').first().waitFor();
  await p.locator('[data-testid=board-fit]').click();
  await p.waitForTimeout(800);
}

const canvasOf = async (p: Page, id: string) => {
  const a = (await p.locator(`[data-testid=board-item][data-item=${id}]`).boundingBox())!;
  const b = (await p.locator('[data-testid=board-item][data-item=t1]').boundingBox())!;
  const scale = a.width / ITEM_W;

  return { dx: Math.round((a.x - b.x) / scale), dy: Math.round((a.y - b.y) / scale) };
};

async function drag(p: Page, id: string, by: { x: number; y: number }) {
  await p.bringToFront();
  const box = (await p.locator(`[data-testid=board-item][data-item=${id}]`).boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx + by.x / 2, cy + by.y / 2, { steps: 8 });
  await p.mouse.move(cx + by.x, cy + by.y, { steps: 8 });
  await p.mouse.up();
}

try {
  await app.firstWindow();
  let desktop: Page | undefined;
  for (let i = 0; i < 120 && !desktop; i++) {
    desktop = app.context().pages().find((one) => isEditorUrl(one.url()));
    desktop ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
  }
  const A = desktop!;
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.focus());
  console.log('desktop editor', A.url());

  cli = spawn('node', [CLI, project, '--no-open', '--port', '5611', '--yes'], { env, stdio: ['ignore', 'pipe', 'pipe'], detached: false });
  const cliUrl = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('npx feega did not print ready')), 90_000);
    cli!.stdout!.on('data', (chunk) => {
      const found = String(chunk).match(/editor ready on (\S+)/);
      found && (clearTimeout(timer), resolve(found[1]));
    });
  });
  console.log('npx feega editor', cliUrl);

  const ctxB = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const B = await ctxB.newPage();
  await B.goto(cliUrl);
  const ctxC = await browser.newContext({ viewport: { width: 1200, height: 800 } });
  const C = await ctxC.newPage();
  await C.goto(A.url());

  await openBoard(A);
  await openBoard(B);
  await openBoard(C);
  const names = { A: 'desktop window', B: 'browser tab on npx feega', C: 'browser tab on the desktop editor' };
  const pages = { A, B, C };
  const shot = async (label: string) => {
    for (const [k, p] of Object.entries(pages)) {
      await p.screenshot({ path: join(SHOTS, `twowin-${label}-${k}.png`) });
    }
  };
  await shot('0-start');

  const start = await canvasOf(A, 't0');
  for (const [k, p] of Object.entries(pages)) {
    const at = await canvasOf(p, 't0');
    check(at.dx === start.dx && at.dy === start.dy, `${names[k as keyof typeof names]} shows t0 where the desktop does at the start (${at.dx},${at.dy})`);
  }

  await drag(A, 't0', { x: 120, y: 160 });
  await A.waitForTimeout(SYNC_MS);
  const movedA = await canvasOf(A, 't0');
  check(movedA.dx !== start.dx || movedA.dy !== start.dy, 'the desktop window moved t0');
  for (const k of ['B', 'C'] as const) {
    const at = await canvasOf(pages[k], 't0');
    check(Math.abs(at.dx - movedA.dx) <= 2 && Math.abs(at.dy - movedA.dy) <= 2, `move in the desktop shows in the ${names[k]} within ${SYNC_MS} ms (${at.dx},${at.dy} vs ${movedA.dx},${movedA.dy})`);
  }
  await shot('1-after-A-move');

  const t0Disk = disk('t0');
  await drag(B, 't2', { x: -140, y: 150 });
  await B.waitForTimeout(SYNC_MS);
  const movedB = await canvasOf(B, 't2');
  for (const k of ['A', 'C'] as const) {
    const at = await canvasOf(pages[k], 't2');
    check(Math.abs(at.dx - movedB.dx) <= 2 && Math.abs(at.dy - movedB.dy) <= 2, `move in the npx tab shows in the ${names[k]} within ${SYNC_MS} ms (${at.dx},${at.dy} vs ${movedB.dx},${movedB.dy})`);
  }
  await shot('2-after-B-move');

  await A.waitForTimeout(SETTLE_MS);
  const t0After = disk('t0');
  check(t0After.x === t0Disk.x && t0After.y === t0Disk.y, 'nothing went back in time on disk for t0');
  for (const [k, p] of Object.entries(pages)) {
    const t0 = await canvasOf(p, 't0');
    const t2 = await canvasOf(p, 't2');
    const ref0 = await canvasOf(A, 't0');
    const ref2 = await canvasOf(A, 't2');
    check(Math.abs(t0.dx - ref0.dx) <= 2 && Math.abs(t2.dx - ref2.dx) <= 2 && Math.abs(t2.dy - ref2.dy) <= 2, `${names[k as keyof typeof names]} holds both moves after ${SETTLE_MS} ms`);
  }
  await shot('3-settled');
} finally {
  await browser.close().catch(() => undefined);
  cli?.kill();
  const pid = app.process().pid;
  await app.close().catch(() => undefined);
  console.log('closed', pid);
}
console.log(failures.length ? `FAILED: ${failures.join(' | ')}` : 'ALL OK');
process.exit(failures.length ? 1 : 0);
