import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const CLI = join(DESKTOP, '..', 'npx/dist/cli.cjs');
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const SHOTS = process.env.SHOTS_DIR!;
const TURN_TIMEOUT_MS = 240_000;
mkdirSync(SHOTS, { recursive: true });

const dir = join(project, '.feega/boards/work');
mkdirSync(dir, { recursive: true });
const seeds = [
  ['t1', 'text', 'txt', 'Alpha', -600, -300],
  ['t2', 'text', 'txt', 'Bravo', -200, -300],
  ['t3', 'text', 'txt', 'Charlie', 200, -300],
  ['t4', 'text', 'txt', 'Delta', 600, -300],
  ['d1', 'doc', 'md', '# Notes\nfirst version', -600, 100],
  ['d2', 'doc', 'md', '# Other\nuntouched', -100, 100],
  ['d3', 'doc', 'md', '# Third\nuntouched', 400, 100],
  ['l1', 'link', 'json', '{"url":"https://feega.app"}', 900, 100]
] as const;
const layoutFile = join(dir, 'board.json');
const items = seeds.map(([id, kind, ext, content, x, y]) => {
  writeFileSync(join(dir, `${id}.${ext}`), content);

  return { id, kind, x, y, w: kind === 'doc' ? 360 : 240, h: kind === 'doc' ? 240 : 100, author: null, source: `${id}.${ext}` };
});
writeFileSync(layoutFile, JSON.stringify({ title: 'Work', items }));

const failures: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};
type Row = { id: string; x: number; y: number; kind: string; name?: string; source: string };
const layout = () => JSON.parse(readFileSync(layoutFile, 'utf8')) as { items: Row[] };
const read = (file: string) => readFileSync(join(dir, file), 'utf8');

