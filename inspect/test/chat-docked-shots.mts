import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const WORKS_MS = 900_000;
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'chat-windows-'));
  cpSync(SOURCE, root, { recursive: true });
  symlinkSync(MODULES, join(root, 'node_modules'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Shots');
  git('config', 'user.email', 'shots@example.com');
  execFileSync('sh', ['-c', 'printf "node_modules\\n" > .gitignore'], { cwd: root });
  git('add', '-A');
  git('commit', '-q', '-m', 'Site');
  return root;
}

const panel = await openPanel(prepared(), DARK, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode' || p === '/bin/gemini', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
const { page } = panel;
const pageErrors: string[] = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(800);

const AGENTS = [
  { slug: 'ui-polisher', name: 'UI Polisher', role: 'Makes the interface tidy and consistent', provider: 'opencode', instructions: 'Fix spacing.' },
  { slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words', provider: 'gemini', instructions: 'Cut filler.' },
  { slug: 'layout-fixer', name: 'Layout Fixer', role: 'Fixes broken layouts', provider: 'opencode', instructions: 'Fix layouts.' }
];
const sendAgents = (target: Page) => target.evaluate((agents) => window.postMessage({ kind: 'agent-defs', agents }, '*'), AGENTS);
await sendAgents(page);
await page.waitForTimeout(500);

const win = (slug: string) => page.locator(`[data-testid=chat-window][data-slug=${slug}]`);
const face = (slug: string) => page.locator(`[data-testid=rail-agent][data-slug=${slug}]`);
const box = async (slug: string) => (await win(slug).boundingBox())!;
const zOf = (slug: string) => win(slug).evaluate((el) => Number(getComputedStyle(el).zIndex));
const shot = async (name: string) => {
  await page.mouse.move(700, 880);
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

async function open(slug: string, prompt: string, until: string) {
  await face(slug).click();
  await win(slug).waitFor();
  await win(slug).locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 20_000 });
  await win(slug).locator('[data-testid=ai-input]').fill(prompt);
  await win(slug).locator('[data-testid=ai-input]').press('Enter');
  await page.locator(until).first().waitFor({ timeout: 20_000 }).catch(async (error) => {
    await page.screenshot({ path: join(SHOTS, `fail-${slug}.png`) });
    throw error;
  });
}

async function drag(from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 6 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(250);
}

const header = (b: { x: number; y: number; width: number }) => ({ x: b.x + 80, y: b.y + 18 });



const MENU_TRIGGERS = ['ai-agent-chip', 'ai-plus', 'ai-agent', 'ai-model-chip'];

async function menusAbove(where: string, scope: string) {
  for (const id of MENU_TRIGGERS) {
    const trigger = page.locator(`${scope} [data-testid=${id}]`).first();
    if ((await trigger.count()) === 0 || !(await trigger.isVisible()) || (await trigger.evaluate((el) => el.tagName)) === 'DIV') {
      continue;
    }
    await trigger.click();
    await page.waitForTimeout(600);
    const covered = await page.evaluate(() => {
      const menu = [...document.querySelectorAll('[data-popover-content], [data-dropdown-menu-content]')].find((el) => (el as HTMLElement).offsetParent !== null || getComputedStyle(el).position === 'fixed');
      if (!menu) {
        return 'no menu';
      }
      const box = menu.getBoundingClientRect();
      const row = menu.querySelector('button, [role=menuitem]') ?? menu;
      const at = row.getBoundingClientRect();
      const hit = document.elementFromPoint(at.x + at.width / 2, at.y + at.height / 2);
      return hit && menu.contains(hit) ? 'ok' : `covered by ${hit?.className || hit?.tagName} (${Math.round(box.x)},${Math.round(box.y)})`;
    });
    if (covered !== 'ok') {
      await shot(`menu-${where}-${id}`);
    }
    assert.equal(covered, 'ok', `${where}: ${id} menu is on top and clickable`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
  }
}

const pick = () => panel.pickAt('h1').catch(() => undefined);
const mainBox = async () => (await page.locator('main').first().boundingBox())!;
const state = (slug: string) => win(slug).getAttribute('data-state');
const leftClosed = () => page.locator('aside.left.closed').count();

console.log('face opens a docked chat and the canvas shrinks');
const full = await mainBox();
await open('ui-polisher', 'stream 6', '[data-testid=chat-window][data-slug=ui-polisher] [data-testid=ai-state][aria-label=Ready]');
await page.waitForTimeout(600);
assert.equal(await state('ui-polisher'), 'docked-left');
const docked = await box('ui-polisher');
const shrunk = await mainBox();
assert.ok(shrunk.width < full.width - 380, `canvas shrinks (${full.width} -> ${shrunk.width})`);
assert.ok(Math.abs(shrunk.x - (docked.x + docked.width)) <= 2, 'canvas starts where the dock ends');
await pick();
await shot('1-docked-default');
await menusAbove('docked', '[data-testid=chat-window][data-slug=ui-polisher]');

console.log('another face swaps the docked chat');
await open('copy-editor', `slow ${WORKS_MS}`, '[data-testid=rail-agent][data-slug=copy-editor][data-status=working]');
assert.equal(await state('copy-editor'), 'docked-left');
assert.equal(await win('ui-polisher').count(), 0, 'the previous one goes back to its face');
assert.equal(await face('ui-polisher').getAttribute('data-minimised'), '');

console.log('dock width is adjustable and remembered by the next chat');
const copy = await box('copy-editor');
await drag({ x: copy.x + copy.width - 2, y: 400 }, { x: copy.x + copy.width + 80, y: 400 });
const wide = await box('copy-editor');
assert.ok(wide.width > copy.width + 70, `dock widens to ${wide.width}`);
await face('ui-polisher').click();
await win('ui-polisher').waitFor();
await page.waitForTimeout(500);
assert.ok(Math.abs((await box('ui-polisher')).width - wide.width) <= 2, 'the next chat opens at the same width');

console.log('detach by dragging the header, redock at the edge');
const a = await box('ui-polisher');
await drag(header(a), { x: 700, y: 260 });
assert.equal(await state('ui-polisher'), 'floating');
assert.ok(Math.abs((await mainBox()).width - full.width) <= 2, 'canvas gets its room back');
const floating = await box('ui-polisher');
assert.ok(floating.x + floating.width <= 1440 - 300, `a floating window keeps clear of the properties bar: ${floating.x + floating.width}`);
await pick();
await shot('2-detached-window');
await menusAbove('floating', '[data-testid=chat-window][data-state=floating]');
await drag(header(floating), { x: 58, y: 300 });
assert.equal(await state('ui-polisher'), 'docked-left', 'dragging to the edge docks it again');

console.log('needs you on a chat that is not on screen');
await open('layout-fixer', 'exec npm+install+left-pad', '[data-testid=rail-agent][data-slug=layout-fixer][data-status=needs-reply]');
await face('ui-polisher').click();
await win('ui-polisher').waitFor();
assert.equal(await win('layout-fixer').count(), 0);
assert.equal(await face('layout-fixer').getAttribute('data-status'), 'needs-reply', 'needs-you shows for a chat that is minimised');
assert.equal(await face('copy-editor').getAttribute('data-status'), 'working', 'a minimised chat keeps working');

console.log('persistence');
const layout = async () => page.locator('[data-testid=chat-window]').evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return `${el.getAttribute('data-slug')}:${el.getAttribute('data-state')}:${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)}x${Math.round(r.height)}`; }).sort());
await page.waitForTimeout(600);
const remembered = await layout();
await page.reload();
await page.waitForTimeout(1200);
await sendAgents(page);
await page.waitForTimeout(4000);
assert.deepEqual(await layout(), remembered, 'the docked chat comes back where it was');

