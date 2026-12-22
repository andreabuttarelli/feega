import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type FrameLocator, type Locator, type Page } from 'playwright';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const SHOTS = process.env.SHOTS_DIR!;
const ROUNDS = Number(process.env.ROUNDS ?? 10);
const ONLY = process.env.ONLY ?? '';
const ENTER_WAIT_MS = 6000;
const SAVE_WAIT_MS = 3500;
mkdirSync(SHOTS, { recursive: true });
const userData = mkdtempSync(join(tmpdir(), 'bt-user-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));

const FILE = join(project, 'src/routes/pricing/+page.svelte');
const ORIGINAL = readFileSync(FILE, 'utf8');
const failures: string[] = [];
const errors: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};

const boardsDir = join(project, '.feega/boards');
const viewJson = (route: string) => JSON.stringify({ route, device: 'desktop', scroll: { top: 0, inner: [] }, steps: [] });

function seed() {
  rmSync(boardsDir, { recursive: true, force: true });
  const write = (dir: string, title: string, items: object[], files: Record<string, string>) => {
    mkdirSync(join(boardsDir, dir), { recursive: true });
    Object.entries(files).forEach(([name, text]) => writeFileSync(join(boardsDir, dir, name), text));
    writeFileSync(join(boardsDir, dir, 'board.json'), JSON.stringify({ title, items }));
  };
  write('main', 'Pricing work', [{ id: 'pv', kind: 'view', x: 0, y: 0, w: 1280, h: 800, author: null, source: 'pv.json' }], { 'pv.json': viewJson('/pricing') });
  write('other', 'Other board', [{ id: 'ot', kind: 'text', x: 0, y: 0, w: 300, h: 80, author: null, source: 'ot.md' }], { 'ot.md': 'hello' });
}

const git = (...args: string[]) => spawnSync('git', args, { cwd: project, encoding: 'utf8' }).stdout.trim();
const reset = () => writeFileSync(FILE, ORIGINAL);

const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_RUNS_DIR: process.env.FEEGA_RUNS_DIR ?? '/private/tmp/fr-text' } });
seed();
await app.firstWindow();
let page: Page | undefined;
for (let i = 0; i < 120 && !page; i++) {
  page = app.context().pages().find((one) => isEditorUrl(one.url()));
  page ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
}
const p = page!;
p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
p.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(`${m.type()}: ${m.text().slice(0, 160)}`));
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.focus());
await p.bringToFront();
await p.waitForTimeout(5000);
await p.getByText('skip', { exact: true }).click({ timeout: 1500 }).catch(() => undefined);
await p.locator('[data-testid=agent-import-ask-later]').click({ timeout: 1500 }).catch(() => undefined);
await p.locator('[data-testid=flows-mode]').click();
await p.locator('[data-testid=boards-list]').waitFor();

const openBoard = async (title: string) => {
  await p.locator('[data-testid=boards-list]').getByText(title, { exact: true }).first().click();
  await p.locator('[data-testid=board-canvas]').waitFor();
  await p.waitForTimeout(1500);
};

const tile = (): Locator => p.locator('[data-testid=board-canvas] [data-key=pv]').first();
const frameOf = async (): Promise<FrameLocator> => (await tile().locator('iframe').first().contentFrame())!;

async function enter() {
  await p.locator('[data-testid=board-fit]').click();
  await p.waitForTimeout(1200);
  const box = (await tile().boundingBox())!;
  await p.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  await p.waitForTimeout(ENTER_WAIT_MS);
}

const headingBox = async () => (await (await frameOf()).locator('h1').first().boundingBox())!;
const alive = async () => ((await (await frameOf()).locator('body').innerText().catch(() => '')).length > 200);

async function edit(text: string, label: string) {
  const h1 = await headingBox();
  await p.mouse.click(h1.x + 8, h1.y + h1.height / 2);
  await p.locator('[data-testid=board-frame-pick]').waitFor({ timeout: 15000 });
  const at = (await p.locator('[data-testid=board-frame-pick]').boundingBox())!;
  await p.mouse.dblclick(at.x + at.width / 2, at.y + at.height / 2);
  await p.waitForTimeout(600);
  await p.keyboard.press('Meta+a');
  await p.keyboard.type(text);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(SAVE_WAIT_MS);
  const source = readFileSync(FILE, 'utf8');
  if (!source.includes(`<h1>${text}</h1>`)) {
    const inner = await (await frameOf()).locator('h1').first().evaluate((h) => `${h.textContent} editable=${h.getAttribute('contenteditable')}`).catch(() => 'no h1');
    const body = await (await frameOf()).locator('body').innerHTML().catch(() => 'no body');
    console.log('DIAG', label, inner, 'pick box', await p.locator('[data-testid=board-frame-pick]').count(), 'file h1', (source.match(/<h1[^\n]*/) ?? [''])[0], 'body', body.length, body.slice(0, 300).replace(/\s+/g, ' '), 'errors', JSON.stringify(errors.slice(-8)));
    await p.screenshot({ path: join(SHOTS, `diag-${label.replace(/\W+/g, '-')}.png`) });
  }
  !source.includes(`<h1>${text}</h1>`) && process.env.STOP === '1' && (console.log('STOPPED'), process.exit(1));
  check(source.includes(`<h1>${text}</h1>`), `${label}: the heading is "${text}" in the source`);
  check(await alive(), `${label}: the page is not empty`);
  const stat = git('diff', '--numstat');
  check(/^1\s+1\s+src\/routes\/pricing\/\+page\.svelte$/.test(stat), `${label}: the diff holds only the heading (${stat.replace(/\s+/g, ' ')})`);
}

