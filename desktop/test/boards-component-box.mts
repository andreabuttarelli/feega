import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = process.env.ELECTRON ?? createRequire(import.meta.url)('electron');
const SOURCE_PROJECT = process.env.PROJECT!;
const SHOTS = process.env.SHOTS_DIR!;
const FEEGA_HOME = process.env.FEEGA_HOME!;
const TAG = process.env.TAG ?? 'box';
const MAX_GAP_PX = 1;
const SETTLE_MS = 800;
const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
mkdirSync(SHOTS, { recursive: true });

const KINDS = ['text', 'doc', 'image', 'view', 'frame', 'component', 'link'] as const;
type Kind = (typeof KINDS)[number];
const COLUMN_PX = 700;
const ROW_PX = 1000;
const FILES: Record<Kind, [string, string, number, number]> = {
  text: ['txt', 'Some text on the board', 280, 60],
  doc: ['md', '# Doc\n\nBody', 420, 300],
  image: ['png', '', 160, 120],
  view: ['json', JSON.stringify({ route: '/' }), 390, 600],
  frame: ['tsx', "export default function Frame() { return <div style={{ width: '100%', height: '100%', background: '#fff' }}>frame</div>; }", 360, 240],
  component: ['json', JSON.stringify({ file: 'src/lib/fixture/NaturalCard.svelte', export: 'NaturalCard', variants: [{ name: 'Default', props: {} }] }), 344, 187],
  link: ['json', JSON.stringify({ url: 'https://example.com/', title: 'Example', domain: 'example.com', image: '' }), 320, 120]
};

const work = mkdtempSync(join(tmpdir(), 'box-'));
const project = join(work, 'landing');
cpSync(SOURCE_PROJECT, project, { recursive: true, filter: (from) => !from.includes('.feega/boards') && !from.includes('node_modules') && !from.includes('.svelte-kit') });
symlinkSync(join(SOURCE_PROJECT, 'node_modules'), join(project, 'node_modules'));
const boardDir = join(project, '.feega/boards/kinds');
mkdirSync(boardDir, { recursive: true });
const items = KINDS.map((kind, index) => {
  const [ext, content, w, h] = FILES[kind];
  const file = `${kind}.${ext}`;
  writeFileSync(join(boardDir, file), kind === 'image' ? Buffer.from(PNG_1X1, 'base64') : content);

  return { id: kind, kind, x: (index % 4) * COLUMN_PX, y: Math.floor(index / 4) * ROW_PX, w, h, author: null, source: file };
});
writeFileSync(join(boardDir, 'board.json'), JSON.stringify({ title: 'Kinds', items }));
mkdirSync(join(project, '.feega/boards/other'), { recursive: true });
writeFileSync(join(project, '.feega/boards/other/board.json'), JSON.stringify({ title: 'Other', items: [] }));

