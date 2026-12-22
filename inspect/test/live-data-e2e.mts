process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import { spawn, type ChildProcess } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from '@playwright/test';
import { skipOnboarding } from '../../npx/test/intro.mjs';
import { dashboardStore } from '../src/host/data/dashboard-store.ts';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const CLI = here('../../npx/dist/cli.cjs');
const MODULES = process.env.FIXTURE_MODULES!;
const PORT = Number(process.env.EDITOR_PORT ?? 4747);
const READY_MS = 120_000;
const NEVER_MS = Number(process.env.NEVER_MS ?? 6000);
const POLL_MS = 20;

const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'live-data-')));
const root = join(scratch, 'site');
cpSync(here('./fixtures/markdown-posts'), root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
mkdirSync(join(scratch, 'home'));

const env = { ...process.env, HOME: join(scratch, 'home'), FEEGA_SETTINGS_FILE: join(scratch, 'settings.json'), FEEGA_STOP_ON_STDIN_END: '1', FEEGA_TELEMETRY: '0', DO_NOT_TRACK: '1' };
writeFileSync(join(scratch, 'settings.json'), '{}');

let cli: ChildProcess | null = null;
const cliLog: string[] = [];

function startCli(): Promise<string> {
  cli = spawn(process.execPath, [CLI, root, '--port', String(PORT), '--no-open'], { stdio: ['pipe', 'pipe', 'pipe'], env, cwd: scratch });

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`the editor did not start:\n${cliLog.join('')}`)), READY_MS);
    cli!.stdout!.on('data', (data: Buffer) => {
      cliLog.push(data.toString());
      const found = data.toString().match(/editor ready on (https?:\/\/\S+)/);
      found && (clearTimeout(timer), resolve(found[1]));
    });
    cli!.stderr!.on('data', (data: Buffer) => cliLog.push(data.toString()));
    cli!.once('exit', () => (clearTimeout(timer), reject(new Error(`the editor exited:\n${cliLog.join('')}`))));
  });
}

const rows: string[] = [];

async function appears(page: Page, label: string, selector: string, write: () => Promise<unknown> | void, gone = false) {
  const began = Date.now();
  await write();
  while (Date.now() - began < NEVER_MS) {
    const count = await page.locator(selector).count();
    if (gone ? count === 0 : count > 0) {
      rows.push(`| ${label} | yes | ${Date.now() - began} ms |`);

      return;
    }
    await page.waitForTimeout(POLL_MS);
  }
  rows.push(`| ${label} | NO | never (${NEVER_MS} ms) |`);
}

const url = await startCli();
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errors: string[] = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => message.type() === 'error' && errors.push(message.text().slice(0, 200)));

