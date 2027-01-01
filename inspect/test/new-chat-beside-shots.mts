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
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'new-chat-'));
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

console.log('a new chat opens beside the open one, and both survive a reload');
await page.setViewportSize({ width: 1800, height: 900 });
await page.waitForTimeout(600);
const held = async () => page.locator('[data-testid=chat-window]').evaluateAll((els) => els.map((el) => `${el.getAttribute('data-slug')}:${el.getAttribute('data-state')}:${el.textContent?.includes('stream 6')}`).sort());
await open('ui-polisher', 'stream 6', '[data-testid=chat-window] [data-testid=ai-state][aria-label=Ready]');
await page.waitForTimeout(1500);
const beforeNew = await box('ui-polisher');
await face('ui-polisher').click({ button: 'right' });
await page.locator('[data-testid=agent-new-chat]').click();
await page.waitForTimeout(1500);
assert.equal(await win('ui-polisher').count(), 2, 'two chats of one agent are on screen');
assert.deepEqual(await win('ui-polisher').first().boundingBox(), beforeNew, 'the open chat does not move');
await shot('1-new-chat-beside');
await win('ui-polisher').last().locator('[data-testid=ai-history]').click();
await page.locator('[data-testid=ai-new-chat]').click();
await page.waitForTimeout(1500);
assert.equal(await win('ui-polisher').count(), 3, 'New chat in the panel opens a window too');
await shot('2-new-chat-floating');
const three = await held();
assert.equal(three.filter((row) => row.endsWith(':true')).length, 1, `only the first chat holds the old conversation: ${three}`);
await face('ui-polisher').click();
await page.waitForTimeout(500);
assert.equal(await win('ui-polisher').count(), 0, 'the face hides every chat of the agent');
await face('ui-polisher').click();
await page.waitForTimeout(800);
assert.deepEqual(await held(), three, 'the face brings them all back');
await page.reload();
await page.waitForTimeout(1200);
await sendAgents(page);
await page.waitForTimeout(6000);
assert.deepEqual(await held(), three, 'each window reopens its own chat');

console.log('closing a copy leaves the first chat alone');
await win('ui-polisher').last().locator('[data-testid=window-close]').click();
await page.waitForTimeout(400);
assert.equal(await win('ui-polisher').count(), 2);

console.log('a chat picked from History shows in the window that has it');
await win('ui-polisher').last().locator('[data-testid=ai-history]').click();
await page.locator('[data-testid=ai-chat-row]').filter({ hasText: 'stream 6' }).first().locator('button').first().click();
await page.waitForTimeout(800);
assert.equal((await held()).filter((row) => row.endsWith(':true')).length, 1, 'one chat is never in two windows');

console.log('a new chat in full screen keeps the old one');
await win('ui-polisher').first().locator('[data-testid=window-expand]').click();
await page.locator('[data-testid=expanded-chat] [data-testid=ai-history]').click();
await page.locator('[data-testid=ai-new-chat]').click();
await page.waitForTimeout(1200);
await shot('3-new-chat-full-screen');
await page.locator('[data-testid=expanded-chats] [data-testid=window-expand]').click();
await page.waitForTimeout(600);
assert.equal(await win('ui-polisher').count(), 3);
assert.equal((await held()).filter((row) => row.endsWith(':true')).length, 1, 'the old conversation is still on screen');

await panel.close();
assert.deepEqual(pageErrors, [], 'no page errors');
process.exit(0);