console.log('small editor: the left panel makes room and comes back');
await page.setViewportSize({ width: 1100, height: 700 });
await page.waitForTimeout(800);
assert.equal(await leftClosed(), 1, 'Layers collapses when the chat would squeeze the canvas');
const small = await box('ui-polisher');
assert.ok(small.x >= 44 && small.x + small.width <= 1101 && small.y >= 0 && small.y + small.height <= 701, `inside the editor: ${JSON.stringify(small)}`);
await shot('3-small-editor-left-collapsed');
await win('ui-polisher').locator('[data-testid=window-minimise]').click();
await page.waitForTimeout(500);
assert.equal(await leftClosed(), 0, 'Layers comes back when the chat closes');

console.log('very small editor: overlay');
await face('ui-polisher').click();
await win('ui-polisher').waitFor();
await page.setViewportSize({ width: 860, height: 700 });
await page.waitForTimeout(800);
await shot('4-overlay-below-900');
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(600);

console.log('expanded view lists every chat of the project');
await win('ui-polisher').locator('[data-testid=window-expand]').click();
await page.locator('[data-testid=expanded-chats]').waitFor();
const rows = await page.locator('[data-testid=expanded-row]').evaluateAll((els) => els.map((el) => `${el.getAttribute('data-slug')}:${el.getAttribute('data-status')}`));
assert.equal(rows[0], 'layout-fixer:needs-reply', `waiting chats first: ${rows}`);
assert.ok(rows.some((row) => row.startsWith('copy-editor')) && rows.some((row) => row.startsWith('ui-polisher')), `all chats listed: ${rows}`);
assert.equal(await page.locator('[data-testid=expanded-preview] iframe').count(), 1);
await shot('5-expanded');
await menusAbove('expanded', '[data-testid=expanded-chat]');
await page.locator('[data-testid=expanded-row][data-slug=layout-fixer]').click();
await page.waitForTimeout(800);
assert.equal(await page.locator('[data-testid=expanded-row][aria-current=true]').getAttribute('data-slug'), 'layout-fixer', 'clicking a chat opens it');

console.log('the app preview choice is remembered');
await page.locator('[data-testid=preview-close]').click();
assert.equal(await page.locator('[data-testid=expanded-preview]').count(), 0);
await page.waitForTimeout(600);
await page.reload();
await page.waitForTimeout(1200);
await sendAgents(page);
await page.waitForTimeout(4000);
await page.locator('[data-testid=expanded-chats]').waitFor();
assert.equal(await page.locator('[data-testid=expanded-preview]').count(), 0, 'the preview stays closed after a restart');
await shot('6-expanded-no-app');

await panel.close();
assert.deepEqual(pageErrors, [], 'no page errors');
process.exit(0);
