import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const CLI = join(DESKTOP, '..', 'npx/dist/cli.cjs');
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-videos/boards');
const TURN_TIMEOUT_MS = 240_000;
mkdirSync(SHOTS, { recursive: true });
const userData = mkdtempSync(join(tmpdir(), 'boards-agent-user-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));
const mcpConfig = join(userData, 'mcp.json');
writeFileSync(mcpConfig, JSON.stringify({ mcpServers: { feega: { command: 'node', args: [CLI, 'mcp'], env: { FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } } } }));

const failures: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};

const turn = (prompt: string) => {
  const run = spawnSync('claude', ['-p', prompt, '--mcp-config', mcpConfig, '--strict-mcp-config', '--allowedTools', 'mcp__feega', '--output-format', 'text', '--max-turns', '8'], { cwd: project, encoding: 'utf8', timeout: TURN_TIMEOUT_MS, env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
  console.log('--- claude says:', (run.stdout ?? '').trim().slice(0, 600), run.stderr?.slice(0, 300) ?? '');

  return run.stdout ?? '';
};

const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
console.log('pid', app.process().pid);

async function editor(): Promise<Page> {
  for (let i = 0; i < 80; i++) {
    const found = app.context().pages().find((one) => isEditorUrl(one.url()));
    if (found) {
      return found;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('no editor page');
}

try {
  await app.firstWindow();
  const page = await editor();
  await page.waitForTimeout(6000);
  await page.getByText('skip', { exact: true }).click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  await page.locator('[data-testid=flows-mode]').click();
  await page.locator('[data-testid=boards-list]').waitFor();

  turn('Using only the feega MCP tool feega_boards: create a board titled "Agent notes", then add a text item saying "Ship the pricing page" at x=-400 y=-120 and a doc item with markdown "# Plan\\n- cut the plans to three". Reply with the board id.');
  await page.waitForTimeout(2500);
  const dir = join(project, '.feega/boards/agent-notes');
  check(existsSync(join(dir, 'board.json')), 'the agent created the board folder');
  const files = existsSync(dir) ? readdirSync(dir) : [];
  check(files.some((name) => name.endsWith('.txt')) && files.some((name) => name.endsWith('.md')), `the agent items are files: ${files.join(', ')}`);
  const layout = existsSync(join(dir, 'board.json')) ? JSON.parse(readFileSync(join(dir, 'board.json'), 'utf8')) : { items: [] };
  check(layout.items.some((item: { x: number; author: string }) => item.x === -400 && item.author), 'the text sits at the position asked, with an author');
  await page.locator('[data-testid=boards-list]').getByText('Agent notes').click();
  await page.locator('[data-testid=board-item]').first().waitFor({ timeout: 5000 });
  check((await page.locator('[data-testid=board-item]').count()) === 2, 'the open UI shows both agent items');
  await page.locator('[data-testid=board-fit]').click();
  await page.waitForTimeout(600);

  turn('Using only the feega MCP tool feega_boards with action screenshot: take a screenshot of the board "agent-notes". Say in one sentence what is on it.');
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(SHOTS, '5-board-made-by-claude.png') });
  check(true, 'screenshot taken');
} finally {
  const pid = app.process().pid;
  await app.close().catch(() => undefined);
  console.log('closed', pid);
}

console.log(failures.length ? `FAILED: ${failures.join(' | ')}` : 'ALL OK');
process.exit(failures.length ? 1 : 0);
