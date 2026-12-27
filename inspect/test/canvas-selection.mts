import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Frame } from '@playwright/test';
import type { AgentSession, OpenAgent } from '../src/host/ai/agent-session.ts';
import { ToView } from '../src/messages.ts';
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
const DOWNLOAD = '#site-links a';
const GROWN = `document.querySelector('.lead').style.paddingBottom = '90px'`;
const SHRUNK = `document.querySelector('.lead').style.paddingBottom = ''`;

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

let problem = '';

async function badgeOff() {
  const frame = await pageFrame();
  const el = await frame.locator(DOWNLOAD).first().evaluate((one) => {
    const { x, y, width, height } = one.getBoundingClientRect();

    return [x, y, width, height];
  });
  const inPage = (await at('check-outline').locator('.box[data-in-page]').count()) > 0;
  const holder = await (await frame.frameElement()).evaluate((one) => {
    const { x, y, width } = one.getBoundingClientRect();

    return { x, y, zoom: width / (one as HTMLElement).offsetWidth, card: one.closest('[data-key]')!.getAttribute('data-key') };
  });
  const drawn = inPage
    ? await frame.evaluate(() => [...document.querySelectorAll('[data-feega-mark]')].filter((one) => getComputedStyle(one).display !== 'none').map((one) => one.getBoundingClientRect()).map((m) => ({ text: '', box: [m.x, m.y, m.width, m.height] })))
    : (await page.locator(`[data-testid=check-markers] [data-key="${holder.card}"] [data-testid=check-outline]`).evaluateAll((els) => els.map((one) => ({ text: one.querySelector('.dot')!.getAttribute('aria-label')!.replace(/^Problem \d+: /, ''), m: one.getBoundingClientRect() })).map(({ text, m }) => ({ text, box: [m.x, m.y, m.width, m.height] })))).map(({ text, box: [x, y, w, h] }) => ({ text, box: [(x - holder.x) / holder.zoom, (y - holder.y) / holder.zoom, w / holder.zoom, h / holder.zoom] }));
  const near = drawn.map(({ text, box }) => ({ text, off: spread(box, el) })).filter(({ text }) => !problem || inPage || text === problem).sort((one, other) => one.off - other.off)[0];
  problem ||= near?.text ?? '';

  return near ? Math.round(near.off * 10) / 10 : Infinity;
}

async function follows(label: string, read: () => Promise<number>, waitMs = 1500) {
  const seen: number[] = [];
  const from = Date.now();
  let settled = -1;
  while (Date.now() - from < waitMs) {
    const now = await read();
    settled = now <= OFF_BY_PX ? (settled < 0 ? Date.now() - from : settled) : -1;
    seen.push(now);
    await page.waitForTimeout(100);
  }
  check(label, settled >= 0, { settledMs: settled, waitedMs: waitMs, worst: Math.max(...seen.filter(Number.isFinite)), hidden: seen.filter((one) => !Number.isFinite(one)).length, reads: seen.length, last: seen.at(-1) });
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

if (process.env.MARKS) {
  await at('check-outline').first().waitFor();
  await page.waitForTimeout(6000);
  const badge = badgeOff;
  const waitMs = Number(process.env.WAIT_MS ?? 1500);
  await follows('the badge starts on Download', badge);
  await (await pageFrame()).evaluate(GROWN);
  await follows('the badge follows a page that grows by itself', badge, waitMs);
  await shot('7-marks-grown');
  await page.mouse.move(1000, 500);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, 60);
  await page.keyboard.up('Control');
  await follows('the badge is on Download after a zoom', badge);
  await page.mouse.wheel(0, 80);
  await follows('the badge is on Download after a pan', badge);
  await panel.reply({ kind: ToView.AgentPoint, point: { agent: 'lead', route: '/', selector: DOWNLOAD, label: 'reading' } } as never);
  await at('agent-cursor').first().waitFor();
  await page.waitForTimeout(1500);
  const cursorOff = async () => {
    const tip = await at('agent-cursor').first().evaluate((one) => ({ x: one.getBoundingClientRect().x, y: one.getBoundingClientRect().y }));
    const holder = await (await (await pageFrame()).frameElement()).evaluate((one) => ({ y: one.getBoundingClientRect().y, zoom: one.getBoundingClientRect().width / (one as HTMLElement).offsetWidth }));
    const middle = await (await pageFrame()).locator(DOWNLOAD).first().evaluate((one) => one.getBoundingClientRect().y + one.getBoundingClientRect().height / 2);

    return Math.round(((tip.y - holder.y) / holder.zoom - middle) * 10) / 10;
  };
  const resting = await cursorOff();
  await (await pageFrame()).evaluate(SHRUNK);
  await follows('the badge comes back', badge, waitMs);
  await follows('the agent cursor stays on Download', async () => Math.abs((await cursorOff()) - resting), waitMs);
  await (await pageFrame()).evaluate('location.reload()');
  await page.waitForTimeout(8000);
  await follows('the badge is on Download after a reload', badge);
  await (await pageFrame()).evaluate(GROWN);
  await follows('the badge follows a reloaded page', badge, waitMs);
  await click('#title');
  const size = page.locator('[data-row="font-size"] input').first();
  await size.fill('110');
  await size.press('Enter');
  await follows('the badge follows a bigger title', badge, Math.max(waitMs, 4000));
  await shot('8-marks-title');
  await panel.close();
  assert.deepEqual(failed, []);
  process.exit(0);
}

if (process.env.LAYERS) {
  const rowOf = async (selector: string) => page.locator(`[data-layer="${await (await pageFrame()).locator(selector).first().getAttribute('data-feega-src')}"]`).first();
  const pickRow = async (selector: string, modifiers: ('Shift' | 'Meta')[] = []) => {
    await (await rowOf(selector)).click({ position: { x: 60, y: 10 }, modifiers });
    await page.waitForTimeout(1800);
  };
  const lit = () => page.locator('[data-layer][aria-selected=true]').count();
  await click('#title');
  if ((await page.locator('[data-layer]').count()) === 0) {
    await page.keyboard.press('Meta+Shift+Backslash');
    await page.locator('[data-layer]').first().waitFor();
  }
  await pickRow('#title');
  await expect('a layer selects one', { count: 1, on: ['#title'], panel: null });
  await pickRow('#cta', ['Meta']);
  await expect('cmd click in Layers adds the button', { count: 2, on: ['#title', '#cta'], panel: '2 elements selected' });
  check('two rows are lit', (await lit()) === 2, await lit());
  await shot('9-layers-cmd');
  await pickRow('#cta', ['Meta']);
  await expect('cmd click again takes it off', { count: 1, on: ['#title'], panel: null });
  await pickRow('#cta', ['Shift']);
  await expect('shift click in Layers takes the range', { count: 3, on: ['#title', '.lead', '#cta'], panel: '3 elements selected' });
  await shot('10-layers-shift');
  await click('#docs', true);
  await expect('shift click in the canvas adds to the range', { count: 4, on: ['#title', '.lead', '#cta', '#docs'], panel: '4 elements selected' });
  await pickRow('.lead');
  await expect('a plain layer click leaves one', { count: 1, on: ['.lead'], panel: null });
  await panel.close();
  assert.deepEqual(failed, []);
  process.exit(0);
}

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
