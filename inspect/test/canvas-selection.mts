import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Frame } from '@playwright/test';
import type { AgentSession, OpenAgent } from '../src/host/ai/agent-session.ts';
import { seedTeam } from '../src/host/agent-files.ts';
import { DARK, openPanel } from './harness.mts';

const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SHOTS = process.env.SHOTS_DIR ?? '/Users/andreabuttarelli/Documents/feega-videos/redesign/canvas-selection';
const LAYOUT = process.env.LAYOUT_CHAT ? 'chat' : 'classic';
const OFF_BY_PX = 1.5;
mkdirSync(SHOTS, { recursive: true });

const root = join(realpathSync(mkdtempSync(join(tmpdir(), 'canvas-selection-'))), 'site');
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n');

const idleAgent: OpenAgent = async () => ({ id: 'fake', resumed: false, images: true, send: async () => undefined, cancel: async () => undefined, answer: () => undefined, setMode: async () => undefined, setConfig: async () => undefined, close: () => undefined }) as AgentSession;

await seedTeam(root, 'claude');
const panel = await openPanel(root, DARK, undefined, { env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }), open: idleAgent }, {});
const { page } = panel;
page.on('pageerror', (e) => console.log('pageerror', (e.stack ?? e.message).slice(0, 600)));
await page.setViewportSize({ width: 1440, height: 900 });

const at = (id: string) => page.locator(`[data-testid="${id}"]`);
const failed: string[] = [];

function check(label: string, ok: boolean, seen?: unknown) {
  console.log(ok ? 'PASS' : 'FAIL', label, seen === undefined ? '' : JSON.stringify(seen));
  if (!ok) {
    failed.push(label);
  }
}

