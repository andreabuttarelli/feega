import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const PHASE = process.env.PHASE ?? 'after';
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'rail-shots-'));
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

const panel = await openPanel(prepared(), DARK);
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(800);

const shot = async (name: string) => {
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(SHOTS, `${PHASE}-${name}.png`) });
};

await panel.pickAt('h1');
await shot('design');
await page.locator('[data-testid=comments-toggle]').count().then((n) => console.log('comments-toggle', n));
const centres = await page.evaluate(() => {
  const mid = (el: Element | null) => { const r = el!.getBoundingClientRect(); return r.y + r.height / 2; };
  return { logo: mid(document.querySelector('[data-testid=rail-logo] > *')), toggle: mid(document.querySelector('.toolbar button')) };
});
console.log('centres', JSON.stringify(centres));

await page.locator('[data-testid=flows-mode]').click();
await shot('flows');

if (PHASE === 'before') {
  await page.locator('[data-testid=design-mode]').click();
  await page.locator('[data-testid=ai-tab]').click();
} else {
  await page.locator('[data-testid=agents-mode]').click();
}
await shot('agents');
if (PHASE === 'after') {
  const T = Date.now();
  await page.evaluate((now) => window.postMessage({ kind: 'ai-chats', active: 'c1', chats: [
    { id: 'c1', agent: 'claude', slug: 'ui-polisher', title: 'Make cards same height', updatedAt: now - 120000, running: true },
    { id: 'c2', agent: 'claude', slug: 'ui-polisher', title: 'Fix the footer links', updatedAt: now - 3 * 3600000, running: false },
    { id: 'c3', agent: 'codex', slug: 'copy-editor', title: 'Quick ask: shorten the hero', updatedAt: now - 26 * 3600000, running: false }
  ] }, '*'), T);
  await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [
    { slug: 'ux-reviewer', name: 'UX Reviewer', role: 'Reviews flows and pages for usability', provider: 'claude', instructions: 'Look for confusing steps, dead ends and missing feedback.' },
    { slug: 'ui-polisher', name: 'UI Polisher', role: 'Makes the interface tidy and consistent', provider: 'claude', instructions: 'Fix spacing, alignment, sizes and colours so the page follows its own design system.' },
    { slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words on the page', provider: 'codex', instructions: 'Cut filler, fix grammar and keep one voice.' },
    { slug: 'flow-tester', name: 'Flow Tester', role: 'Runs the flows and reports what breaks', provider: 'gemini', instructions: 'Walk the flows as a visitor with a goal.' }
  ] }, '*'));
  await page.waitForTimeout(400);
  await shot('agents-threads');
  console.log(await page.evaluate(() => { const c = document.querySelector('[data-testid=provider-badge]')!; const v = c.querySelector('svg')!; const a = c.getBoundingClientRect(), b = v.getBoundingClientRect(), p = v.querySelector('path')!.getBoundingClientRect(); return JSON.stringify({ chip: [a.x, a.y, a.width, a.height], svg: [b.x, b.y, b.width, b.height], path: [p.x, p.y, p.width, p.height], vb: v.getAttribute('viewBox') }); }));
  await page.screenshot({ path: join(SHOTS, 'after-agents-list-2x.png'), clip: { x: 40, y: 50, width: 260, height: 160 }, scale: 'device' });
}

await page.locator('[data-testid=cms-mode]').click();
await shot('cms');

if (PHASE === 'after') {
  await page.locator('[data-testid=design-mode]').click();
  await page.locator('[data-testid=insert-button]').click();
  await shot('insert-menu');
  await page.keyboard.press('Escape');
  await page.locator('[data-testid=checks-button]').click();
  await shot('checks');
  await page.keyboard.press('Escape');
  await page.locator('[data-testid=design-system-mode]').click();
  await shot('design-system');
  await page.locator('[data-testid=design-mode]').click();
  await page.locator('[data-testid=share-button]').click();
  await shot('share-menu');
  await page.keyboard.press('Escape');
  await page.locator('[data-testid=changes-mode]').click();
  await shot('changes');
  await page.locator('[data-testid=personas-mode]').click();
  await shot('personas');
  await page.locator('[data-testid=flows-mode]').hover();
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(SHOTS, 'after-tooltip.png'), clip: { x: 0, y: 0, width: 400, height: 500 } });
}

await panel.close();
process.exit(0);
