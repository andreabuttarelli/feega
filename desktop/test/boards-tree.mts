import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';
import { frameSource } from '../../packages/boards/src/frame';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const SHOTS = process.env.SHOTS_DIR ?? join(homedir(), 'Documents/feega-videos/boards');
mkdirSync(SHOTS, { recursive: true });

const dir = join(project, '.feega/boards/tree');
mkdirSync(dir, { recursive: true });
const frame = (id: string, x: number, source: string) => {
  writeFileSync(join(dir, `${id}.tsx`), source);

  return { id, kind: 'frame', x, y: 0, w: 1080, h: 1350, author: null, source: `${id}.tsx` };
};
const items = [frame('good', 0, frameSource({ w: 1080, h: 1350 })), frame('broken', 1200, 'export default function P() { return <div><h1>oops</div>; }'), frame('other', 2400, frameSource({ w: 1080, h: 1350 }))];
writeFileSync(join(dir, 'board.json'), JSON.stringify({ title: 'Tree', items }));

const failures: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};

const userData = mkdtempSync(join(tmpdir(), 'boards-tree-user-'));
writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [project], skipped: true }));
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
  await p.waitForTimeout(6000);
  await p.getByText('skip', { exact: true }).click({ timeout: 2000 }).catch(() => undefined);
  await p.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  await p.locator('[data-testid=flows-mode]').click();
  await p.locator('[data-testid=boards-list]').waitFor();
  await p.locator('[data-testid=board-row]').first().click();
  const rows = p.locator('[data-testid=board-items] [role=treeitem]');
  await rows.first().waitFor();
  await p.waitForTimeout(500);
  check((await p.locator('[data-testid=layer-state][data-state=failed]').count()) === 1, 'the broken frame shows its own failed state');
  check((await p.locator('[data-testid=board-items] [role=treeitem][aria-expanded]', { hasText: 'Frame' }).count()) === 2, 'the two good frames have their elements without expanding anything');
  await p.screenshot({ path: join(SHOTS, 'tree-broken-item.png') });

  const stack = p.locator('[data-testid=board-items] [role=treeitem]', { hasText: 'Stack' }).first();
  await stack.locator('.twist').click();
  const headline = p.locator('[data-testid=board-items] [role=treeitem]', { hasText: 'Headline' }).first();
  await headline.waitFor();
  check(true, 'the nested rows appear under their parent');

  await headline.click();
  await p.locator('[data-testid=board-frame-pick]').waitFor({ timeout: 40000 }).then(() => check(true, 'a row click mounts the frame and selects the element on the canvas'), () => check(false, 'a row click mounts the frame and selects the element on the canvas'));
  await p.waitForTimeout(1500);
  check(((await headline.getAttribute('aria-selected')) ?? '') === 'true', 'the clicked row stays selected after the live tree replaces the file tree');
  await p.screenshot({ path: join(SHOTS, 'tree-open-inside-frame.png') });

  const para = p.locator('[data-testid=board-items] [role=treeitem]', { hasText: 'One line' }).first();
  await para.hover();
  await p.waitForTimeout(600);
  check((await p.locator('[data-testid=board-frame-lit]').count()) === 1, 'hovering a row outlines the element on the canvas');

  await app.process().pid;
} finally {
  await app.close().catch(() => undefined);
}
void copyFileSync;
console.log(failures.length ? `FAILED: ${failures.join('; ')}` : 'ALL OK');
process.exit(failures.length ? 1 : 0);
