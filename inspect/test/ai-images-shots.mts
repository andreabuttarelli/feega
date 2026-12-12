import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import type { Page } from '@playwright/test';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const IMAGES_FLAG = 'images';
const MAX_IMAGES = 5;
const PROMPT_LOG = join(SHOTS, 'prompts.jsonl');
const IMAGES_DIR = process.env.CHAT_IMAGES_DIR!;
const OVER_LIMIT_BYTES = 6 * 1024 * 1024;
const WIDTH = 64;
const HEIGHT = 44;
const ORANGE = [255, 81, 0];
const BLUE = [38, 120, 255];
mkdirSync(SHOTS, { recursive: true });
rmSync(PROMPT_LOG, { force: true });
rmSync(IMAGES_DIR, { recursive: true, force: true });

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return c >>> 0;
});

const crc = (bytes: Buffer) => {
  let c = 0xffffffff;
  for (const byte of bytes) {
    c = crcTable[(c ^ byte) & 0xff]! ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
};

const chunk = (type: string, data: Buffer) => {
  const body = Buffer.concat([Buffer.from(type), data]);
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length);
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc(body));
  return Buffer.concat([head, body, tail]);
};

function png(from: number[], to: number[]): Buffer {
  const rows = Array.from({ length: HEIGHT }, (_, y) => {
    const row = Buffer.alloc(1 + WIDTH * 3);
    for (let x = 0; x < WIDTH; x++) {
      const t = (x + y) / (WIDTH + HEIGHT);
      [0, 1, 2].forEach((i) => (row[1 + x * 3 + i] = Math.round(from[i]! + (to[i]! - from[i]!) * t)));
    }
    return row;
  });
  const header = Buffer.alloc(13);
  header.writeUInt32BE(WIDTH, 0);
  header.writeUInt32BE(HEIGHT, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}

const first = png(ORANGE, BLUE);
const second = png(BLUE, ORANGE);
const file = (name: string, mimeType: string, buffer: Buffer) => ({ name, mimeType, buffer });

const open = (flags: string[]) =>
  openPanel(APP, undefined, undefined, {
    env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
    open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE, ...flags] }, deps)
  });

async function ready(page: Page, pickAt: () => Promise<unknown>) {
  await pickAt();
  await page.waitForTimeout(400);
  await page.locator('[data-testid=agents-mode]').click();
  await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 15_000 });
}

const thumbs = (page: Page) => page.locator('[data-testid=ai-shots] .shot');

const dispatchFiles = (page: Page, type: 'paste' | 'drop', pictures: Buffer[]) =>
  page.evaluate(
    ([kind, encoded]) => {
      const transfer = new DataTransfer();
      (encoded as string[]).forEach((data, i) => transfer.items.add(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], `p${i}.png`, { type: 'image/png' })));
      const target = document.querySelector(kind === 'paste' ? '[data-testid=ai-input]' : '.composer')!;
      const event = kind === 'paste' ? new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }) : new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true });
      target.dispatchEvent(event);
    },
    [type, pictures.map((p) => p.toString('base64'))] as const
  );

