import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locator } from 'playwright';

process.env.LAYOUT_CHAT = '1';
process.env.FEEGA_HOME = mkdtempSync(join(tmpdir(), 'drag-home-'));

const START_MS = 4000;
const SETTLE_MS = 700;
const STEP_PX = 120;
const SLACK_PX = 2;
const MOVES = 120;
const FRAME_MS = 1000 / 120;
const WARM_MS = 1500;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const root = mkdtempSync(join(tmpdir(), 'drag-app-'));
cpSync(fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url)), root, { recursive: true });
symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(root, 'node_modules'));
const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
git('init', '-q', '-b', 'main');
git('add', 'src', 'package.json');
git('-c', 'user.name=Shots', '-c', 'user.email=shots@example.com', 'commit', '-q', '-m', 'Site');

const { openPanel, DARK } = await import('./harness.mts');
const { openAcpAgent } = await import('../src/host/ai/acp-session.ts');
const panel = await openPanel(root, DARK, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (path) => path === '/bin/opencode', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
const { page } = panel;
const settle = () => page.waitForTimeout(SETTLE_MS);
page.setDefaultTimeout(10_000);
await page.setViewportSize({ width: 1800, height: 1000 });
await page.waitForTimeout(START_MS);

const say = async (box: Locator, words: string) => {
  await box.getByTestId('ai-input').fill(words);
  await box.getByTestId('ai-input').press('Enter');
  await settle();
};
await say(page.getByTestId('chat-column'), 'first words');
await page.getByTestId('rail-toggle').click();
await page.getByTestId('rail-new-chat').click();
await settle();
const chat = page.getByTestId('chat-panel').first();
await say(chat, 'second words');
(await chat.getAttribute('data-mode')) === 'docked' && (await chat.getByTestId('panel-float').click());
await settle();

await page.evaluate(() => {
  const frame = document.createElement('iframe');
  frame.sandbox.add('allow-scripts');
  frame.srcdoc = '<body style="margin:0;height:100vh;background:#223">card</body>';
  frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:1';
  document.body.append(frame);
});
await settle();

const title = chat.getByTestId('panel-title');
const before = (await chat.boundingBox())!;
const grip = (await title.boundingBox())!;
const x = grip.x + grip.width / 2;
const y = grip.y + grip.height / 2;
const lost: number[] = [];

await page.mouse.move(x, y);
await page.mouse.down();

for (const step of [-1, -2, -3, -2, -1, -2]) {
  await page.mouse.move(x + step * STEP_PX, y - 20);
  await page.waitForTimeout(60);
  const off = Math.abs((await chat.boundingBox())!.x - before.x - step * STEP_PX);
  off > SLACK_PX && lost.push(Math.round(off));
}

await page.mouse.up();
await settle();
const dropped = (await chat.boundingBox())!;
const passes = await page.evaluate(() => getComputedStyle(document.querySelector('iframe[sandbox]')!).pointerEvents);

await page.evaluate(() => document.querySelector('iframe[sandbox]')!.remove());
await page.waitForTimeout(WARM_MS);

const cost = await chat.evaluate((section, moves) => {
  const header = section.querySelector('header')!;
  const from = header.getBoundingClientRect();
  const startX = from.left + from.width / 2;
  const startY = from.top + from.height / 2;
  header.setPointerCapture = () => undefined;
  const send = (type: string, dx: number) => header.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, pointerId: 1, clientX: startX + dx, clientY: startY }));
  const nextFrame = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));

  return (async () => {
    const spent: number[] = [];
    send('pointerdown', 0);
    send('pointermove', -20);
    await nextFrame();

    for (let at = 0; at < moves; at += 1) {
      const begun = performance.now();
      send('pointermove', -20 - at);
      await Promise.resolve();
      void section.getBoundingClientRect().left;
      spent.push(performance.now() - begun);
      at % 10 === 0 && (await nextFrame());
    }

    send('pointerup', -20 - moves);
    spent.sort((a, b) => a - b);

    return { median: spent[Math.floor(moves / 2)], worst: spent[moves - 1] };
  })();
}, MOVES);

await page.screenshot({ path: join(process.env.SHOTS_DIR ?? tmpdir(), 'chat-drag.png') });
console.log('ms per move', cost, 'lost', lost, 'frame', passes);
assert.deepEqual(lost, [], `the chat fell behind the pointer by ${lost.join(', ')} px`);
assert.ok(Math.abs(dropped.x - before.x + 2 * STEP_PX) <= SLACK_PX, 'the chat stays where it was dropped');
assert.equal(passes, 'auto', 'the card stays usable after the drag');
assert.ok(cost.median < FRAME_MS / 4, `a move costs ${cost.median} ms`);
console.log('ok a floating chat follows the pointer over an embedded card');
process.exit(0);
