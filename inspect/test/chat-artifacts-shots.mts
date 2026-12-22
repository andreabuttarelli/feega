import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import type { Page } from '@playwright/test';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const WIDTH = 480;
const HEIGHT = 300;
const PALETTE = [
  [[255, 81, 0], [38, 120, 255]],
  [[38, 120, 255], [20, 24, 40]],
  [[255, 190, 80], [255, 81, 0]],
  [[40, 200, 150], [38, 120, 255]]
];
mkdirSync(SHOTS, { recursive: true });
rmSync(join(tmpdir(), 'feega-artifact-images'), { recursive: true, force: true });
process.env.CHAT_IMAGES_DIR = join(tmpdir(), 'feega-artifact-images');

const work = mkdtempSync(join(tmpdir(), 'feega-artifacts-'));
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const app = join(work, 'app');
cpSync(SOURCE, app, { recursive: true });
symlinkSync(MODULES, join(app, 'node_modules'));
const git = (...args: string[]) => execFileSync('git', args, { cwd: app });
git('init', '-q', '-b', 'main');
git('config', 'user.name', 'Shots');
git('config', 'user.email', 'shots@example.com');
writeFileSync(join(app, '.gitignore'), 'node_modules\n');
git('add', '-A');
git('commit', '-q', '-m', 'Site');
const out = join(work, 'boards-mockup');
mkdirSync(out);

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
      const card = x > 60 && x < 420 && y > 50 && y < 250 && (x + y) % 90 > 6;
      [0, 1, 2].forEach((i) => (row[1 + x * 3 + i] = card ? 248 : Math.round(from[i]! + (to[i]! - from[i]!) * t)));
    }
    return row;
  });
  const header = Buffer.alloc(13);
  header.writeUInt32BE(WIDTH, 0);
  header.writeUInt32BE(HEIGHT, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]);
}

const NAMES = ['1-board-switcher', '2-board-empty', '3-board-menu', '4-board-share'];
NAMES.forEach((name, i) => writeFileSync(join(out, `${name}.png`), png(PALETTE[i]![0]!, PALETTE[i]![1]!)));
writeFileSync(
  join(out, 'preview.html'),
  '<!doctype html><html><body style="margin:0;font-family:system-ui;background:#0d1020;color:#fff;padding:48px"><h1 style="font-size:56px;margin:0 0 12px">Boards</h1><p style="font-size:24px;opacity:.7">A canvas for everything your agent makes.</p><div style="display:flex;gap:24px;margin-top:40px"><div style="flex:1;height:260px;border-radius:24px;background:linear-gradient(135deg,#ff5100,#2678ff)"></div><div style="flex:1;height:260px;border-radius:24px;background:#1b2140"></div><div style="flex:1;height:260px;border-radius:24px;background:#1b2140"></div></div></body></html>'
);
writeFileSync(join(out, 'notes.md'), ['# Boards: first pass', '', 'The switcher lives in the top bar. Each board keeps its own artifacts.', '', '- Empty state asks for a first artifact', '- The menu offers rename, share and delete', '- Sharing reuses the project invite', '', 'Open questions: limits per plan, and how boards sync across machines.'].join('\n'));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc2=duration=3:size=640x400:rate=24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(out, 'walkthrough.mp4')]);

const pathOf = (name: string) => join(out, name);
const images = NAMES.map((name) => pathOf(`${name}.png`));

const imageMessage = ['Mockups are ready:', '', ...images.slice(0, 3).map((path) => `- \`${path}\``), '', '| screen | file |', '| --- | --- | ', `| switcher | ${images[0]} |`, `| empty | ${images[1]} |`, `| share | ${images[3]} |`].join('\n');
const filesMessage = ['The preview, the notes and a short walkthrough:', '', `- \`${pathOf('preview.html')}\``, `- \`${pathOf('notes.md')}\``, `- \`${pathOf('walkthrough.mp4')}\``].join('\n');
writeFileSync(join(work, 'images.md'), imageMessage);
writeFileSync(join(work, 'files.md'), filesMessage);


const panel = await openPanel(app, undefined, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
const { page } = panel;
const tick = setInterval(() => void page.screenshot({ path: join(work, 'debug.png') }).catch(() => undefined), 8000);

async function say(page: Page, file: string) {
  await page.locator('[data-testid=ai-input]').fill(`say ${file}`);
  await page.locator('[data-testid=ai-send]').click();
}

await page.setViewportSize({ width: 900, height: 800 });
await page.waitForTimeout(800);
await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'designer', name: 'Designer', role: 'Makes mockups', provider: 'opencode', instructions: 'Design.' }] }, '*'));
await panel.pickAt('h1');
await page.waitForTimeout(600);
await page.locator('[data-testid=rail-agent][data-slug=designer]').click();
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 15_000 });

await say(page, join(work, 'images.md'));
await page.waitForFunction(() => document.querySelectorAll('[data-testid=chat-thumb]').length === 4, undefined, { timeout: 15_000 });
assert.equal(await page.locator('.agent .file-chip').count(), 6, 'every path, in the list and the table, is a chip');
assert.equal(await page.locator('.agent code').count(), 0, 'no path is left as a plain code span');
await page.locator('[data-testid=chat-thumbs]').scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
await page.screenshot({ path: join(SHOTS, '1-image-grid.png') });

await page.locator('[data-testid=chat-thumb]').nth(1).click();
await page.locator('[data-testid=chat-viewer]').waitFor();
assert.equal(await page.locator('[data-testid=chat-viewer-count]').innerText(), '2 / 4');
await page.waitForTimeout(300);
await page.screenshot({ path: join(SHOTS, '2-lightbox.png') });
await page.keyboard.press('ArrowRight');
assert.equal(await page.locator('[data-testid=chat-viewer-count]').innerText(), '3 / 4');
await page.keyboard.press('Escape');
assert.equal(await page.locator('[data-testid=chat-viewer]').count(), 0, 'Escape closes the lightbox');

await page.locator('.agent .file-chip').first().click();

await say(page, join(work, 'files.md'));
await page.locator('[data-kind=html] iframe').waitFor({ timeout: 15_000 });
await page.locator('[data-kind=video] video').waitFor();
await page.locator('[data-kind=markdown]').waitFor();
await page.locator('[data-kind=html]').scrollIntoViewIfNeeded();
await page.waitForTimeout(800);
await page.screenshot({ path: join(SHOTS, '3-html-card.png') });
await page.locator('[data-kind=markdown]').scrollIntoViewIfNeeded();
await page.waitForTimeout(300);
await page.screenshot({ path: join(SHOTS, '4-markdown-card.png') });
await page.locator('[data-kind=video]').scrollIntoViewIfNeeded();
await page.waitForTimeout(1200);
await page.screenshot({ path: join(SHOTS, '5-video-card.png') });

await page.locator('[data-kind=markdown] [data-testid=chat-artifact-open]').click();
await page.locator('[data-testid=chat-reader]').waitFor();
await page.waitForTimeout(300);
await page.screenshot({ path: join(SHOTS, '6-markdown-reader.png') });
await page.keyboard.press('Escape');

await page.locator('[data-kind=html] [data-testid=chat-artifact-open]').click();
await page.locator('[data-testid=chat-viewer] iframe').waitFor();
await page.waitForTimeout(400);
await page.screenshot({ path: join(SHOTS, '7-html-full.png') });
await page.keyboard.press('Escape');

const frameSandbox = await page.locator('[data-kind=html] iframe').getAttribute('sandbox');
assert.equal(frameSandbox, '', 'the preview runs with every sandbox restriction');

clearInterval(tick);
await panel.close();
process.exit(0);
