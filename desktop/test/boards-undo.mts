import { spawnSync } from 'node:child_process';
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
const TURN_MS = 240_000;
mkdirSync(SHOTS, { recursive: true });

const dir = join(project, '.feega/boards/plan');
mkdirSync(dir, { recursive: true });
const items = Array.from({ length: 8 }, (_, i) => {
  const id = `t${i}`;
  writeFileSync(join(dir, `${id}.txt`), `Note ${i}`);

  return { id, kind: 'text', x: (i % 4) * 300 - 600, y: Math.floor(i / 4) * 200 - 150, w: 240, h: 100, author: null, source: `${id}.txt` };
});
writeFileSync(join(dir, 'board.json'), JSON.stringify({ title: 'Plan', items }));

const failures: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};
type Row = { id: string; x: number; y: number; kind: string };
const rows = () => (JSON.parse(readFileSync(join(dir, 'board.json'), 'utf8')) as { items: Row[] }).items;

const userData = mkdtempSync(join(tmpdir(), 'bj4-undo-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));
const mcpConfig = join(userData, 'mcp.json');
writeFileSync(mcpConfig, JSON.stringify({ mcpServers: { feega: { command: 'node', args: [CLI, 'mcp'], env: { FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } } } }));
const turn = (prompt: string) => {
  const run = spawnSync('claude', ['-p', prompt, '--mcp-config', mcpConfig, '--strict-mcp-config', '--allowedTools', 'mcp__feega', '--output-format', 'text', '--max-turns', '8'], { cwd: project, encoding: 'utf8', timeout: TURN_MS, env: { ...process.env, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' } });
  console.log('--- claude says:', (run.stdout ?? '').trim().slice(0, 400));
};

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
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.focus());
  await p.bringToFront();
  await p.waitForTimeout(6000);
  await p.getByText('skip', { exact: true }).click({ timeout: 2000 }).catch(() => undefined);
  await p.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  await p.locator('[data-testid=flows-mode]').click();
  await p.locator('[data-testid=board-row]').first().click();
  await p.locator('[data-testid=board-item]').first().waitFor();
  await p.locator('[data-testid=board-fit]').click();
  await p.waitForTimeout(800);

  const first = p.locator('[data-testid=board-item][data-item=t0]');
  const box = (await first.boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await p.mouse.move(cx, cy);
  await p.mouse.down();
  await p.mouse.move(cx + 40, cy + 80, { steps: 8 });
  await p.mouse.move(cx + 80, cy + 160, { steps: 8 });
  await p.mouse.up();
  await p.waitForTimeout(1500);
  const moved = rows().find((one) => one.id === 't0')!;
  check(moved.x !== items[0].x || moved.y !== items[0].y, `t0 moved on disk (${moved.x},${moved.y})`);

  turn('Use feega_boards only. On the board "plan": add a doc with a two line plan. Name it in your answer.');
  await p.waitForTimeout(2500);
  const doc = rows().find((one) => one.kind === 'doc');
  check(Boolean(doc), 'Claude added a document');
  await p.screenshot({ path: join(SHOTS, 'undo-1-before.png') });

  await p.keyboard.press('Meta+z');
  await p.waitForTimeout(1800);
  const after = rows();
  const t0 = after.find((one) => one.id === 't0')!;
  check(t0.x === items[0].x && t0.y === items[0].y, `undo put t0 back (${t0.x},${t0.y})`);
  check(Boolean(doc) && after.some((one) => one.id === doc!.id), 'the document Claude added is still there');
  check(after.length === 9, `9 items on disk (${after.length})`);
  await p.screenshot({ path: join(SHOTS, 'undo-2-after-undo.png') });

  await p.keyboard.press('Meta+Shift+z');
  await p.waitForTimeout(1800);
  const again = rows();
  const t0b = again.find((one) => one.id === 't0')!;
  check(t0b.x === moved.x && t0b.y === moved.y && again.length === 9, 'redo moves t0 again and keeps the document');
  await p.screenshot({ path: join(SHOTS, 'undo-3-after-redo.png') });
} finally {
  const pid = app.process().pid;
  await app.close().catch(() => undefined);
  console.log('closed', pid);
}
console.log(failures.length ? `FAILED: ${failures.join(' | ')}` : 'ALL OK');
process.exit(failures.length ? 1 : 0);
