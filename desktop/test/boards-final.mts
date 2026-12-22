import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type ElectronApplication, type Page } from 'playwright';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const CLI = join(DESKTOP, '..', 'npx/dist/cli.cjs');
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const SHOTS = process.env.SHOTS_DIR!;
const UNTIL = Number(process.env.UNTIL ?? 99);
const SLOW_MS = 1000;
const TURN_MS = 300_000;
mkdirSync(SHOTS, { recursive: true });
const userData = process.env.USER_DATA ?? mkdtempSync(join(tmpdir(), 'bf-user-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));
const mcpConfig = join(userData, 'mcp.json');
writeFileSync(mcpConfig, JSON.stringify({ mcpServers: { feega: { command: 'node', args: [CLI, 'mcp'], env: { FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } } } }));
const env = { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', FEEGA_RUNS_DIR: process.env.FEEGA_RUNS_DIR ?? '/private/tmp/fr' };

const failures: string[] = [];
const notes: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};
const note = (text: string) => {
  console.log('NOTE', text);
  notes.push(text);
};

let shots = 0;
const shot = async (p: Page, label: string) => {
  shots++;
  await p.screenshot({ path: join(SHOTS, `${String(shots).padStart(2, '0')}-${label}.png`) });
};

const timed = async <T,>(label: string, run: () => Promise<T>): Promise<T> => {
  const at = Date.now();
  const out = await run();
  const took = Date.now() - at;
  took > SLOW_MS && note(`slow: ${label} took ${took} ms`);

  return out;
};

const turn = (prompt: string) => {
  const at = Date.now();
  const run = spawnSync('claude', ['-p', prompt, '--mcp-config', mcpConfig, '--strict-mcp-config', '--allowedTools', 'mcp__feega', '--output-format', 'text', '--max-turns', '10'], { cwd: project, encoding: 'utf8', timeout: TURN_MS, env });
  console.log(`--- claude (${Math.round((Date.now() - at) / 1000)} s):`, (run.stdout ?? '').trim().slice(0, 500));

  return run.stdout ?? '';
};

const boardsDir = join(project, '.feega/boards');
type Row = { id: string; kind: string; x: number; y: number; w: number; h: number; name?: string; source: string; hidden?: boolean; locked?: boolean };
const boardDir = () => join(boardsDir, readdirSync(boardsDir).filter((one) => existsSync(join(boardsDir, one, 'board.json')))[0] ?? '');
const rowsOf = (dir: string): Row[] => (JSON.parse(readFileSync(join(dir, 'board.json'), 'utf8')) as { items: Row[] }).items;

async function launch(): Promise<{ app: ElectronApplication; p: Page }> {
  const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env });
  console.log('pid', app.process().pid);
  await app.firstWindow();
  let page: Page | undefined;
  for (let i = 0; i < 120 && !page; i++) {
    page = app.context().pages().find((one) => one.url().startsWith('http://127.0.0.1'));
    page ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
  }
  const p = page!;
  p.on('pageerror', (e) => note(`pageerror: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && note(`console error: ${m.text().slice(0, 200)} ${m.location().url}`));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.focus());
  await p.bringToFront();
  await p.waitForTimeout(4000);
  await p.getByText('skip', { exact: true }).click({ timeout: 1500 }).catch(() => undefined);
  await p.locator('[data-testid=agent-import-ask-later]').click({ timeout: 1500 }).catch(() => undefined);

  return { app, p };
}

const pasteImage = (p: Page, selector: string | null) =>
  p.evaluate(async (target) => {
    const canvas = document.createElement('canvas');
    canvas.width = 480;
    canvas.height = 320;
    const ctx = canvas.getContext('2d')!;
    const gradient = ctx.createLinearGradient(0, 0, 480, 320);
    gradient.addColorStop(0, '#ff6a00');
    gradient.addColorStop(1, '#1f4bff');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 480, 320);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText('reference', 120, 180);
    const blob: Blob = await new Promise((done) => canvas.toBlob((b) => done(b!), 'image/png'));
    const data = new DataTransfer();
    data.items.add(new File([blob], 'reference.png', { type: 'image/png' }));
    const node = (target ? document.querySelector(target) : document.activeElement) ?? document.body;
    node.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, selector);

let { app, p } = await launch();
const countItems = () => p.locator('[data-testid=board-item]').count();

try {
  let step = 0;
  const at = (n: number) => UNTIL >= n;
  step = 1;
  await p.locator('[data-testid=flows-mode]').click();
  await p.locator('[data-testid=boards-list]').waitFor();
  await shot(p, 'flows-empty');

  await timed('new board', async () => {
    await p.locator('[data-testid=board-new-empty], [data-testid=board-new]').first().click();
    await p.locator('[data-testid=board-rename]').waitFor();
  });
  await pasteImage(p, null);
  await p.waitForTimeout(1500);
  check((await countItems()) === 1, 'an image pasted while the new title has focus lands on the board');
  const title = p.locator('[data-testid=board-rename]');
  if (await title.count()) {
    await title.fill('Pricing work');
    await title.press('Enter');
  } else {
    await p.locator('[data-testid=board-row]').first().dblclick();
    await p.locator('[data-testid=board-rename]').fill('Pricing work');
    await p.locator('[data-testid=board-rename]').press('Enter');
  }
  await p.waitForTimeout(800);
  await shot(p, 'board-named-with-image');
  check(readFileSync(join(boardDir(), 'board.json'), 'utf8').includes('Pricing work'), 'the board has its name on disk');
  if (!at(2)) {
    throw new Error('stopped at UNTIL');
  }
} finally {
  console.log('NOTES', JSON.stringify(notes, null, 1));
  const pid = app.process().pid;
  await app.close().catch(() => undefined);
  console.log('closed', pid);
}
console.log(failures.length ? `FAILED: ${failures.join(' | ')}` : 'ALL OK');
process.exit(failures.length ? 1 : 0);
