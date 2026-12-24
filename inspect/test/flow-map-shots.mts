process.env.DSF ??= '1';
import { mkdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { AgentEventKind, type AgentSession, type OpenAgent } from '../src/host/ai/agent-session.ts';
import { seedTeam } from '../src/host/agent-files.ts';
import { DARK, openPanel } from './harness.mts';

const SOURCE = process.env.MAP_PROJECT!;
const SHOTS = process.env.SHOTS_DIR ?? '/Users/andreabuttarelli/Documents/feega-videos/redesign/map';
const PICTURE_WAIT_MS = Number(process.env.PICTURE_WAIT_MS ?? 120_000);
mkdirSync(SHOTS, { recursive: true });

const root = realpathSync(SOURCE);
if (!root.includes('map-fixture')) {
  throw new Error('MAP_PROJECT must be the map-fixture copy');
}

const idleAgent: OpenAgent = async () => {
  const session: AgentSession = { id: 'fake', resumed: false, images: true, send: async () => void AgentEventKind, cancel: async () => undefined, answer: () => undefined, setMode: async () => undefined, setConfig: async () => undefined, close: () => undefined };

  return session;
};

await seedTeam(root, 'claude');
const panel = await openPanel(root, DARK, undefined, { env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }), open: idleAgent }, {});
const { page } = panel;
page.setDefaultTimeout(60_000);
page.on('console', (m) => (m.text().includes('MAPLOG') || m.text().includes('[feega]')) && console.log(m.text()));
page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 200)));
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(20_000);

await page.locator('[data-testid="tab-plus"]').click();
await page.getByText('app flows', { exact: true }).first().click();
await page.locator('[data-testid="flow-map"]').waitFor();

const until = Date.now() + PICTURE_WAIT_MS;
while (Date.now() < until && (await page.locator('[data-testid="map-screen"] img').count()) < Number(process.env.WANT_PICTURES ?? 4)) {
  await page.waitForTimeout(3000);
  const probe = await page.evaluate(() => [...document.querySelectorAll('iframe[aria-hidden=true]')].map((frame) => `${frame.getBoundingClientRect().width}x${frame.getBoundingClientRect().height} ${(frame as HTMLIFrameElement).contentWindow ? 'win' : 'nowin'}`));
  probe.length > 0 && console.log('hidden frames', probe.join(' | '));
}
const widths = await page.evaluate(() => [...document.querySelectorAll('[data-testid="map-screen"] img')].map((img) => (img as HTMLImageElement).naturalWidth));
console.log('image widths', widths.join(','));
const html = await (await fetch(panel.url)).text();
console.log('stamped in served html', (html.match(/data-feega-src=/g) ?? []).length, panel.url);
const crops = await page.evaluate(() => [...document.querySelectorAll('[data-testid="map-screen"]')].map((node) => `${node.getAttribute('data-route')}:${node.querySelectorAll('.crop').length}`));
console.log('crops', crops.join(' '));
const outside = await page.evaluate(() => {
  const pictures = [...document.querySelectorAll('[data-testid="map-screen"] img')].map((img) => img.getBoundingClientRect());
  return [...document.querySelectorAll('svg.over rect.ring')].filter((ring) => {
    const box = ring.getBoundingClientRect();
    return !pictures.some((pic) => box.left >= pic.left - 2 && box.right <= pic.right + 2 && box.top >= pic.top - 2 && box.bottom <= pic.bottom + 2);
  }).length;
});
console.log('menu', await page.getByTestId('map-menu').count(), await page.getByTestId('map-menu').allInnerTexts(), JSON.stringify(await page.getByTestId('map-menu').boundingBox()));
console.log('rings outside their picture', outside);
if (outside > 0) {
  process.exitCode = 1;
}
console.log('screens', await page.locator('[data-testid="map-screen"]').count(), 'pictures', await page.locator('[data-testid="map-screen"] img').count(), 'rings', await page.locator('svg.over rect.ring').count());
await page.waitForTimeout(1500);
await page.screenshot({ path: join(SHOTS, 'real-1440.png') });
await page.locator('[data-testid="map-screen"] .whole').first().click({ position: { x: 200, y: 400 } });
await page.waitForTimeout(400);
await page.screenshot({ path: join(SHOTS, 'real-selected.png') });
const before = await page.getByTestId('map-edge').count();
const heads = page.getByTestId('map-arrowhead');
if ((await heads.count()) > 0) {
  const target = await heads.first().evaluate((node) => node.closest('g')?.querySelector('polygon')?.getAttribute('points') ?? '');
  await heads.first().dispatchEvent('click');
  await page.waitForTimeout(300);
  const tops = await page.locator('.node').evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().top)));
  console.log('edge labels', before, 'arrow click, node tops', JSON.stringify(tops), target.length > 0);
}
console.log('picked', await page.locator('.whole.picked').count(), 'open pill', await page.locator('.pick').count());
await page.keyboard.press('Escape');
const folds = page.getByTestId('map-fold');
if ((await folds.count()) > 0) {
  await folds.first().dispatchEvent('click');
  await page.waitForTimeout(Number(process.env.FOLD_WAIT_MS ?? 20000));
  console.log('tree', await page.getByTestId('map-tree').count(), 'tiles', await page.locator('.tile').count(), 'tile pictures', await page.locator('.tile img').count());
  for (let turn = 0; turn < 40 && !(await page.locator('.tile').first().evaluate((node) => { const box = node.getBoundingClientRect(); return box.top > 120 && box.bottom < window.innerHeight - 100; }).catch(() => false)); turn++) {
    await page.mouse.move(900, 500);
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(80);
  }
  await page.screenshot({ path: join(SHOTS, 'real-folded.png') });
  await folds.first().dispatchEvent('click');
}
console.log('after esc', await page.locator('.whole.picked').count());
await page.locator('[data-testid="map-flows"] .head').click();
console.log('record button', await page.getByTestId('map-flow-record').count());
await page.screenshot({ path: join(SHOTS, 'real-flows-pill.png') });

for (let i = 0; i < 2; i++) {
  await page.getByLabel('Zoom out').click();
  await page.waitForTimeout(300);
}
await page.waitForTimeout(1000);
await page.screenshot({ path: join(SHOTS, 'real-zoomed-out.png') });

await panel.close();
process.exit(0);