const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${LAYOUT}-${process.env.SHOT_TAG ?? 'after'}-${name}.png`) });

async function pageFrame(): Promise<Frame> {
  for (let tries = 0; tries < 60; tries++) {
    for (const frame of page.frames().slice(1)) {
      const holder = await frame.frameElement().catch(() => null);
      const inCanvas = await holder?.evaluate((el) => el.closest('[data-testid=pages-canvas] [data-key]') !== null && (el as HTMLElement).dataset.ready === 'true').catch(() => false);
      if (inCanvas && (await frame.locator('#title').count().catch(() => 0)) > 0) {
        return frame;
      }
    }
    await page.waitForTimeout(1000);
  }
  throw new Error('the canvas page never got ready');
}

async function middleOf(selector: string) {
  const frame = await pageFrame();
  const box = await frame.locator(selector).first().evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const { x, y, width, height } = range.getBoundingClientRect();

    return { x: x + Math.min(width / 2, 60), y: y + height / 2 };
  });
  const holder = await (await frame.frameElement()).evaluate((el) => {
    const { x, y, width } = el.getBoundingClientRect();

    return { x, y, zoom: width / (el as HTMLElement).offsetWidth };
  });

  return { x: holder.x + box.x * holder.zoom, y: holder.y + box.y * holder.zoom };
}

async function click(selector: string, shift = false) {
  const { x, y } = await middleOf(selector);
  await page.mouse.move(x, y, { steps: 4 });
  shift && (await page.keyboard.down('Shift'));
  await page.mouse.click(x, y);
  shift && (await page.keyboard.up('Shift'));
  await page.waitForTimeout(1800);
}

const picked = () => at('pick-outline').count();

const spread = (a: number[], b: number[]) => Math.max(...a.map((side, i) => Math.abs(side - b[i])));

async function outlined(selector: string) {
  const frame = await pageFrame();
  const box = await frame.locator(selector).first().evaluate((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();

    return [x, y, width, height];
  });
  const inPage = (await page.locator('[data-testid="pick-outline"][data-in-page]').count()) > 0;
  const holder = await (await frame.frameElement()).evaluate((el) => {
    const { x, y, width } = el.getBoundingClientRect();

    return { x, y, zoom: width / (el as HTMLElement).offsetWidth };
  });
  const marks = inPage
    ? await frame.evaluate(() => [...document.querySelectorAll('[data-feega-mark]')].filter((one) => getComputedStyle(one).display !== 'none').map((one) => one.getBoundingClientRect()).map((m) => [m.x, m.y, m.width, m.height]))
    : (await at('pick-outline').evaluateAll((els) => els.map((el) => el.getBoundingClientRect()).map((m) => [m.x, m.y, m.width, m.height]))).map(([x, y, w, h]) => [(x - holder.x) / holder.zoom, (y - holder.y) / holder.zoom, w / holder.zoom, h / holder.zoom]);

  return { on: marks.some((mark) => spread(mark, box) <= OFF_BY_PX), inPage, box: box.map(Math.round), marks: marks.map((mark) => mark.map(Math.round)) };
}

const multi = async () => ((await at('multi-selection').count()) ? at('multi-selection').locator('strong').innerText() : null);

async function expect(label: string, wanted: { count: number; on: string[]; panel: string | null }) {
  const count = await picked();
  const boxes = await Promise.all(wanted.on.map(outlined));
  const heading = await multi();
  check(label, count === wanted.count && boxes.every((one) => one.on) && heading === wanted.panel, { count, heading, boxes });
}

await pageFrame();
await page.waitForTimeout(4000);
if ((await at('pill-edit').count()) > 0) {
  await at('pill-edit').click();
  await page.waitForTimeout(1500);
}
if (process.env.PAGE_SINGLE) {
  await at('page-mode-single').click();
  await page.waitForTimeout(4000);
}
await shot('0-ready');

await click('#title');
await expect('click selects the title', { count: 1, on: ['#title'], panel: null });
await click('.lead', true);
await expect('shift click adds the lead', { count: 2, on: ['#title', '.lead'], panel: '2 elements selected' });
await shot('1-two');
await click('#start', true);
await expect('shift click adds a third', { count: 3, on: ['#title', '.lead', '#start'], panel: '3 elements selected' });
await shot('2-three');
await click('#start', true);
await expect('shift click takes the last one off', { count: 2, on: ['#title', '.lead'], panel: '2 elements selected' });
await click('#title', true);
await expect('shift click takes the first one off', { count: 1, on: ['.lead'], panel: null });
await click('#title', true);
await expect('shift click adds it back', { count: 2, on: ['#title', '.lead'], panel: '2 elements selected' });
await click('#docs');
await expect('plain click replaces', { count: 1, on: ['#docs'], panel: null });
await click('#title');
await click('.lead', true);
if ((await at('multi-keep-primary').count()) > 0) {
  await at('multi-keep-primary').click();
  await page.waitForTimeout(1000);
}
await expect('keep only leaves the last one', { count: 1, on: ['.lead'], panel: null });

if (process.env.GROW) {
  await click('#title');
  const size = page.locator('[data-row="font-size"] input').first();
  console.log('size field', await size.count(), 'rows', await page.locator('[data-row]').evaluateAll((els) => els.map((el) => el.getAttribute('data-row')).slice(0, 40)));
  for (const px of ['72', '110']) {
    await size.fill(px);
    await size.press('Enter');
    await page.waitForTimeout(300);
    console.log('soon', JSON.stringify(await outlined('#title')));
    await page.waitForTimeout(3500);
    const { on, box, marks } = await outlined('#title');
    check(`outline follows the title at ${px}px`, on, { box, marks });
    await shot(`3-size-${px}`);
  }
  await click('#docs');
  const text = at('phone-text');
  console.log('text field', await text.count());
  if ((await text.count()) > 0) {
    await text.fill('Read every page of the long documentation');
    await text.press('Enter');
    await page.waitForTimeout(3500);
    const seen = await outlined('#docs');
    check('outline follows a longer text', seen.on, seen);
    await shot('4-text');
  }
  await click('#title');
  await click('.lead', true);
  await size.fill('30');
  await size.press('Enter');
  await page.waitForTimeout(3500);
  await expect('one size lands on both and both stay outlined', { count: 2, on: ['#title', '.lead'], panel: '2 elements selected' });
  const sizes = await Promise.all(['#title', '.lead'].map(async (one) => (await pageFrame()).locator(one).evaluate((el) => getComputedStyle(el).fontSize)));
  check('both are 30px', sizes.every((one) => one === '30px'), sizes);
  await shot('6-both');
  await click('.lead');
  const spot = await middleOf('.lead');
  await page.mouse.dblclick(spot.x, spot.y);
  await page.waitForTimeout(1500);
  await page.keyboard.press('Meta+a');
  await page.keyboard.type('Briefs, timelines and assets in one place your whole team can edit, share, review and publish together without leaving the page, twice over.');
  await page.waitForTimeout(500);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(3500);
  console.log('lead now', await (await pageFrame()).locator('.lead').innerText());
  const lead = await outlined('.lead');
  check('outline follows text typed in the page', lead.on, lead);
  await shot('5-typed');
  console.log(/<h1.*|<p class="lead.*|<a id="docs.*/g[Symbol.match](readFileSync(join(root, 'src/routes/+page.svelte'), 'utf8')));
}

await panel.close();
assert.deepEqual(failed, []);
process.exit(0);
