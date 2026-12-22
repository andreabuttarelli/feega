process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { _electron, type Page } from 'playwright';
import { openDesign, skipOnboarding } from '../../npx/test/intro.mjs';
import { createVariant, writeOverride } from '../../packages/source-map/src/variants-store.ts';
import { ProposalState } from '../../inspect/src/host/proposals/proposal.ts';
import { saveProposal } from '../../inspect/src/host/proposals/proposal-store.ts';
import { isEditorUrl } from './editor-url.ts';

enum Scenario {
  Zero = 'zero',
  One = 'one',
  Many = 'many',
  LongTitle = 'long',
  Stale = 'stale',
  Run = 'run'
}

const SIZES: [number, number][] = [[1280, 720], [1440, 864], [1920, 1080], [1000, 700]];
const LONG_TITLE = 'Rework the whole pricing section so that the three plan cards share one baseline, one radius, one shadow and the same spacing rhythm as the hero, then tighten the footer';
const AGENT = 'Designer';
const RECT_WAIT_MS = 1500;
const CSS = 'src/App.module.css';
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const electronPath: string = createRequire(import.meta.url)('electron');
const scenario = (process.env.SCENARIO ?? Scenario.Many) as Scenario;
const SHOTS = process.env.SHOTS_DIR ?? join(here('../../'), 'overview-deck-shots');
const LABEL = process.env.LABEL ?? 'after';
const BASE = join(realpathSync(tmpdir()), `fod-${scenario}`);
const userData = join(BASE, 'user');
const root = join(BASE, 'site');
const runsDir = join(BASE, 'r');
mkdirSync(SHOTS, { recursive: true });
rmSync(BASE, { recursive: true, force: true });
mkdirSync(userData, { recursive: true });
mkdirSync(runsDir, { recursive: true });
cpSync(here('../../inspect/test/fixtures/react-css'), root, { recursive: true });
symlinkSync(here('../../inspect/test/fixtures/node_modules'), join(root, 'node_modules'));
writeFileSync(join(root, 'src/App.jsx'), readFileSync(join(root, 'src/App.jsx'), 'utf8').replace("import { ArrowRight } from 'lucide-react';", 'const ArrowRight = () => null;'));

const git = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, stdio: 'pipe', env: { ...process.env, GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t' } });
const start = readFileSync(join(root, CSS), 'utf8');
const swap = (text: string, from: string, to: string) => text.replace(from, to);
const bolder = (text: string) => swap(text, 'font-size: 48px;\n  font-weight: 500;', 'font-size: 72px;\n  font-weight: 800;');
const softer = (text: string) => swap(text, 'border-radius: 8px;\n  background: #f8fafc;', 'border-radius: 24px;\n  background: #fff7ed;');
const quieter = (text: string) => swap(text, 'font-size: 14px;\n  color: #64748b;\n}\n\n.topics', 'font-size: 12px;\n  color: #94a3b8;\n}\n\n.topics');
const smaller = (text: string) => swap(text, 'font-size: 48px;\n  font-weight: 500;', 'font-size: 28px;\n  font-weight: 500;');

const OFFERS: Record<Scenario, [string, string, (t: string) => string][]> = {
  [Scenario.Zero]: [],
  [Scenario.One]: [['p1', 'Bigger, bolder headline', bolder]],
  [Scenario.Many]: [['p1', 'Bigger, bolder headline', bolder], ['p2', 'Softer cards', softer], ['p3', 'Quieter footer', quieter], ['p4', 'Smaller headline', smaller]],
  [Scenario.LongTitle]: [['p1', LONG_TITLE, softer], ['p2', 'Quieter footer', quieter]],
  [Scenario.Stale]: [['p1', 'Smaller headline', smaller], ['p2', 'Softer cards', softer]],
  [Scenario.Run]: []
};

function seedRun() {
  git(root, 'init', '-q', '-b', 'main');
  writeFileSync(join(root, '.gitignore'), 'node_modules\n');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'base');
  const id = 'run1';
  const home = join(dirname(root), '.feega-worktrees', id);
  const branch = `feega/agent-${id}`;
  mkdirSync(dirname(home), { recursive: true });
  git(root, 'worktree', 'add', '-q', '-b', branch, home, 'HEAD');
  writeFileSync(join(home, CSS), softer(start));
  const base = git(root, 'rev-parse', 'HEAD').toString().trim();
  const summary = '## Softer cards\n\nRounded the plan cards and warmed their background so they read as one group.\n\n- radius 8px to 24px\n- background to a warm tint';
  writeFileSync(join(runsDir, `${id}.run.json`), JSON.stringify({ id, project: root, chat: 'chat1', agent: AGENT, prompt: 'Make the cards softer', status: 'review', summary, plan: [], note: null, pr: null, checkout: { id, dir: home, home, branch, base } }));
}

scenario === Scenario.Run && seedRun();