try {
  await page.goto(url);
  await skipOnboarding(page);
  await page.locator('[data-testid=pages-canvas]').waitFor({ timeout: 90_000 });
  await skipOnboarding(page);
  await page.locator('[data-mode=data]').click();
  await page.locator('[data-testid=data-bar]').waitFor();

  const store = dashboardStore(root);
  const spec = (title: string) => ({ title, description: '', blocks: [{ kind: 'markdown', title: 'Notes', text: title }] });
  const view = (id: string) => `[data-testid=data-view-item][data-id="${id}"]`;
  const table = (id: string) => `[data-testid=data-table-item][data-id="${id}"]`;

  await appears(page, 'Data: view added', view('weekly'), () => store.save('weekly', spec('Weekly')));
  await appears(page, 'Data: view renamed', `${view('weekly')}:has-text("Weekly report")`, () => store.save('weekly', spec('Weekly report')));
  await appears(page, 'Data: view deleted', view('weekly'), () => store.remove('weekly'), true);
  await appears(page, 'Data: table (collection) added', table('notes'), () => {
    mkdirSync(join(root, 'notes'), { recursive: true });
    writeFileSync(join(root, 'notes/one.md'), '---\ntitle: One\n---\nBody\n');
    writeFileSync(join(root, 'notes/two.md'), '---\ntitle: Two\n---\nBody\n');
  });
  await appears(page, 'Data: table deleted', table('notes'), () => rmSync(join(root, 'notes'), { recursive: true }), true);

  const people = Array.from({ length: 80 }, (_, i) => ({ id: i, name: `Person ${i}`, city: i % 2 ? 'Rome' : 'Oslo' }));
  mkdirSync(join(root, 'data'), { recursive: true });
  writeFileSync(join(root, 'data/people.json'), JSON.stringify(people));
  await store.save('x', spec('x'));
  const peopleView = { title: 'People', source: { kind: 'files', path: 'data/people.json', format: 'json' }, show: { shape: 'table' } };
  mkdirSync(join(root, '.feega/views'), { recursive: true });
  writeFileSync(join(root, '.feega/views/people.json'), JSON.stringify(peopleView));
  await page.locator(view('people')).waitFor();
  await page.locator(view('people')).click();
  await page.locator('[data-testid=data-table]').waitFor();
  await page.locator('[data-testid=data-search]').fill('Person');
  await page.locator('[data-testid=data-row]').nth(5).click();
  const body = page.locator('[data-testid=data-view] .body');
  await body.evaluate((el) => (el.scrollTop = 150));
  await page.locator('[data-testid=data-search]').focus();
  await page.locator('[data-testid=data-search]').press('End');
  const userState = () => page.evaluate(() => ({ search: (document.querySelector('[data-testid=data-search]') as HTMLInputElement | null)?.value, scroll: document.querySelector('[data-testid=data-view] .body')?.scrollTop, focus: document.activeElement?.getAttribute('data-testid'), picked: document.querySelectorAll('[data-testid=data-row].on').length }));
  const before = await userState();
  await store.save('other', spec('Other'));
  writeFileSync(join(root, 'data/people.json'), JSON.stringify([...people, { id: 99, name: 'Person 99', city: 'Rome' }]));
  await page.locator(view('other')).waitFor();
  await page.waitForTimeout(800);
  const after = await userState();
  rows.push(`| Data: user state kept (search, scroll, focus, selected row) | ${JSON.stringify(before) === JSON.stringify(after) ? 'yes' : `NO ${JSON.stringify(before)} -> ${JSON.stringify(after)}`} | - |`);
  rows.push(`| Data: edited file shown | ${(await page.locator('[data-testid=data-count]').textContent())?.includes('81') ? 'yes' : 'NO'} | - |`);
  rmSync(join(root, '.feega/views/people.json'));
  await page.waitForTimeout(800);
  rows.push(`| Data: open view deleted says so in place | ${(await page.locator('[data-testid=data-gone]').count()) > 0 ? 'yes' : `NO (the screen jumped to ${(await page.locator('[data-testid=data-view-item].picked').textContent().catch(() => null))?.trim() ?? 'another view'})`} | - |`);

  await appears(page, 'Data: custom page added (page icon)', `${view('q4')} [data-testid=data-view-page]`, () => store.save('q4', { kind: 'page', title: 'Q4 report', blocks: [{ kind: 'markdown', text: '# Q4' }] }));
  await appears(page, 'Data: nav pin added', '[data-testid=pin-view-q4]', () => writeFileSync(join(root, '.feega/nav.json'), JSON.stringify({ pins: [{ target: { kind: 'view', id: 'q4' }, label: 'Pinned q4', icon: 'star' }], views: [], pages: { order: [], groups: [] } })));
  await appears(page, 'Data: nav pin removed', '[data-testid=pin-view-q4]', () => writeFileSync(join(root, '.feega/nav.json'), JSON.stringify({ pins: [], views: [], pages: { order: [], groups: [] } })), true);

  await page.locator(table('posts')).click();
  await page.locator('[data-testid=entry-row]').first().waitFor();
  const entries = (n: number) => `[data-testid=entry-count]:has-text("${n} ")`;
  const postsBefore = await page.locator('[data-testid=entry-row]').count();
  await appears(page, 'Data: entry added in the open collection', entries(postsBefore + 1), () => writeFileSync(join(root, 'posts/new-one.md'), '---\ntitle: Brand new\ndate: 2026-12-01\n---\nHi\n'));
  await appears(page, 'Data: entry edited (title)', '[data-testid=entry-row]:has-text("Brand renamed")', () => writeFileSync(join(root, 'posts/new-one.md'), '---\ntitle: Brand renamed\ndate: 2026-12-01\n---\nHi\n'));
  await appears(page, 'Data: entry removed', '[data-testid=entry-row]:has-text("Brand renamed")', () => rmSync(join(root, 'posts/new-one.md')), true);

  console.log(['| view, change | updates | write to screen |', '|---|---|---|', ...rows].join('\n'));
  console.log('console errors:', errors.length ? errors.join(' | ') : 'none');
} finally {
  cli?.stdin?.end();
  await new Promise((done) => setTimeout(done, 1500));
  cli?.kill('SIGTERM');
  await browser.close();
  rmSync(scratch, { recursive: true, force: true });
}
