import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { access, mkdir, mkdtemp, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fetchTo } from '../src/host/dictation/voice-fetch.ts';
import { voiceSetup } from '../src/host/dictation/voice-setup.ts';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const NO_TOOLS = process.env.VOICE_CASE === 'tools';
const AUTO = process.env.VOICE_CASE === 'auto';
const BREW_MS = AUTO ? 8000 : 1500;
const MODEL_BYTES = 6_000_000;
const CHUNK_BYTES = 200_000;
const CHUNK_MS = AUTO ? 300 : 120;
const body = Buffer.alloc(MODEL_BYTES, 'ggml');
await mkdir(SHOTS, { recursive: true });

const server = createServer(async (_, res) => {
  res.writeHead(200, { 'content-length': body.length });
  for (let at = 0; at < body.length; at += CHUNK_BYTES) {
    res.write(body.subarray(at, at + CHUNK_BYTES));
    await new Promise((resolve) => setTimeout(resolve, CHUNK_MS));
  }
  res.end();
});
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

const fresh = await mkdtemp(join(tmpdir(), 'feega-fresh-mac-'));
const home = join(fresh, 'home');
const bin = join(fresh, 'bin');
const cli = join(bin, 'whisper-cli');
const brew = join(bin, 'brew');
await mkdir(bin, { recursive: true });
await mkdir(home, { recursive: true });
await writeFile(brew, '');
const exists = (path: string) => access(path).then(() => true, () => false);
const brewCalls: string[][] = [];

const panel = await openPanel(APP, undefined, undefined, undefined, {
  voiceSetup: (post) =>
    voiceSetup({
      platform: 'darwin',
      whisper: { home, env: { FEEGA_WHISPER_PROGRAMS: cli }, exists, list: (dir) => readdir(dir).catch(() => []), exec: async () => undefined, read: async () => '', remove: (path) => rm(path, { force: true }) },
      model: { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/ggml-base.bin`, file: 'ggml-base.bin', bytes: MODEL_BYTES, sha256: createHash('sha256').update(body).digest('hex') },
      helperReady: async () => !NO_TOOLS,
      brewPath: async () => ((await exists(brew)) ? brew : null),
      exec: async (command, args) => {
        brewCalls.push([command, ...args]);
        await new Promise((resolve) => setTimeout(resolve, BREW_MS));
        await writeFile(cli, '');
      },
      download: fetchTo,
      place: rename,
      post,
      autoSetup: AUTO,
      lock: { take: async () => true, release: async () => undefined }
    })
});
const { page } = panel;
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const talkButton = page.locator('[data-testid=talk-button]');
const notice = page.locator('[data-testid=talk-notice]');

if (!AUTO) {
  await page.locator('[data-testid="layers-tab"]').click();
  await page.locator('[data-testid="page-row"]').first().waitFor();
  await page.locator('[data-testid=flows-mode]').click();
  await page.locator('[data-testid="pages-canvas"]').waitFor();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="canvas-frame"]').length >= 1, undefined, { timeout: 90_000 });
  await page.keyboard.press('0');
  await page.waitForFunction(() => [...document.querySelectorAll('[data-testid="canvas-frame"] iframe')].some((f) => f.getAttribute('data-ready') === 'true'), undefined, { timeout: 90_000 });
  await page.waitForTimeout(2500);
  const firstFrame = page.frameLocator('[data-testid="canvas-frame"] iframe').first().locator('h1, h2, p, a').first();
  const first = (await firstFrame.boundingBox())!;
  await page.mouse.click(first.x + first.width / 2, first.y + first.height / 2);
  await page.waitForTimeout(1200);
  await page.keyboard.press('Escape');
  await page.locator('[data-testid=frame-edit]').first().click({ force: true });
  await page.waitForTimeout(6000);
}
await talkButton.waitFor({ timeout: 15_000 });
if (!AUTO) {
  assert.equal((await talkButton.innerText()).trim(), 'Talk', 'Talk is visible on a machine with no voice setup');
}
await shot('1-fresh-mac-talk-visible');

if (AUTO) {
  assert.equal(brewCalls.length, 1, 'setup started at open, before any click');
  await page.waitForFunction(() => document.querySelector('[data-testid=talk-button]')?.textContent?.includes('Setting up'), undefined, { timeout: 10_000 });
  assert.equal(await notice.count(), 0, 'no notice while it sets up by itself');
  await shot('5a-auto-setting-up');
  await page.waitForFunction(() => /Setting up \d+%/.test(document.querySelector('[data-testid=talk-button]')?.textContent ?? ''), undefined, { timeout: 30_000 });
  await shot('5b-auto-downloading');
  await talkButton.click();
  await page.waitForTimeout(500);
  assert.equal(brewCalls.length, 1, 'a click during setup starts no second one');
  assert.equal(await page.locator('[data-testid=talk-dot]').count(), 0, 'a click during setup does not record');
  await page.waitForFunction(() => document.querySelector('[data-testid=talk-button]')?.textContent?.trim() === 'Talk', undefined, { timeout: 60_000 });
  assert.equal(await notice.count(), 0);
  assert.deepEqual(brewCalls, [[brew, 'install', 'whisper-cpp']]);
  await shot('5c-auto-ready');
  await talkButton.click();
  await page.locator('[data-testid=talk-dot]').waitFor({ timeout: 10_000 });
  await shot('5d-auto-records-first-click');
  await page.keyboard.press('Escape');
  await page.locator('[data-testid=talk-dot]').waitFor({ state: 'detached', timeout: 5000 });
  await panel.close();
  server.close();
  await rm(fresh, { recursive: true, force: true });
  process.exit(0);
}

await talkButton.click();

if (NO_TOOLS) {
  await notice.waitFor({ timeout: 10_000 });
  assert.match(await notice.innerText(), /xcode-select --install/);
  assert.equal((await readdir(join(home, '.feega', 'whisper')).catch(() => [])).length, 0, 'nothing was downloaded');
  await shot('4-no-command-line-tools');
  await panel.close();
  server.close();
  await rm(fresh, { recursive: true, force: true });
  process.exit(0);
}

await page.waitForFunction(() => document.querySelector('[data-testid=talk-button]')?.textContent?.includes('Setting up'), undefined, { timeout: 10_000 });
await shot('2a-setting-up-brew');
await page.waitForFunction(() => /Setting up \d+%/.test(document.querySelector('[data-testid=talk-button]')?.textContent ?? ''), undefined, { timeout: 15_000 });
await page.waitForTimeout(1200);
assert.match(await notice.innerText(), /Downloading the voice model/);
assert.equal(await page.locator('[data-testid=talk-dot]').count(), 0, 'setup does not record');
await shot('2b-downloading-model');

await page.waitForFunction(() => document.querySelector('[data-testid=talk-button]')?.textContent?.trim() === 'Talk', undefined, { timeout: 30_000 });
assert.equal(await notice.count(), 0, 'the notice is gone when ready');
assert.deepEqual(brewCalls, [[brew, 'install', 'whisper-cpp']]);
assert.deepEqual(await readdir(join(home, '.feega', 'whisper')), ['ggml-base.bin'], 'the model is in place, no partial file left');
assert.equal(panel.talkSent.length, 0);
await shot('3a-ready-after-setup');

await talkButton.click();
await page.locator('[data-testid=talk-dot]').waitFor({ timeout: 10_000 });
await shot('3b-records-after-setup');
await page.keyboard.press('Escape');
await page.locator('[data-testid=talk-dot]').waitFor({ state: 'detached', timeout: 5000 });
await page.waitForTimeout(500);

await panel.close();
server.close();
await rm(fresh, { recursive: true, force: true });