writeFileSync(join(userData, 'settings.json'), JSON.stringify({ openDirs: [root], skipped: true }));
const app = await _electron.launch({
  executablePath: electronPath,
  args: [here('..'), `--user-data-dir=${userData}`, root],
  env: { ...process.env, FEEGA_RUNS_DIR: runsDir, FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1', PATH: `${dirname(process.execPath)}:${process.env.PATH}` }
});
console.log('electron pid', app.process().pid);

const until = async (what: string, check: () => Promise<boolean>, ms = 60_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await check().catch(() => false)) {
      return;
    }
    await new Promise((done) => setTimeout(done, 250));
  }
  throw new Error(`timed out waiting for ${what}`);
};

try {
  await app.firstWindow();
  let editor: Page | null = null;
  await until('the editor view', async () => {
    editor = app.context().pages().find((each) => isEditorUrl(each.url())) ?? null;

    return editor !== null;
  }, 120_000);
  const page = editor!;
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.focus()));
  await page.bringToFront();
  await page.waitForTimeout(6000);
  await skipOnboarding(page);
  await page.locator('[data-testid=pages-canvas]').waitFor({ timeout: 120_000 });
  await openDesign(page);
  await skipOnboarding(page);

  let tick = 0;
  for (const [id, line, change] of OFFERS[scenario]) {
    const made = await createVariant(root, { name: line, routes: ['/'] });
    await writeOverride(root, made.id, CSS, change(start));
    await saveProposal(root, { id, agent: AGENT, project: 'site', route: '/', line, variant: made.id, signal: { kind: 'manual', fingerprint: made.id }, state: ProposalState.Ready, at: `2026-12-22T10:00:0${++tick}.000Z` });
  }
  scenario === Scenario.Stale && writeFileSync(join(root, CSS), swap(start, 'font-size: 48px;', 'font-size: 50px;'));

  const dismiss = page.locator('[data-testid=agent-import-ask-later]');
  (await dismiss.count()) > 0 && (await dismiss.click().catch(() => undefined));

  const open = async () => {
    await page.locator('[data-testid=rail-swipe]').click();
    await page.locator('[data-testid=swipe-overlay]').waitFor({ timeout: 30_000 });
  };
  await open();
  const expectCard = scenario !== Scenario.Zero;
  expectCard && (await page.locator('[data-testid=review-card].front').waitFor({ timeout: 60_000 }));
  const framed = scenario !== Scenario.Run && expectCard;
  framed && (await until('after frame', async () => (await page.locator('[data-testid=review-after], [data-testid=review-which]').count()) > 0));

  const rect = async (selector: string) => page.locator(selector).first().evaluate((el) => {
    const r = el.getBoundingClientRect();

    return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) };
  }, undefined, { timeout: RECT_WAIT_MS }).catch(() => null);

  for (const [width, height] of SIZES) {
    await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows().forEach((w) => w.setContentSize(size[0], size[1])), [width, height]);
    await page.waitForTimeout(1800);
    await page.locator('.swipe .body').evaluate((el) => (el.scrollTop = 0));
    const actionsBox = await rect('.stage .actions');
    const header = await rect('[data-testid=swipe-overlay] header');
    const title = await rect('[data-testid=review-card].front .card-title');
    const dialog = await rect('[data-testid=swipe-overlay]');
    const stage = await rect('.stage');
    const deck = await rect('[data-testid=review-deck]');
    const rows = await page.locator('.swipe .body').evaluate((el) => getComputedStyle(el).gridTemplateRows);
    const panels = await page.locator('.swipe .panel').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; }));
    const overlaps = actionsBox ? panels.filter((p) => p.top < actionsBox.bottom && p.bottom > actionsBox.top && p.left < actionsBox.right && p.right > actionsBox.left).length : 0;
    const visible = actionsBox && header && dialog ? actionsBox.bottom <= dialog.bottom && actionsBox.bottom <= height && (title?.top ?? 0) >= header.bottom : null;
    console.log(JSON.stringify({ scenario, label: LABEL, size: `${width}x${height}`, actionsBox, header: header?.bottom, title: title?.top, dialogBottom: dialog?.bottom, overlaps, fitsWithoutScroll: visible, stage, deck, rows }));
    await page.screenshot({ path: join(SHOTS, `${LABEL}-${scenario}-${width}x${height}.png`) });
  }

  if (scenario === Scenario.Many) {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.setContentSize(1280, 720)));
    await page.waitForTimeout(1200);
    await page.locator('[data-testid=review-later]').click();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: join(SHOTS, `${LABEL}-${scenario}-next-card-1280x720.png`) });
    const header = await rect('[data-testid=swipe-overlay] header');
    const title = await rect('[data-testid=review-card].front .card-title');
    console.log(JSON.stringify({ afterNext: { header: header?.bottom, title: title?.top } }));
  }
  console.log('RESULT ok');
} catch (error) {
  console.log('RESULT failed:', error);
  process.exitCode = 1;
} finally {
  await app.close().catch(() => undefined);
}