type Situation = { name: string; run: (round: number) => Promise<void> };

const SITUATIONS: Situation[] = [
  {
    name: 'resting',
    run: async (n) => {
      reset();
      await openBoard('Pricing work');
      await enter();
      await edit(`rest ${n}`, `resting ${n}`);
    }
  },
  {
    name: 'live',
    run: async (n) => {
      reset();
      await openBoard('Pricing work');
      await enter();
      const h1 = await headingBox();
      await p.mouse.click(h1.x + 8, h1.y + 200);
      await p.waitForTimeout(2500);
      await edit(`live ${n}`, `live ${n}`);
    }
  },
  {
    name: 'after another edit',
    run: async (n) => {
      reset();
      await openBoard('Pricing work');
      await enter();
      await edit(`first ${n}`, `first edit ${n}`);
      await p.waitForTimeout(2500);
      await edit(`second ${n}`, `after another edit ${n}`);
    }
  },
  {
    name: 'after switching boards',
    run: async (n) => {
      reset();
      await openBoard('Pricing work');
      await openBoard('Other board');
      await openBoard('Pricing work');
      await enter();
      await edit(`switched ${n}`, `after switching ${n}`);
    }
  },
  {
    name: 'after the file changed outside',
    run: async (n) => {
      reset();
      await openBoard('Pricing work');
      await enter();
      writeFileSync(FILE, ORIGINAL.replace('<h1>pricing</h1>', `<h1>outside ${n}</h1>`));
      await p.waitForTimeout(5000);
      await edit(`after outside ${n}`, `after outside ${n}`);
    }
  }
];

type Point = { name: string; at: (b: { x: number; y: number; width: number; height: number }) => { x: number; y: number } };

const POINTS: Point[] = [
  { name: 'middle of the heading', at: (b) => ({ x: b.x + 40, y: b.y + b.height / 2 }) },
  { name: 'left edge', at: (b) => ({ x: b.x + 2, y: b.y + b.height / 2 }) },
  { name: 'end of the word', at: (b) => ({ x: b.x + 170, y: b.y + b.height / 2 }) },
  { name: 'top edge', at: (b) => ({ x: b.x + 40, y: b.y + 2 }) },
  { name: 'bottom edge', at: (b) => ({ x: b.x + 40, y: b.y + b.height - 2 }) },
  { name: '10 px above', at: (b) => ({ x: b.x + 40, y: b.y - 10 }) },
  { name: '20 px below', at: (b) => ({ x: b.x + 40, y: b.y + b.height + 20 }) },
  { name: '20 px left', at: (b) => ({ x: b.x - 20, y: b.y + b.height / 2 }) },
  { name: 'right of the word, same row', at: (b) => ({ x: b.x + 600, y: b.y + b.height / 2 }) },
  { name: 'far right of the page', at: (b) => ({ x: b.x + 1000, y: b.y + b.height / 2 }) },
  { name: 'first line of the lead', at: (b) => ({ x: b.x + 60, y: b.y + b.height + 50 }) },
  { name: 'empty area far above', at: (b) => ({ x: b.x + 300, y: b.y - 60 }) }
];

async function aroundHeading() {
  for (const [i, point] of POINTS.entries()) {
    reset();
    await openBoard('Pricing work');
    await enter();
    const label = `point ${i + 1} (${point.name})`;
    const at = point.at(await headingBox());
    await p.mouse.dblclick(at.x, at.y);
    await p.waitForTimeout(700);
    const editable = await (await frameOf()).locator('[contenteditable]').count();
    editable > 0 && (await p.keyboard.press('Meta+a'), await p.keyboard.type(`dot ${i + 1}`));
    await p.keyboard.press('Escape');
    await p.waitForTimeout(SAVE_WAIT_MS);
    const stat = git('diff', '--numstat');
    const lines = stat ? stat.split('\n') : [];
    console.log(`${label}: editable ${editable}, diff ${stat.replace(/\s+/g, ' ') || 'none'}`);
    check(await alive(), `${label}: the page is not empty`);
    check(lines.length === 0 || (lines.length === 1 && /^1\s+1\s+src\/routes\/pricing\/\+page\.svelte$/.test(lines[0])), `${label}: the diff holds only what was typed`);
    await p.screenshot({ path: join(SHOTS, `point-${i + 1}.png`) });
  }
}

try {
  ONLY === 'points' && (await aroundHeading());
  for (const one of SITUATIONS.filter((s) => ONLY !== 'points' && (!ONLY || s.name.includes(ONLY)))) {
    for (let n = 1; n <= ROUNDS; n++) {
      console.log(`=== ${one.name} ${n}`);
      await one.run(n).catch(async (e: Error) => {
        console.log('threw', e.message.split('\n')[0]);
        failures.push(`${one.name} ${n}: ${e.message.split('\n')[0]}`);
        await p.screenshot({ path: join(SHOTS, `fail-${one.name.replace(/ /g, '-')}-${n}.png`) }).catch(() => undefined);
      });
      await p.keyboard.press('Escape').catch(() => undefined);
    }
  }
} finally {
  reset();
  console.log(failures.length ? `FAILED ${failures.length}: ${failures.join(' | ')}` : 'ALL OK');
  await app.close().catch(() => undefined);
  process.exit(failures.length ? 1 : 0);
}
