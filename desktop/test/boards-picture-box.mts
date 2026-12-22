import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { _electron, type ElectronApplication, type Page } from 'playwright';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const SHOTS = process.env.SHOTS_DIR!;
const PREFIX = process.env.SHOT_PREFIX ?? 'after';
const LANDING = process.env.LANDING_DIR!;
const MAX_DIFF_PX = 1;
const ZOOM_TARGETS = [25, 100, 400];
mkdirSync(SHOTS, { recursive: true });

const crc = (bytes: Buffer): number => {
  let c = ~0;
  for (const byte of bytes) {
    c ^= byte;
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }

  return ~c >>> 0;
};
const chunk = (type: string, body: Buffer): Buffer => {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(body.length);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc(Buffer.concat([Buffer.from(type), body])));

  return Buffer.concat([head, Buffer.from(type), body, tail]);
};
const png = (w: number, h: number, rgb: [number, number, number]): Buffer => {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const row = Buffer.alloc(1 + w * 3);
  for (let x = 0; x < w; x++) {
    row[1 + x * 3] = rgb[0] * (0.4 + 0.6 * (x / w));
    row[2 + x * 3] = rgb[1];
    row[3 + x * 3] = rgb[2];
  }
  const raw = Buffer.concat(Array.from({ length: h }, () => row));

  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
};

const work = mkdtempSync(join(tmpdir(), 'picbox-'));
const project = join(work, 'landing');
cpSync(LANDING, project, { recursive: true, filter: (from) => !from.includes('node_modules') && !from.includes('.svelte-kit') });
const dir = join(project, '.feega/boards/box');
mkdirSync(dir, { recursive: true });
const pictures = [
  ['wide', 1600, 400, [230, 90, 40], 0, 0, 480, 120],
  ['tall', 400, 1000, [40, 140, 230], 560, 0, 192, 480],
  ['square', 800, 800, [60, 180, 90], 800, 0, 360, 240],
  ['old', 2000, 2046, [200, 60, 160], 0, 400, 360, 240]
] as const;
const items: object[] = pictures.map(([id, nw, nh, rgb, x, y, w, h]) => {
  writeFileSync(join(dir, `${id}.png`), png(nw, nh, rgb as [number, number, number]));

  return { id, kind: 'image', x, y, w, h, author: null, source: `${id}.png` };
});
writeFileSync(join(dir, 'note.md'), '# Note\n\nSome words in a note.\n');
writeFileSync(join(dir, 'words.txt'), 'Ciaoooo\ncoome va?');
items.push({ id: 'note', kind: 'doc', x: 400, y: 400, w: 420, h: 300, author: null, source: 'note.md' }, { id: 'words', kind: 'text', x: 900, y: 400, w: 280, h: 60, author: null, source: 'words.txt' });
const boardFile = join(dir, 'board.json');
writeFileSync(boardFile, JSON.stringify({ title: 'Box', items }));
const seeded = readFileSync(boardFile, 'utf8');
const seededMtime = statSync(boardFile).mtimeMs;

const failures: string[] = [];
const report: Record<string, unknown>[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};

const userData = mkdtempSync(join(tmpdir(), 'picbox-ud-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));

async function launch(): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_HOME: join(work, 'home'), FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
  await app.firstWindow();
  let page: Page | undefined;
  for (let i = 0; i < 300 && !page; i++) {
    page = app.context().pages().find((one) => /^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(one.url()));
    page ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
  }
  const p = page!;
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  await p.bringToFront();
  await p.waitForTimeout(6000);
  await p.getByText('skip', { exact: true }).click({ timeout: 2000 }).catch(() => undefined);
  for (let i = 0; i < 20 && (await p.locator('[data-testid=onboarding]').count()) > 0; i++) {
    await p.locator('[data-testid=onboarding-close]:visible').first().click({ timeout: 1500 }).catch(() => undefined);
    await p.waitForTimeout(500);
  }
  await p.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  await p.locator('[data-testid=flows-mode]').click();
  await p.locator('[data-testid=board-row]').first().click();
  await p.locator('[data-testid=board-item]').first().waitFor();
  await p.waitForTimeout(1500);

  return { app, page: p };
}

type Rect = { x: number; y: number; w: number; h: number };

async function measure(p: Page, id: string): Promise<{ box: Rect; seen: Rect; outline: number; offset: number }> {
  return p.evaluate((key) => {
    const el = document.querySelector(`[data-item="${key}"]`) as HTMLElement;
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const img = el.querySelector('img') as HTMLImageElement | null;
    let seen = { x: r.x, y: r.y, w: r.width, h: r.height };
    if (img && img.naturalWidth) {
      const ir = img.getBoundingClientRect();
      const fit = Math.min(ir.width / img.naturalWidth, ir.height / img.naturalHeight);
      seen = { x: ir.x, y: ir.y, w: img.naturalWidth * fit, h: img.naturalHeight * fit };
    }
    const scale = Number((document.querySelector('[data-scale]') as HTMLElement).dataset.scale);

    return { box: { x: r.x, y: r.y, w: r.width, h: r.height }, seen, outline: parseFloat(style.outlineWidth) * scale, offset: parseFloat(style.outlineOffset) * scale };
  }, id);
}

const diff = (a: Rect, b: Rect) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.w - b.w), Math.abs(a.h - b.h));

