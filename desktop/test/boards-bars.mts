import { cpSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type ElectronApplication, type Page } from 'playwright';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const SHOTS = process.env.SHOTS_DIR!;
const LANDING = process.env.LANDING_DIR!;
const WIDTHS = [1100, 1440, 2560];
const HEIGHT = 900;
const GAP_MIN = 8;
const GAP_MAX = 12;
const ROW_MAX_PX = 52;
mkdirSync(SHOTS, { recursive: true });

const work = mkdtempSync(join('/private/tmp', 'bars-'));
const project = join(work, 'landing');
cpSync(LANDING, project, { recursive: true, filter: (from) => !from.includes('node_modules') && !from.includes('.svelte-kit') });
const NOTES = [
  ['a', 0, 0], ['b', 380, 0], ['c', 760, 0], ['d', 0, 260], ['e', 380, 260], ['f', 760, 260]
] as const;
const box = join(project, '.feega/boards/box');
mkdirSync(box, { recursive: true });
NOTES.forEach(([id]) => writeFileSync(join(box, `${id}.txt`), `Note ${id}`));
writeFileSync(join(box, 'board.json'), JSON.stringify({ title: 'Box', items: NOTES.map(([id, x, y]) => ({ id, kind: 'text', x, y, w: 300, h: 160, author: null, source: `${id}.txt` })) }));
const empty = join(project, '.feega/boards/empty');
mkdirSync(empty, { recursive: true });
writeFileSync(join(empty, 'board.json'), JSON.stringify({ title: 'Empty', items: [] }));

const failures: string[] = [];
const report: unknown[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};

