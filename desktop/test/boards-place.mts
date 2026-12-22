import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';
import { isEditorUrl } from './editor-url.ts';

const DESKTOP = process.env.DESKTOP ?? fileURLToPath(new URL('..', import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const project = process.env.PROJECT!;
const SHOTS = process.env.SHOTS_DIR!;
const TURN_MS = 240_000;
mkdirSync(SHOTS, { recursive: true });

const dir = join(project, '.feega/boards/plan');
mkdirSync(dir, { recursive: true });
const seeds = [
  ['a', 'Pricing goals', -500, -100],
  ['b', 'Ship in January', -500, 60],
  ['c', 'Ask the team', -500, 220]
] as const;
const items = seeds.map(([id, content, x, y]) => {
  writeFileSync(join(dir, `${id}.txt`), content);

  return { id, kind: 'text', x, y, w: 240, h: 100, author: null, source: `${id}.txt` };
});
writeFileSync(join(dir, 'board.json'), JSON.stringify({ title: 'Plan', items }));

const failures: string[] = [];
const check = (ok: boolean, label: string) => {
  console.log(ok ? 'ok  ' : 'FAIL', label);
  ok || failures.push(label);
};
type Row = { id: string; x: number; y: number; w: number; h: number; kind: string };
const rows = () => (JSON.parse(readFileSync(join(dir, 'board.json'), 'utf8')) as { items: Row[] }).items;
const overlaps = (a: Row, b: Row) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const userData = mkdtempSync(join(tmpdir(), 'bj3-place-'));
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
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.focus());
  await p.bringToFront();
  await p.waitForTimeout(6000);
  await p.getByText('skip', { exact: true }).click({ timeout: 2000 }).catch(() => undefined);
  await p.locator('[data-testid=agent-import-ask-later]').click({ timeout: 2000 }).catch(() => undefined);
  await p.locator('[data-testid=flows-mode]').click();
  await p.locator('[data-testid=board-row]').first().click();
  await p.locator('[data-testid=board-item]').first().waitFor();
  await p.locator('[data-testid=rail-agent]').first().click({ timeout: 90_000 });
  await p.locator('[data-testid=ai-panel]').waitFor({ timeout: 60_000 });
  await p.waitForTimeout(4000);

  const ask = async (text: string) => {
    await p.locator('[data-testid=ai-input]').fill(text);
    await p.locator('[data-testid=ai-send]').click();
    await p.locator('[data-testid=ai-cancel]').waitFor({ timeout: 60_000 }).catch(() => undefined);
    await p.locator('[data-testid=ai-cancel]').waitFor({ state: 'detached', timeout: TURN_MS });
    await p.waitForTimeout(1500);
  };

  await ask('Use feega_boards only. On the board "plan": write a short plan as a doc next to these. Name the doc in your answer.');
  const first = rows();
  const doc = first.find((one) => one.kind === 'doc');
  check(Boolean(doc), `a doc was added (${first.map((one) => one.id).join(',')})`);
  check(first.every((one, i) => first.slice(i + 1).every((other) => !overlaps(one, other))), 'nothing covers anything after the doc');
  check(Boolean(doc) && doc!.x > -500 + 240 - 1 && doc!.x < 400 && Math.abs(doc!.y - -100) < 400, `the doc sits near the three items (x=${doc?.x}, y=${doc?.y})`);
  await p.screenshot({ path: join(SHOTS, 'place-1-doc.png') });

  await ask('Use feega_boards only. On the board "plan": add the home page (route /) on a phone next to the doc. Name it in your answer.');
  const second = rows();
  const view = second.find((one) => one.kind === 'view');
  check(Boolean(view), 'an app view was added');
  check(second.every((one, i) => second.slice(i + 1).every((other) => !overlaps(one, other))), 'nothing covers anything after the view');
  check(Boolean(view && doc) && view!.x >= doc!.x + doc!.w - 1, `the phone sits to the right of the doc (view x=${view?.x}, doc right=${doc ? doc.x + doc.w : '?'})`);
  await p.screenshot({ path: join(SHOTS, 'place-2-view.png') });

  const chips = p.locator('.link-chip[data-kind=element]');
  const count = await chips.count();
  check(count >= 2, `the answers carry item links (${count})`);
  for (const [at, id] of [[0, doc?.id], [count - 1, view?.id]] as const) {
    if (!id || count === 0) {
      continue;
    }
    await p.locator('[data-testid=board-fit]').click().catch(() => undefined);
    await chips.nth(at).click();
    await p.waitForTimeout(1500);
    const on = p.locator(`[data-testid=board-item][data-item="${id}"]`);
    const selected = ((await on.getAttribute('class')) ?? '').includes('on');
    const box = await on.boundingBox();
    const win = await p.evaluate(() => ({ width: innerWidth, height: innerHeight }));
    check(selected, `link ${at} selects ${id}`);
    check(Boolean(box) && box!.x >= 0 && box!.y >= 0 && box!.x + box!.width <= win.width + 2 && box!.y + box!.height <= win.height + 2, `link ${at} brings ${id} into view (${JSON.stringify(box)})`);
    await p.screenshot({ path: join(SHOTS, `place-3-link-${at}.png`) });
  }
} finally {
  const pid = app.process().pid;
  await app.close().catch(() => undefined);
  console.log('closed', pid);
}
console.log(failures.length ? `FAILED: ${failures.join(' | ')}` : 'ALL OK');
process.exit(failures.length ? 1 : 0);
