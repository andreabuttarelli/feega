import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const CLI = join(DESKTOP, '..', 'npx/dist/cli.cjs');
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-videos/boards');
const PROMPT = process.env.PROMPT ?? "On a new board, make a 1080×1350 poster for the pricing page, using this app's own styles";
const SKIP_CLAUDE = process.env.SKIP_CLAUDE === '1';
const PICK_AT = (process.env.PICK_AT ?? '0.5,0.2').split(',').map(Number);
const TURN_TIMEOUT_MS = 300_000;
mkdirSync(SHOTS, { recursive: true });
const userData = process.env.USER_DATA ?? mkdtempSync(join(tmpdir(), 'boards-poster-user-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));
const mcpConfig = join(userData, 'mcp.json');
writeFileSync(mcpConfig, JSON.stringify({ mcpServers: { feega: { command: 'node', args: [CLI, 'mcp'], env: { FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } } } }));

const failures: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};

const turn = (prompt: string) => {
  const run = spawnSync('claude', ['-p', prompt, '--mcp-config', mcpConfig, '--strict-mcp-config', '--allowedTools', 'mcp__feega,Read,Glob,Grep', '--output-format', 'text', '--max-turns', '16'], { cwd: project, encoding: 'utf8', timeout: TURN_TIMEOUT_MS, env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
  console.log('--- claude says:', (run.stdout ?? '').trim().slice(0, 1200), run.stderr?.slice(0, 300) ?? '');

  return run.stdout ?? '';
};

async function launch() {
  const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
  console.log('pid', app.process().pid);
  app.process().stderr?.on('data', (d) => /frame/.test(String(d)) && console.log('MAIN-ERR', String(d).slice(0, 300)));
  await app.firstWindow();
  let page: Page | undefined;
  for (let i = 0; i < 120 && !page; i++) {
    page = app.context().pages().find((one) => one.url().startsWith('http://127.0.0.1'));
    page ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
  }
  if (!page) {
    throw new Error('no editor page');
  }
  page.on('pageerror', (error) => console.log('pageerror', error.message));
  page.on('console', (m) => m.type() === 'error' && console.log('console.error', m.text().slice(0, 300)));
  await page.waitForTimeout(6000);
  await page.getByText('skip', { exact: true }).click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=flows-mode]').click();
  await page.locator('[data-testid=boards-list]').waitFor();

  return { app, page };
}

const boardsRoot = join(project, '.feega/boards');
const { app, page } = await launch();
let closed = false;

try {
  SKIP_CLAUDE || turn(PROMPT);
  await page.waitForTimeout(2500);
  SKIP_CLAUDE || turn('Using only the feega MCP tool feega_boards with action screenshot: take a screenshot of the board you just made. Say in two sentences what the poster looks like.');
  const boards = existsSync(boardsRoot) ? readdirSync(boardsRoot) : [];
  console.log('boards', boards, boards.map((one) => readdirSync(join(boardsRoot, one))));
  check(boards.length > 0, 'Claude made a board');
  const dir = join(boardsRoot, boards[0]);
  const layout = JSON.parse(readFileSync(join(dir, 'board.json'), 'utf8'));
  console.log(JSON.stringify(layout.items?.map((item: { kind: string; w: number; h: number }) => [item.kind, item.w, item.h])));
  check(layout.items.some((item: { kind: string; w: number; h: number }) => item.kind === 'frame' && item.w === 1080 && item.h === 1350), 'the board holds a 1080x1350 frame');

  await page.locator('[data-testid=board-row]').first().click();
  const frame = page.locator('[data-testid=canvas-frame]').first();
  await frame.waitFor({ timeout: 30000 });
  await page.locator('[data-testid=board-fit]').click();
  await frame.locator('iframe').waitFor({ timeout: 30000 });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: join(SHOTS, 'frame-poster-on-board.png') });

  const centre = (await frame.boundingBox())!;
  await page.mouse.click(centre.x + centre.width / 2, centre.y + centre.height / 2);
  await page.waitForTimeout(300);
  await page.mouse.dblclick(centre.x + centre.width / 2, centre.y + centre.height / 2);
  await page.waitForTimeout(500);
  await page.mouse.click(centre.x + centre.width * PICK_AT[0], centre.y + centre.height * PICK_AT[1]);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(SHOTS, 'frame-inner-selected-properties.png') });
  check((await page.locator('[data-testid=board-frame-pick]').count()) === 1, 'a click inside selects an element of the poster');
  check((await page.locator('[data-testid=breakpoint-badge]').count()) === 0, 'Properties shows no breakpoint inside a frame');

  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(700);
  await page.locator('[data-testid=board-export-1]').click();
  await page.waitForTimeout(6000);
  const exportsDir = join(dir, 'exports');
  const names = existsSync(exportsDir) ? readdirSync(exportsDir) : [];
  console.log('exports', names);
  check(names.length > 0, 'the PNG export exists');
  names[0] && copyFileSync(join(exportsDir, names[0]), join(SHOTS, 'frame-poster-export.png'));

  const css = readdirSync(dir).filter((name) => /\.(css|tsx)$/.test(name)).map((name) => readFileSync(join(dir, name), 'utf8')).join('\n');
  check(!css.includes('@media (min-width: 1024px)'), 'no breakpoint was written into the frame files');

  await app.close();
  closed = true;
  const again = await launch();
  await again.page.locator('[data-testid=board-row]').first().click();
  await again.page.locator('[data-testid=canvas-frame] iframe').first().waitFor({ timeout: 40000 }).then(() => check(true, 'the poster is still there after a relaunch'), () => check(false, 'the poster is still there after a relaunch'));
  await again.page.waitForTimeout(3000);
  await again.app.close().catch(() => undefined);
} finally {
  closed || (await app.close().catch(() => undefined));
}

console.log(failures.length ? `FAILED: ${failures.join(' | ')}` : 'ALL OK');
process.exit(failures.length ? 1 : 0);
