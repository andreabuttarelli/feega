import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const SCENARIO = process.argv[2] ?? 'open';
const DIRS = (process.env.PROJECT_DIRS ?? '').split(',').filter(Boolean);
const OPEN_WAIT_MS = 120_000;
const SETTLE_MS = 5000;
const INTERACTIVE = 'button, a[href], input, textarea, select, [role=button], [role=tab], [contenteditable=true], .tile';

type Bounds = { x: number; y: number; width: number; height: number };
type Placed = { page: Page; bounds: Bounds };

const work = mkdtempSync(join('/private/tmp', 'drag-'));
const userData = join(work, 'user');
const dirs = SCENARIO === 'first' ? [] : SCENARIO === 'two' ? DIRS.slice(0, 2) : DIRS.slice(0, 1);
mkdirSync(userData, { recursive: true });
mkdirSync(join(work, 'cwd'));
writeFileSync(join(userData, 'editor-settings.json'), JSON.stringify({ 'feegaInspect.layout': 'chat' }));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ onboarded: true, createdProject: true, inviteDismissed: true, skipped: true, openDirs: dirs, activeDir: dirs[0] ?? null, recents: dirs.map((dir) => ({ dir, at: Date.now() })) }));

const app = await _electron.launch({
  executablePath: electronPath,
  args: [DESKTOP, '--user-data-dir=' + userData],
  cwd: join(work, 'cwd'),
  env: { ...process.env, FEEGA_HOME: join(work, 'home'), FEEGA_DOCUMENTS: join(work, 'documents'), FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' }
});
await app.firstWindow();
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const editors = () => app.context().pages().filter((one) => /^http:\/\/127\.0\.0\.1:\d+/.test(one.url()));

for (let waited = 0; waited < OPEN_WAIT_MS && editors().length < dirs.length; waited += 500) {
  await sleep(500);
}
console.log('editors up', editors().length);
await sleep(SETTLE_MS);

const layout = await app.evaluate(async ({ BrowserWindow }) => {
  const window = BrowserWindow.getAllWindows().find((one) => one.isVisible());
  if (!window) {
    return [];
  }
  const [width, height] = window.getContentSize();
  const rows = [{ url: window.webContents.getURL(), bounds: { x: 0, y: 0, width, height }, visible: true }];
  for (const child of window.contentView.children) {
    const contents = (child as unknown as { webContents?: Electron.WebContents }).webContents;
    if (!contents) {
      continue;
    }
    const state = await Promise.race([contents.executeJavaScript('document.visibilityState'), new Promise((resolve) => setTimeout(() => resolve('hung'), 2000))]);
    const visible = state === 'visible';
    rows.push({ url: contents.getURL(), bounds: (child as unknown as { getBounds: () => Bounds }).getBounds(), visible });
  }
  return rows;
});

console.log('layout', JSON.stringify(layout.map((row) => [row.url.slice(0, 30), row.bounds, row.visible])));
const placed: Placed[] = [];
for (const row of layout) {
  const page = app.context().pages().find((one) => one.url() === row.url);
  if (page && row.visible && row.bounds.width > 1 && row.bounds.height > 1) {
    placed.push({ page, bounds: row.bounds });
  }
}

const inside = (bounds: Bounds, x: number, y: number) => x >= bounds.x && y >= bounds.y && x < bounds.x + bounds.width && y < bounds.y + bounds.height;

const regionAt = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([px, py]) => {
      for (const el of document.elementsFromPoint(px, py)) {
        const region = getComputedStyle(el).getPropertyValue('-webkit-app-region');
        if (region === 'drag' || region === 'no-drag') {
          return region;
        }
      }
      return 'none';
    },
    [x, y]
  );

const failures: string[] = [];
let checked = 0;

for (const { page, bounds } of placed) {
  const targets = await page.evaluate((selector) => {
    return [...document.querySelectorAll<HTMLElement>(selector)]
      .map((el) => ({ el, box: el.getBoundingClientRect() }))
      .filter(({ box }) => box.width > 1 && box.height > 1 && box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth)
      .filter(({ el, box }) => document.elementsFromPoint(box.left + box.width / 2, box.top + box.height / 2).includes(el))
      .map(({ el, box }) => ({ name: `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 24)}"`, x: box.left + box.width / 2, y: box.top + box.height / 2 }));
  }, INTERACTIVE);

  for (const target of targets) {
    checked += 1;
    const wx = bounds.x + target.x;
    const wy = bounds.y + target.y;
    for (const other of placed) {
      if (!inside(other.bounds, wx, wy)) {
        continue;
      }
      const region = await regionAt(other.page, wx - other.bounds.x, wy - other.bounds.y);
      if (region === 'drag') {
        failures.push(`${target.name} on ${new URL(page.url()).host || 'shell'} at window ${Math.round(wx)},${Math.round(wy)} is covered by a drag region of ${new URL(other.page.url()).host || 'shell'}`);
      }
    }
  }
}

console.log(`${SCENARIO}: ${placed.length} pages, ${checked} interactive elements checked`);
failures.forEach((line) => console.log('FAIL', line));
console.log(failures.length === 0 ? `ok   ${SCENARIO}` : `FAIL ${SCENARIO}: ${failures.length}`);
await app.close().catch(() => undefined);
process.exit(failures.length === 0 ? 0 : 1);