const userData = mkdtempSync(join(tmpdir(), 'bj3-user-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));
writeFileSync(join(userData, 'mcp.json'), JSON.stringify({ mcpServers: { feega: { command: 'node', args: [CLI, 'mcp'], env: { FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } } } }));

const claude = (prompt: string) =>
  new Promise<string>((done) => {
    const child = spawn('claude', ['-p', prompt, '--mcp-config', join(userData, 'mcp.json'), '--strict-mcp-config', '--allowedTools', 'mcp__feega', '--output-format', 'text', '--max-turns', '10'], { cwd: project, env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
    let out = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    const timer = setTimeout(() => child.kill(), TURN_TIMEOUT_MS);
    child.on('close', () => {
      clearTimeout(timer);
      console.log('--- claude says:', out.trim().slice(0, 500));
      done(out);
    });
  });

const app = await _electron.launch({ executablePath: electronPath, args: [DESKTOP, '--user-data-dir=' + userData, project], env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
console.log('pid', app.process().pid);
try {
  await app.firstWindow();
  let page: Page | undefined;
  for (let i = 0; i < 120 && !page; i++) {
    page = app.context().pages().find((one) => isEditorUrl(one.url()));
    page ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
  }
  const p = page!;
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.focus());
  await p.bringToFront();
  await p.waitForTimeout(6000);
  await p.getByText('skip', { exact: true }).click({ timeout: 2000 }).catch(() => undefined);
  await p.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  await p.locator('[data-testid=flows-mode]').click();
  await p.locator('[data-testid=boards-list]').waitFor();
  await p.locator('[data-testid=board-row]').first().click();
  await p.locator('[data-testid=board-item]').first().waitFor();
  await p.locator('[data-testid=board-fit]').click();
  await p.waitForTimeout(800);
  const byText = (text: string) => p.locator('[data-testid=board-item]', { hasText: text }).first();

  const only = process.env.ONLY ?? 'ABC';
  if (only.includes('A')) {
  console.log('=== A: Claude adds a doc and an app view while the user moves, edits and deletes');
  const adding = claude('Using only the feega_boards MCP tool: on the board "work" add a doc with the markdown "# Claude plan\\n- one" using action add, then add an app view of the route / on a phone using action add_view. Reply done.');
  const bravo = (await byText('Bravo').boundingBox())!;
  await p.mouse.move(bravo.x + 10, bravo.y + 10);
  await p.mouse.down();
  await p.mouse.move(bravo.x + 10, bravo.y + 110, { steps: 8 });
  await p.mouse.up();
  await byText('Charlie').dblclick();
  await p.keyboard.press('Meta+a');
  await p.keyboard.type('Charlie edited');
  await p.keyboard.press('Escape');
  await byText('Delta').click();
  await p.keyboard.press('Backspace');
  await adding;
  await p.waitForTimeout(1500);
  const a = layout();
  const ids = a.items.map((one) => one.id);
  const bravoY = a.items.find((one) => one.id === 't2')?.y;
  check(ids.length === 9, `9 items: 8 - 1 deleted + 2 by Claude (got ${ids.length}: ${ids.join(',')})`);
  check(!ids.includes('t4'), 'deleted item stays deleted');
  check(bravoY !== undefined && bravoY > -300, `moved item stays moved (y=${bravoY})`);
  check(read('t3.txt') === 'Charlie edited', `edited text saved (${read('t3.txt')})`);
  check(a.items.some((one) => one.kind === 'view') && a.items.some((one) => one.kind === 'doc' && !['d1', 'd2', 'd3'].includes(one.id)), 'Claude doc and view are there');
  await p.waitForTimeout(800);
  check((await p.locator('[data-testid=board-item]').count()) === ids.length, 'UI shows the same item count as the file');
  await p.screenshot({ path: join(SHOTS, 'a-after-concurrent.png') });

  }
  if (only.includes('B')) {
  console.log('=== B: Claude rewrites a doc while the user types in it');
  await byText('first version').dblclick({ timeout: 8000 });
  await p.screenshot({ path: join(SHOTS, 'b-editing.png') });
  console.log('editor count', await p.locator('[data-testid=board-doc-edit]').count());
  await p.keyboard.press('Meta+a');
  await p.keyboard.type('# Notes\nmy typing starts', { delay: 30 });
  const rewriting = claude('Using only the feega_boards MCP tool, action update: on board "work" set the content of item d1 to "# Notes\\nrewritten by Claude". Reply done.');
  for (let i = 0; i < 40; i++) {
    await p.keyboard.type(' more', { delay: 60 });
  }
  await rewriting;
  await p.keyboard.type(' and still typing', { delay: 60 });
  await p.keyboard.press('Escape');
  await p.waitForTimeout(2500);
  const b = layout();
  console.log('items now', b.items.map((one) => `${one.id}:${one.name ?? ''}`).join(' | '));
  const docs = b.items.filter((one) => one.kind === 'doc').map((one) => read(one.source));
  check(docs.some((text) => text.includes('rewritten by Claude')), 'Claude version survived somewhere');
  check(docs.some((text) => text.includes('my typing starts')), 'user version survived somewhere');
  check(b.items.some((one) => (one.name ?? '').includes('other version')), 'the other version is kept as its own named item');
  await p.screenshot({ path: join(SHOTS, 'b-after-rewrite.png') });

  }
  if (only.includes('C')) {
  console.log('=== C: same board in a second window');
  await app.evaluate(({ BrowserWindow }, url) => new BrowserWindow({ width: 1280, height: 800 }).loadURL(url), p.url());
  let second: Page | undefined;
  for (let i = 0; i < 60 && !second; i++) {
    second = app.windows().find((one) => one !== p && isEditorUrl(one.url()));
    second ?? (await new Promise((resolve) => setTimeout(resolve, 500)));
  }
  if (!second) {
    throw new Error('no second window');
  }
  await second.waitForTimeout(6000);
  await second.locator('[data-testid=flows-mode]').click().catch(() => undefined);
  await second.locator('[data-testid=board-row]').first().click().catch(() => undefined);
  await second.locator('[data-testid=board-item]').first().waitFor().catch(() => undefined);
  await second.locator('[data-testid=board-fit]').click().catch(() => undefined);
  const beforeC = layout().items.length;
  await p.bringToFront();
  const one = (await byText('Alpha').boundingBox())!;
  await p.mouse.move(one.x + 10, one.y + 10);
  await p.mouse.down();
  await p.mouse.move(one.x + 10, one.y + 120, { steps: 6 });
  await p.mouse.up();
  await p.waitForTimeout(800);
  await second.bringToFront();
  await second.locator('[data-testid=board-fit]').click();
  await second.waitForTimeout(800);
  await second.screenshot({ path: join(SHOTS, 'c-second-before-edit.png') });
  await second.locator('[data-testid=board-item]', { hasText: 'Alpha' }).first().dblclick({ force: true });
  await second.keyboard.press('Meta+a');
  await second.keyboard.type('Alpha from window two');
  await second.keyboard.press('Escape');
  await second.waitForTimeout(1500);
  const c = layout();
  check(c.items.length === beforeC, `no item lost or doubled across two windows (${beforeC} -> ${c.items.length})`);
  check(read('t1.txt') === 'Alpha from window two', 'window two edit saved');
  check(c.items.find((row) => row.id === 't1')!.y > -300, `window one move kept (y=${c.items.find((row) => row.id === 't1')!.y})`);
  await second.screenshot({ path: join(SHOTS, 'c-second-window.png') });
  }
} finally {
  const pid = app.process().pid;
  await app.close().catch(() => undefined);
  console.log('closed', pid);
}
console.log(failures.length ? `FAILED: ${failures.join(' | ')}` : 'ALL OK');
process.exit(failures.length ? 1 : 0);