const userData = mkdtempSync(join('/private/tmp', 'bars-ud-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));

const app: ElectronApplication = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_HOME: join(work, 'home'), FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
await app.firstWindow();
let page: Page | undefined;
for (let i = 0; i < 120 && !page; i++) {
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

const size = async (w: number) => {
  await app.evaluate(({ BrowserWindow }, [width, height]) => BrowserWindow.getAllWindows()[0]?.setSize(width, height), [w, HEIGHT]);
  await p.waitForTimeout(900);
};
const openBoard = async (title: string) => {
  await p.locator('[data-testid=board-row]', { hasText: title }).first().click();
  await p.waitForTimeout(1200);
};
const shot = (name: string) => p.screenshot({ path: join(SHOTS, `${name}.png`) });
const rectOf = (selector: string) => p.evaluate((s) => {
  const el = document.querySelector(s);
  const r = el?.getBoundingClientRect();

  return r ? { x: r.x, y: r.y, w: r.width, h: r.height, visible: getComputedStyle(el!).visibility !== 'hidden' } : null;
}, selector);

async function stripFacts(label: string) {
  const strip = await rectOf('[data-testid=strip]');
  const view = await rectOf('section.view');
  const right = await rectOf('[data-testid=right-bar]');
  const left = await p.evaluate(() => {
    const el = document.querySelector('aside.left, [data-testid=left-bar]') as HTMLElement | null;
    const r = el?.getBoundingClientRect();

    return r ? { x: r.x, w: r.width } : null;
  });
  const tools = await p.locator('[data-testid=board-adder] button').count();
  const more = await p.locator('[data-testid=board-more]').count();
  const wins = await p.evaluate(() => innerWidth);
  report.push({ label, strip, view, tools, more });
  check(strip !== null && strip.h <= ROW_MAX_PX, `${label}: one row (${strip?.h})`);
  check(strip !== null && view !== null && strip.x >= view.x - 0.5 && strip.x + strip.w <= view.x + view.w + 0.5, `${label}: strip inside the canvas area`);
  check(strip !== null && right !== null && right.w < 1 || strip === null || right === null || strip.x + strip.w <= right.x + 0.5, `${label}: strip clear of the right bar`);
  check(strip !== null && strip.x + strip.w <= wins, `${label}: strip inside the window`);
  void left;
}

async function selectionFacts(label: string) {
  const bar = await rectOf('[data-testid=board-arrange]');
  const sel = await p.evaluate(() => {
    const els = [...document.querySelectorAll('[data-testid=board-item].on')] as HTMLElement[];
    if (!els.length) {
      return null;
    }
    const rs = els.map((e) => e.getBoundingClientRect());
    const x = Math.min(...rs.map((r) => r.left));
    const y = Math.min(...rs.map((r) => r.top));

    return { x, y, w: Math.max(...rs.map((r) => r.right)) - x, h: Math.max(...rs.map((r) => r.bottom)) - y };
  });
  const canvas = await rectOf('[data-testid=board-canvas]');
  report.push({ label, bar, sel, canvas });
  check(bar !== null && bar.visible, `${label}: arrange bar visible`);
  if (!bar || !sel || !canvas) {
    return;
  }
  const above = sel.y - (bar.y + bar.h);
  const below = bar.y - (sel.y + sel.h);
  check((above >= GAP_MIN - 1 && above <= GAP_MAX + 30) || below >= GAP_MIN - 1, `${label}: gap above ${above.toFixed(1)} or below ${below.toFixed(1)}`);
  check(bar.x >= canvas.x && bar.y >= canvas.y && bar.x + bar.w <= canvas.x + canvas.w && bar.y + bar.h <= canvas.y + canvas.h, `${label}: bar inside the canvas`);
  const mid = Math.abs(bar.x + bar.w / 2 - (sel.x + sel.w / 2));
  check(mid < 2 || sel.w > canvas.w || bar.x <= canvas.x + 9 || bar.x + bar.w >= canvas.x + canvas.w - 9, `${label}: centred on the selection (${mid.toFixed(1)})`);
}

const clickItem = (id: string, shift = false) => p.locator(`[data-item="${id}"]`).click({ modifiers: shift ? ['Shift'] : [], position: { x: 6, y: 6 } });
const clear = async () => {
  await p.locator('[data-testid=board-canvas]').click({ position: { x: 4, y: 4 } });
  await p.waitForTimeout(300);
};

try {
  await size(1700);
  await openBoard('Empty');
  await shot('empty-board');
  await stripFacts('empty 1700');
  await openBoard('Box');
  await p.locator('[data-testid=board-item]').first().waitFor();
  await p.waitForTimeout(800);

  for (const width of WIDTHS) {
    await size(width);
    await stripFacts(`both bars ${width}`);
    await shot(`strip-${width}-both`);
    await p.locator('[data-testid=left-toggle]').click();
    await p.locator('[data-testid=bar-toggle]').click();
    await p.waitForTimeout(700);
    await stripFacts(`no bars ${width}`);
    await shot(`strip-${width}-none`);
    await p.locator('[data-testid=left-toggle]').click();
    await p.locator('[data-testid=bar-toggle]').click();
    await p.waitForTimeout(700);
  }

  await size(1100);
  await p.locator('[data-testid=ask-agent-bar]').click();
  await p.waitForTimeout(1500);
  const drag = p.locator('[data-testid=window-drag]').first();
  const d = await drag.boundingBox();
  if (d) {
    await p.mouse.move(d.x + d.width / 2, d.y + 6);
    await p.mouse.down();
    await p.mouse.move(1098, 400, { steps: 12 });
    await p.mouse.up();
    await p.waitForTimeout(1000);
  }
  await stripFacts('chat docked 1100');
  await shot('strip-1100-chat');
  await p.locator('[data-testid=board-more]').click().catch(() => undefined);
  await shot('strip-1100-chat-more');
  await p.keyboard.press('Escape');
  await size(1440);
  await stripFacts('chat docked 1440');
  await shot('strip-1440-chat');
  await p.locator('[data-testid=chat-window]').getByRole('button', { name: /close/i }).first().click().catch(() => undefined);
  await p.waitForTimeout(600);
  await size(1700);

  await clear();
  await clickItem('a');
  await p.waitForTimeout(500);
  await selectionFacts('one item');
  await shot('arrange-one');
  await p.locator('[data-testid=board-front]').hover();
  await p.waitForTimeout(400);
  await shot('arrange-one-tooltip');

  await clickItem('b', true);
  await p.waitForTimeout(500);
  await selectionFacts('two items');
  await shot('arrange-two');
  check((await p.locator('[data-testid=board-distribute-h]').count()) === 0, 'distribute needs three items');

  await clickItem('d', true);
  await clickItem('e', true);
  await p.waitForTimeout(500);
  await selectionFacts('four items');
  await shot('arrange-four');

  const item = (await p.locator('[data-item="d"]').boundingBox())!;
  await p.mouse.move(item.x + 20, item.y + 20);
  await p.mouse.down();
  await p.mouse.move(item.x + 60, item.y + 40, { steps: 5 });
  check(!(await rectOf('[data-testid=board-arrange]'))!.visible, 'hidden while dragging');
  await shot('arrange-dragging');
  await p.mouse.up();
  await p.waitForTimeout(400);
  check((await rectOf('[data-testid=board-arrange]'))!.visible, 'back after the drag');

  const during = await p.evaluate(
    () =>
      new Promise<boolean>((resolve) => {
        const canvas = document.querySelector('[data-testid=board-canvas]')!;
        canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, ctrlKey: true, clientX: 600, clientY: 500, bubbles: true, cancelable: true }));
        requestAnimationFrame(() => resolve(getComputedStyle(document.querySelector('[data-testid=board-arrange]')!).visibility === 'hidden'));
      })
  );
  check(during, 'hidden while zooming');
  await p.waitForTimeout(700);
  check((await rectOf('[data-testid=board-arrange]'))!.visible, 'back after zooming');
  await p.locator('[data-testid=board-fit]').click();
  await p.waitForTimeout(700);

  await clear();
  await clickItem('a');
  await p.mouse.move(900, 700);
  await p.mouse.down();
  await p.mouse.move(1000, 760, { steps: 4 });
  const marquee = await rectOf('[data-testid=board-arrange]');
  check(marquee === null || !marquee.visible, 'hidden while drawing a marquee');
  await p.mouse.up();

  await clear();
  await p.locator('[data-item="a"]').dblclick();
  await p.waitForTimeout(400);
  const typing = await rectOf('[data-testid=board-arrange]');
  check(typing === null || !typing.visible, 'hidden while writing text');
  await p.keyboard.press('Escape');
  await clear();

  for (const target of [25, 400]) {
    await p.locator('[data-testid=board-fit]').click();
    await p.waitForTimeout(500);
    await clickItem('a');
    for (let i = 0; i < 12; i++) {
      const percent = parseFloat((await p.locator('[data-testid=canvas-zoom]').getAttribute('data-percent')) ?? '100');
      if ((target < 100 && percent <= target * 1.1) || (target > 100 && percent >= target * 0.9)) {
        break;
      }
      await p.keyboard.press(target < 100 ? 'Minus' : 'Equal');
      await p.waitForTimeout(300);
    }
    await p.waitForTimeout(500);
    await selectionFacts(`zoom ${target}`);
    await shot(`arrange-zoom-${target}`);
    await clear();
  }

  await p.locator('[data-testid=board-fit]').click();
  await p.waitForTimeout(600);
  await clickItem('a');
  await clickItem('b', true);
  await p.waitForTimeout(400);
  await shot('arrange-top-edge');

  for (const tool of ['link', 'view', 'frame', 'component']) {
    await p.locator(`[data-testid=board-add-${tool}]`).click();
    await p.waitForTimeout(500);
    const pop = await rectOf('[data-testid=board-popover]');
    check(pop !== null && pop.y >= 0 && pop.x >= 0, `${tool} menu inside the window (${JSON.stringify(pop)})`);
    const strip = await rectOf('[data-testid=strip]');
    check(pop !== null && strip !== null && pop.y + pop.h <= strip.y + 1, `${tool} menu opens upwards`);
    await shot(`menu-${tool}`);
    await p.keyboard.press('Escape');
    await p.waitForTimeout(200);
  }

  await p.emulateMedia({ colorScheme: 'light' });
  await p.waitForTimeout(600);
  await clickItem('a');
  await shot('light-one');
  await p.locator('[data-testid=board-add-link]').click();
  await shot('light-link-menu');
  await p.keyboard.press('Escape');
} finally {
  writeFileSync(join(SHOTS, 'report.json'), JSON.stringify({ failures, report }, null, 1));
  await app.close().catch(() => undefined);
}
console.log(failures.length ? `${failures.length} failed` : 'all passed');
process.exit(failures.length ? 1 : 0);