const userData = mkdtempSync(join(tmpdir(), 'box-ud-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true, onboarded: true }));

const errors: string[] = [];
const rows: { kind: string; step: string; gap: number; selected: number }[] = [];

const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_HOME, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
console.log('pid', app.process().pid);
await app.firstWindow();
let page: Page | undefined;
for (let i = 0; i < 160 && !page; i++) {
  page = app.context().pages().find((one) => /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(one.url()) && !one.url().includes('__feega'));
  page ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
}
const p = page!;
await p.evaluate('window.__name = (f) => f');
p.on('pageerror', (error) => errors.push(error.message));
await p.waitForTimeout(6000);
for (const id of ['agent-import-ask-later', 'onboarding-close', 'onboarding-skip', 'onboarding-sign-in-later']) {
  await p.locator(`[data-testid=${id}]`).first().click({ timeout: 1200 }).catch(() => undefined);
}

type Facts = { gap: number; selected: number };

const facts = (): Promise<Facts> =>
  p.evaluate(() => {
    const items = [...document.querySelectorAll<HTMLElement>('[data-testid=board-item].on')];
    let gap = 0;
    const off = (a: DOMRect, b: DOMRect) => Math.max(Math.abs(a.left - b.left), Math.abs(a.top - b.top), Math.abs(a.width - b.width), Math.abs(a.height - b.height));
    const outlineGap = (el: HTMLElement, rect: DOMRect) => {
      const style = getComputedStyle(el);
      const shown = style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) > 0;

      return shown ? Math.abs(parseFloat(style.outlineOffset)) * (rect.width / (el.offsetWidth || 1)) : 0;
    };
    for (const item of items) {
      const id = item.dataset.item!;
      const rect = item.getBoundingClientRect();
      const frame = document.querySelector(`[data-testid=canvas-frame][data-key="${id}"]`);
      const halo = !frame ? undefined : [...document.querySelectorAll<HTMLElement>('[data-testid=board-frame-halo].on')].sort((a, b) => off(a.getBoundingClientRect(), rect) - off(b.getBoundingClientRect(), rect))[0];
      const handles = items.length === 1 ? document.querySelector('[data-testid=component-handles]') : null;
      frame && (gap = Math.max(gap, off(frame.getBoundingClientRect(), rect)));
      halo && (gap = Math.max(gap, off(halo.getBoundingClientRect(), rect), outlineGap(halo, halo.getBoundingClientRect())));
      handles && (gap = Math.max(gap, off(handles.getBoundingClientRect(), rect)));
      gap = Math.max(gap, outlineGap(item, rect));
    }

    return { gap, selected: items.length };
  });

async function verify(kind: string, step: string, expected = 1) {
  await p.waitForTimeout(SETTLE_MS);
  const found = await facts();
  const gap = found.selected === expected ? found.gap : 99;
  rows.push({ kind, step, gap, selected: found.selected });
  console.log(`${kind.padEnd(10)} ${step.padEnd(12)} gap ${gap.toFixed(1)} selected ${found.selected}`);
  await p.screenshot({ path: join(SHOTS, `${TAG}-${kind}-${step}.png`) });
}

const rectOf = (id: string) =>
  p.locator(`[data-testid=board-item][data-item="${id}"]`).evaluate((el) => {
    const r = el.getBoundingClientRect();

    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });

async function pick(id: string, extra = false) {
  const at = await rectOf(id);
  extra && (await p.keyboard.down('Shift'));
  await p.mouse.click(at.x, at.y);
  extra && (await p.keyboard.up('Shift'));
}

const percent = async () => Number((await p.locator('[data-testid=canvas-percent]').innerText()).replace('%', ''));

async function zoomTo(target: number) {
  for (let i = 0; i < 16 && Math.abs((await percent()) - target) > 8; i++) {
    await p.keyboard.press((await percent()) < target ? '+' : '-');
    await p.waitForTimeout(300);
  }
}

const fit = async () => (await p.locator('[data-testid=board-fit]').click(), p.waitForTimeout(700));

async function reopen() {
  await p.locator('[data-testid=board-row]', { hasText: 'Other' }).first().click();
  await p.waitForTimeout(1500);
  await p.locator('[data-testid=board-row]', { hasText: 'Kinds' }).first().click();
  await p.waitForTimeout(3000);
  await fit();
}

try {
  await p.locator('[data-testid=flows-mode]').click();
  await p.locator('[data-testid=boards-list]').waitFor();
  await p.locator('[data-testid=board-row]', { hasText: 'Kinds' }).first().click();
  await p.waitForTimeout(8000);
  await fit();
  await p.waitForTimeout(4000);

  for (const kind of KINDS) {
    const partner = kind === 'text' ? 'doc' : 'text';
    await p.keyboard.press('Escape');
    await pick(kind);
    await verify(kind, 'select');

    const at = await rectOf(kind);
    await p.mouse.move(at.x, at.y);
    await p.mouse.down();
    await p.mouse.move(at.x + 30, at.y + 20, { steps: 5 });
    await verify(kind, 'mid-drag');
    await p.mouse.move(at.x + 60, at.y + 40, { steps: 5 });
    await p.mouse.up();
    await verify(kind, 'drag');

    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('ArrowDown');
    await verify(kind, 'arrows');

    await p.keyboard.press('Meta+z');
    await verify(kind, 'undo');
    await p.keyboard.press('Meta+Shift+z');
    await verify(kind, 'redo');

    await pick(partner, true);
    await verify(kind, 'two', 2);
    await p.locator('[data-testid=board-align-left]').click();
    await verify(kind, 'align', 2);
    await p.keyboard.press('Meta+z');
    await p.waitForTimeout(300);

    await p.keyboard.press('Escape');
    await pick(kind);
    await zoomTo(50);
    await verify(kind, 'zoom-50');
    await zoomTo(200);
    await verify(kind, 'zoom-200');
    await fit();
  }

  await reopen();
  for (const kind of KINDS) {
    await p.keyboard.press('Escape');
    await pick(kind);
    await verify(kind, 'reopened');
  }
} finally {
  await app.close().catch(() => undefined);
}

const failing = rows.filter((one) => one.gap >= MAX_GAP_PX);
console.log(`checked ${rows.length} steps, ${failing.length} off, ${errors.length} page errors`);
errors.slice(0, 5).forEach((one) => console.log('pageerror', one.slice(0, 200)));
failing.forEach((one) => console.log('OFF', one.kind, one.step, one.gap, one.selected));
process.exit(failing.length > 0 || errors.length > 0 ? 1 : 0);
