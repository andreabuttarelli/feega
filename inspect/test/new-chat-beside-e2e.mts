import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.LAYOUT_CHAT = '1';
process.env.FEEGA_HOME = mkdtempSync(join(tmpdir(), 'beside-home-'));

const SHOTS = process.env.SHOTS_DIR ?? mkdtempSync(join(tmpdir(), 'beside-shots-'));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const START_MS = 60_000;
const STEP_MS = 10_000;
const SETTLE_MS = 900;
const LATE_MS = 2500;
const WIDE = { width: 1800, height: 1000 };
const NARROW = { width: 1100, height: 800 };
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'beside-app-'));
cpSync(fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url)), root, { recursive: true });
symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n.feega\n');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
git('init', '-q', '-b', 'main');
git('add', '-A');
git('-c', 'user.name=Shots', '-c', 'user.email=shots@example.com', 'commit', '-q', '-m', 'Site');

const { openPanel, DARK } = await import('./harness.mts');
const { openAcpAgent } = await import('../src/host/ai/acp-session.ts');
const panel = await openPanel(root, DARK, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (path) => path === '/bin/opencode', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
const { page } = panel;
const pageErrors: string[] = [];
page.on('pageerror', (error) => pageErrors.push(error.message));
page.setDefaultTimeout(STEP_MS);
await page.setViewportSize(WIDE);

const main = page.getByTestId('chat-column');
const panels = page.getByTestId('chat-panel');
const settle = () => page.waitForTimeout(SETTLE_MS);
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const modes = () => panels.evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.mode).sort());
const newFromList = async () => {
  await page.getByTestId('all-chats-open').first().click();
  await page.getByTestId('all-chats-new').click();
  await settle();
};
const mainKept = async () => assert.match((await main.textContent()) ?? '', /first words/, 'the main chat keeps its conversation');

try {
  await main.getByTestId('ai-input').waitFor({ timeout: START_MS });
  await settle();
  await main.getByTestId('ai-input').fill('first words');
  await main.getByTestId('ai-input').press('Enter');
  await settle();
  await settle();
  await mainKept();
  await shot('0-one-chat');

  await newFromList();
  assert.deepEqual(await modes(), ['docked']);
  await mainKept();
  await page.keyboard.type('typed after new chat');
  assert.equal(await panels.first().getByTestId('ai-input').inputValue(), 'typed after new chat', 'the new chat has the keyboard');
  await shot('1-docked-beside');

  await page.keyboard.press('Enter');
  await settle();
  await settle();
  assert.match((await panels.first().textContent()) ?? '', /typed after new chat/);
  assert.doesNotMatch((await main.textContent()) ?? '', /typed after new chat/);

  await page.keyboard.press('ControlOrMeta+n');
  await settle();
  assert.deepEqual(await modes(), ['docked', 'overlay']);
  await mainKept();
  await shot('2-second-floating');

  await main.getByTestId('ai-input').fill('main goes on');
  await main.getByTestId('ai-input').press('Enter');
  await settle();
  await settle();
  assert.match((await main.textContent()) ?? '', /main goes on/);
  assert.doesNotMatch((await panels.allTextContents()).join(), /main goes on/);

  await page.keyboard.press('ControlOrMeta+n');
  await page.keyboard.press('ControlOrMeta+n');
  await settle();
  assert.equal(await panels.count(), 4, 'two quick presses give two chats');
  const ids = await panels.evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.chat));
  assert.equal(new Set(ids).size, ids.length, 'no chat shows twice');

  const placed = await Promise.all((await panels.all()).map(async (one) => ({ mode: await one.getAttribute('data-mode'), box: (await one.boundingBox())! })));
  const docked = placed.find((one) => one.mode === 'docked')!.box;
  placed.filter((one) => one.mode === 'overlay').forEach((one) => assert.ok(one.box.x >= docked.x + docked.width, 'a floating chat does not cover the docked one'));
  await shot('3-many-chats');

  const shownBefore = [...ids].sort();
  await page.reload();
  await main.getByTestId('ai-input').waitFor({ timeout: START_MS });
  await settle();
  await settle();
  await mainKept();
  const shownAfter = await panels.evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.chat).sort());
  assert.deepEqual(shownAfter, shownBefore, 'every panel comes back');
  await shot('4-after-reload');

  await page.addInitScript((late) => {
    window.addEventListener(
      'message',
      (event) => {
        if (event.data?.kind !== 'app' || event.data.late) {
          return;
        }
        event.stopImmediatePropagation();
        setTimeout(() => window.postMessage({ ...event.data, late: true }, '*'), late);
      },
      true
    );
  }, LATE_MS);
  await page.reload();
  await main.getByTestId('ai-input').waitFor({ timeout: START_MS });
  await page.waitForTimeout(LATE_MS + SETTLE_MS * 2);
  await mainKept();
  assert.deepEqual(await panels.evaluateAll((all) => all.map((one) => (one as HTMLElement).dataset.chat).sort()), shownBefore, 'every panel comes back when the server is slow');

  await panels.last().getByTestId('panel-close').click();
  await settle();
  assert.equal(await panels.count(), shownBefore.length - 1);
  await mainKept();

  await page.setViewportSize(NARROW);
  await settle();
  await newFromList();
  await mainKept();
  await shot('5-narrow');
  assert.deepEqual(pageErrors, []);
  console.log('ok', SHOTS);
} catch (error) {
  await shot('fail');
  console.log('FAIL', SHOTS, (error as Error).message, pageErrors);
  process.exitCode = 1;
}
await panel.close();
process.exit();
