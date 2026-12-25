process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';
process.env.PANEL_PORT ??= '6179';

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Frame } from '@playwright/test';
import type { CloudComment } from '../src/host/cloud-api.ts';
import type { CommentsCloud } from '../src/host/comments.ts';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS!;
const SETTLE_MS = 2500;
const READY_MS = 90_000;
const SCROLL_PX = 200;
const NEAR_PX = 60;
const CLASSIC_DESKTOP = 810;
const failed: string[] = [];
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'height-actions-'));
cpSync(fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url)), root, { recursive: true });
symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(root, 'node_modules'));
appendFileSync(join(root, 'src/routes/+page.svelte'), '\n<div style="height:600px"></div>\n<canvas id="stage" style="display:block;width:100%;height:100vh;background:#123"></canvas>\n');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root }).toString();
git('init', '-q', '-b', 'main');
git('add', 'src', 'package.json');
git('-c', 'user.name=Shots', '-c', 'user.email=shots@example.com', 'commit', '-q', '-m', 'Site');

const stored: CloudComment[] = [];
const cloud: CommentsCloud = {
  sessionId: () => 's1',
  api: {
    comments: async () => [...stored],
    addComment: async (id, draft) => {
      const made = { id: `c${stored.length + 1}`, sessionId: id, authorId: 'u1', authorName: 'Ada', createdAt: new Date().toISOString(), resolvedAt: null, resolvedBy: null, ...draft, parentId: draft.parentId ?? null } as CloudComment;
      stored.push(made);
      return made;
    },
    resolve: async () => stored[0]
  }
};

const panel = await openPanel(root, undefined, cloud);
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
await page.evaluate(() => window.postMessage({ kind: 'share', state: 'live', available: true, name: 'Ada', visibility: 'link', orgSharing: false, teamUrl: '', url: 'https://x.test/s1', visitors: [], notice: false }, '*'));

const check = (label: string, ok: boolean, seen?: unknown) => {
  console.log(ok ? 'PASS' : 'FAIL', label, seen === undefined ? '' : JSON.stringify(seen));
  ok || failed.push(label);
};
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const at = (id: string) => page.locator(`[data-testid="${id}"]`);

async function pageFrame(selector: string): Promise<Frame> {
  const until = Date.now() + READY_MS;
  while (Date.now() < until) {
    for (const frame of page.frames().slice(1)) {
      const holder = await frame.frameElement().catch(() => null);
      const ready = await holder?.evaluate((el) => el.closest('[data-testid=pages-canvas] [data-key]')?.querySelector('iframe') === el && (el as HTMLElement).dataset.ready === 'true').catch(() => false);
      if (ready && (await frame.locator(selector).count().catch(() => 0)) > 0) {
        return frame;
      }
    }
    await page.waitForTimeout(1000);
  }
  throw new Error(`no ready card with ${selector}`);
}

async function screenPoint(frame: Frame, selector: string) {
  const spot = await frame.locator(selector).first().evaluate((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();

    return { x: x + width / 2, y: y + height / 2 };
  });
  const holder = await (await frame.frameElement()).evaluate((el) => {
    const { x, y, width } = el.getBoundingClientRect();

    return { x, y, zoom: width / (el as HTMLElement).offsetWidth };
  });

  return { x: holder.x + spot.x * holder.zoom, y: holder.y + spot.y * holder.zoom };
}

async function choose(id: string) {
  if ((await at('pill-more').count()) > 0) {
    (await at('pill-menu').count()) === 0 && (await at('pill-more').click());
    (await at('menu-row-page-height').count()) > 0 && (await at('menu-row-page-height').click());
    await at(`menu-choice-${id}`).click();
  } else {
    await at('more-toggle').click();
    await at(`page-height-${id}`).click();
  }
  await page.waitForTimeout(SETTLE_MS);
}

let frame = await pageFrame('#title');
await page.waitForTimeout(3000);
if ((await at('pill-edit').count()) > 0) {
  await at('pill-edit').click();
  await page.waitForTimeout(1500);
}
{
  await choose('classic');
  frame = await pageFrame('#title');
  await frame.evaluate((px) => window.scrollBy(0, px), SCROLL_PX);
  await page.waitForTimeout(1500);
  check('the card is scrolled inside', (await frame.evaluate(() => scrollY)) >= SCROLL_PX - 1);
}

await panel.pickAt('.lead');
await page.waitForTimeout(500);
await at('comment-start').click();
await at('comment-input').fill('Tighter here');
await at('comment-send').click();
await page.waitForTimeout(1500);
console.log('comment', JSON.stringify({ n: stored.length, file: stored[0]?.sourceFile, line: stored[0]?.sourceLine, selector: (stored[0] as unknown as { selector?: string })?.selector }));
check('the comment is stored on the picked element', stored.length === 1 && String(stored[0].sourceFile).endsWith('+page.svelte'));
await shot('9-comment');

const press = await screenPoint(frame, '#cta');
await page.mouse.move(press.x, press.y, { steps: 4 });
await page.mouse.click(press.x, press.y);
await page.waitForTimeout(1800);

const stageMetrics = () => frame.locator('#stage').evaluate((el) => ({ h: el.getBoundingClientRect().height, vh: innerHeight }));
await frame.locator('#stage').evaluate((el) => el.scrollIntoView());
await page.waitForTimeout(1500);
const classicStage = await stageMetrics();
check('a 100vh canvas fills the fixed card', classicStage.h === classicStage.vh && classicStage.h === CLASSIC_DESKTOP, classicStage);
await shot('12-game-classic');
await choose('device');
frame = await pageFrame('#stage');
await frame.locator('#stage').evaluate((el) => el.scrollIntoView());
await page.waitForTimeout(1500);
const deviceStage = await stageMetrics();
check('and the device screen card', deviceStage.h === deviceStage.vh, deviceStage);
await shot('12-game-device');

await panel.close();
assert.equal(failed.length, 0, failed.join('\n'));
process.exit(0);