async function zoomTo(p: Page, target: number) {
  const percent = async () => parseFloat((await p.locator('[data-testid=canvas-zoom]').getAttribute('data-percent')) ?? '0');
  let way = 0;
  for (let i = 0; i < 30; i++) {
    const now = await percent();
    const next = now < target ? 1 : -1;
    if (Math.abs(now - target) <= target * 0.08 || (way !== 0 && next !== way)) {
      return now;
    }
    way = next;
    await p.keyboard.press(next === 1 ? 'Equal' : 'Minus');
    await p.waitForTimeout(350);
  }

  return percent();
}

const refit = async (p: Page) => {
  await p.locator('[data-testid=board-canvas]').click({ position: { x: 4, y: 4 } });
  await p.keyboard.press('Digit0');
  await p.waitForTimeout(600);
};

async function sweep(p: Page, label: string) {
  for (const target of ZOOM_TARGETS) {
    const at = await zoomTo(p, target);
    await p.locator('[data-testid=board-canvas]').click({ position: { x: 4, y: 4 } });
    await p.keyboard.press('Digit0');
    await p.waitForTimeout(500);
    await zoomTo(p, target);
    for (const [id] of pictures) {
      const item = p.locator(`[data-item="${id}"]`);
      if (!(await item.isVisible())) {
        continue;
      }
      const m = await measure(p, id);
      const d = diff(m.box, m.seen);
      report.push({ label, zoom: at, id, diff: Number(d.toFixed(3)), outline: Number(m.outline.toFixed(2)), offset: Number(m.offset.toFixed(2)) });
      check(d < MAX_DIFF_PX, `${label} ${id} @${at}%: box vs picture differ ${d.toFixed(2)}px`);
    }
    await p.screenshot({ path: join(SHOTS, `${PREFIX}-${label.replace(/\s+/g, '-')}-${target}.png`) });
  }
}

let { app, page } = await launch();
try {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1700, 1100));
  await page.waitForTimeout(800);
  const opened = readFileSync(boardFile, 'utf8');
  check(opened === seeded && statSync(boardFile).mtimeMs === seededMtime, 'opening the board does not write its file');
  await sweep(page, 'opened');
  await refit(page);

  await page.locator('[data-item="old"]').click();
  const before = await measure(page, 'old');
  const grip = page.locator('[data-item="old"] [data-grip=se]');
  const g = (await grip.boundingBox())!;
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
  await page.mouse.down();
  await page.mouse.move(g.x + g.width / 2 + 60, g.y + g.height / 2 + 5, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(800);
  const after = await measure(page, 'old');
  check(diff(after.box, after.seen) < MAX_DIFF_PX, 'old item after a corner resize hugs its picture');
  check(Math.abs(after.box.w / after.box.h - 2000 / 2046) < 0.01, 'corner resize keeps the proportion');
  check(after.box.w > before.box.w, 'the resize took effect');
  await page.screenshot({ path: join(SHOTS, `${PREFIX}-resized.png`) });
  const saved = (JSON.parse(readFileSync(boardFile, 'utf8')).items as { id: string; w: number; h: number }[]).find((one) => one.id === 'old')!;
  check(Math.abs(saved.w / saved.h - 2000 / 2046) < 0.01, `saved box of the old item has the picture's proportion (${saved.w}x${saved.h})`);

  const side = page.locator('[data-item="old"] [data-grip=e]');
  const s = (await side.boundingBox())!;
  await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2);
  await page.mouse.down();
  await page.mouse.move(s.x + s.width / 2 + 40, s.y + s.height / 2, { steps: 5 });
  await page.mouse.up();
  await page.waitForTimeout(600);
  const sided = await measure(page, 'old');
  check(diff(sided.box, sided.seen) < MAX_DIFF_PX && Math.abs(sided.box.w / sided.box.h - 2000 / 2046) < 0.01, 'a side handle keeps the proportion, no empty strip');

  await page.keyboard.press('Meta+z');
  await page.waitForTimeout(600);
  await page.keyboard.press('Meta+z');
  await page.waitForTimeout(600);
  const undone = await measure(page, 'old');
  check(diff(undone.box, undone.seen) < MAX_DIFF_PX, 'after undo the outline still hugs the picture');
  await page.screenshot({ path: join(SHOTS, `${PREFIX}-undone.png`) });

  await page.locator('[data-testid=board-image-input]').setInputFiles({ name: 'new.png', mimeType: 'image/png', buffer: png(1200, 300, [150, 150, 40]) });
  await page.waitForTimeout(1500);
  const rows = JSON.parse(readFileSync(boardFile, 'utf8')).items as { id: string; kind: string; w: number; h: number }[];
  const fresh = rows.find((one) => one.kind === 'image' && !pictures.some(([id]) => id === one.id))!;
  check(Boolean(fresh) && Math.abs(fresh.w / fresh.h - 4) < 0.02, `a picked picture takes its own proportion (${fresh?.w}x${fresh?.h})`);
  await page.screenshot({ path: join(SHOTS, `${PREFIX}-picked.png`) });
  await page.waitForTimeout(1000);

  await app.close();
  ({ app, page } = await launch());
  await sweep(page, 'reopened');
  await refit(page);
  const old = await measure(page, 'old');
  check(diff(old.box, old.seen) < MAX_DIFF_PX, 'after closing and reopening the old item hugs its picture');

  for (const id of ['note', 'words']) {
    const m = await measure(page, id);
    report.push({ id, box: m.box });
  }
} finally {
  writeFileSync(join(SHOTS, `${PREFIX}-report.json`), JSON.stringify(report, null, 1));
  console.log(failures.length ? `FAILED ${failures.length}` : 'ALL OK', existsSync(boardFile));
  await app.close().catch(() => undefined);
}
