import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.LAYOUT_CHAT = '1';
process.env.FEEGA_HOME = mkdtempSync(join(tmpdir(), 'docked-home-'));

const SETTLE_MS = 700;
const START_MS = 4000;
const EDGE_SLACK_PX = 1;
const root = mkdtempSync(join(tmpdir(), 'docked-app-'));
cpSync(fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url)), root, { recursive: true });
symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(root, 'node_modules'));
const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
git('init', '-q', '-b', 'main');
git('add', 'src', 'package.json');
git('-c', 'user.name=Shots', '-c', 'user.email=shots@example.com', 'commit', '-q', '-m', 'Site');

const { openPanel } = await import('./harness.mts');
const panel = await openPanel(root);
const { page } = panel;
const settle = () => page.waitForTimeout(SETTLE_MS);
const at = (id: string) => page.locator(`[data-testid=${id}]`).first();
const failures: string[] = [];

async function check(name: string, run: () => Promise<void>) {
  try {
    await run();
    console.log('ok', name);
  } catch (error) {
    failures.push(name);
    console.log('FAIL', name, (error as Error).message.split('\n')[0]);
  }
}

await page.waitForTimeout(START_MS);

await check('docking the chat keeps an untouched page in view', async () => {
  await at('chat-float-out').click();
  await settle();
  await at('float-back').click();
  await settle();
  const stage = (await at('chat-stage').boundingBox())!;
  const frame = (await page.locator('.canvas .world [data-frame], .canvas .world .frame').first().boundingBox())!;
  assert.ok(frame.x >= stage.x - EDGE_SLACK_PX, `page starts at ${frame.x}, stage at ${stage.x}`);
  assert.ok(frame.x + frame.width <= stage.x + stage.width + EDGE_SLACK_PX, 'page ends past the stage');
});

await check('an empty message box is one line after its column widens', async () => {
  const input = at('ai-input');
  const before = await input.evaluate((el) => el.clientHeight);
  await input.evaluate((el) => (el.parentElement!.style.width = '12px'));
  await input.evaluate((el: HTMLTextAreaElement) => {
    for (const value of ['a', '']) {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await settle();
  assert.ok((await input.evaluate((el) => el.clientHeight)) > before, 'the narrow box did not grow');
  await input.evaluate((el) => (el.parentElement!.style.width = ''));
  await settle();
  assert.equal(await input.evaluate((el) => el.clientHeight), before);
});

await check('Space opens a page group reached by keyboard', async () => {
  await at('tab-plus').click();
  await page.locator('[data-testid=tab-kind][data-kind="page"]').click();
  const toggle = at('tab-group-toggle');
  for (let i = 0; i < 12 && !(await toggle.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab');
  }
  const was = await toggle.getAttribute('aria-expanded');
  await page.keyboard.press('Space');
  assert.notEqual(await toggle.getAttribute('aria-expanded'), was);
});

await panel.close();
process.exit(failures.length ? 1 : 0);