const withImages = await open([IMAGES_FLAG, `log=${PROMPT_LOG}`]);
{
  const { page } = withImages;
  await ready(page, () => withImages.pickAt('h1'));

  await page.locator('[data-testid=ai-plus]').click();
  const row = page.locator('[data-testid=ai-add-image]');
  assert.equal(await row.isDisabled(), false, 'Add image is enabled for an agent that reads images');
  assert.match(await row.innerText(), /Add image/);
  await page.screenshot({ path: join(SHOTS, '1-plus-sheet.png') });

  await row.click();
  await page.locator('[data-testid=ai-file]').setInputFiles([file('one.png', 'image/png', first)]);
  await thumbs(page).first().waitFor();
  await dispatchFiles(page, 'paste', [second]);
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=ai-shots] .shot').length === 2);
  await page.locator('[data-testid=ai-input]').fill('seen');
  assert.equal(await thumbs(page).count(), 2, 'file and paste both attach');
  await page.screenshot({ path: join(SHOTS, '2-thumbnails.png') });

  await dispatchFiles(page, 'drop', [first]);
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=ai-shots] .shot').length === 3);
  await thumbs(page).nth(2).locator('button').click();
  assert.equal(await thumbs(page).count(), 2, 'the cross removes one thumbnail');

  await page.locator('[data-testid=ai-send]').click();
  await page.locator('.agent', { hasText: 'Received 2 images (png, png)' }).waitFor();
  const [blocks] = readFileSync(PROMPT_LOG, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual(blocks.slice(0, 2), [{ type: 'image', data: first.toString('base64'), mimeType: 'image/png' }, { type: 'image', data: second.toString('base64'), mimeType: 'image/png' }], 'the fake agent received both image blocks, in order');
  assert.equal(blocks[2].type, 'text', 'the text follows the images');
  assert.ok(blocks[2].text.endsWith('seen'));
  assert.equal(readdirSync(IMAGES_DIR).length, 2, 'each image is stored once beside the chats');
  assert.equal(await page.locator('[data-testid=ai-sent-images] img').count(), 2, 'the transcript shows the sent images');
  assert.equal(await thumbs(page).count(), 0, 'sending clears the composer');

  await page.reload();
  await page.locator('[data-testid=agents-mode]').click();
  await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 15_000 });
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=ai-sent-images] img').length === 2);
  assert.equal(await page.locator('[data-testid=ai-sent-images] img').count(), 2, 'the thumbnails are still there after a reload');
  await page.screenshot({ path: join(SHOTS, '6-after-reload.png') });

  await page.locator('[data-testid=ai-sent-images] button').first().click();
  await page.locator('[data-testid=ai-zoom]').waitFor();
  await page.screenshot({ path: join(SHOTS, '3a-enlarged.png') });
  await page.locator('[data-testid=ai-zoom]').click();

  await page.locator('[data-testid=ai-input]').fill('Make the logo match these');
  await page.locator('[data-testid=ai-file]').setInputFiles([file('one.png', 'image/png', first), file('two.png', 'image/png', second)]);
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=ai-shots] .shot').length === 2);
  await page.locator('[data-testid=ai-send]').click();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=ai-sent-images] img').length === 4);
  await page.locator('[data-testid=ai-sent-images]').last().scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(SHOTS, '3-sent-in-transcript.png') });

  const six = Array.from({ length: MAX_IMAGES + 1 }, (_, i) => file(`n${i}.png`, 'image/png', i % 2 ? first : second));
  await page.locator('[data-testid=ai-file]').setInputFiles(six);
  await page.waitForFunction((n) => document.querySelectorAll('[data-testid=ai-shots] .shot').length === n, MAX_IMAGES);
  assert.match(await page.locator('[data-testid=ai-image-notice]').innerText(), /up to 5 images/);
  await page.screenshot({ path: join(SHOTS, '4-over-limit.png') });

  await page.locator('[data-testid=ai-shots] .shot button').first().click();
  await page.locator('[data-testid=ai-file]').setInputFiles([file('huge.png', 'image/png', Buffer.alloc(OVER_LIMIT_BYTES, 1))]);
  await page.waitForFunction(() => /5 MB/.test(document.querySelector('[data-testid=ai-image-notice]')?.textContent ?? ''));
  assert.equal(await thumbs(page).count(), MAX_IMAGES - 1, 'an image over 5 MB is not attached');

  await page.locator('[data-testid=ai-file]').setInputFiles([file('logo.svg', 'image/svg+xml', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))]);
  await page.waitForFunction(() => /PNG, JPG, WebP and GIF/.test(document.querySelector('[data-testid=ai-image-notice]')?.textContent ?? ''));
}
await withImages.close();

const without = await open([]);
{
  const { page } = without;
  await ready(page, () => without.pickAt('h1'));

  await page.locator('[data-testid=ai-plus]').click();
  const row = page.locator('[data-testid=ai-add-image]');
  assert.equal(await row.isDisabled(), true, 'Add image is disabled for an agent that cannot read images');
  assert.match(await row.innerText(), /This agent can't read images/);
  await page.screenshot({ path: join(SHOTS, '5-no-image-support.png') });
  await page.keyboard.press('Escape');

  await dispatchFiles(page, 'paste', [first]);
  await page.locator('[data-testid=ai-image-notice]').waitFor();
  assert.match(await page.locator('[data-testid=ai-image-notice]').innerText(), /can't read images/);
  assert.equal(await thumbs(page).count(), 0, 'a paste is refused');
}
await without.close();
process.exit(0);
