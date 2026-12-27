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

const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');
const metric = async (name: string) => (await cdp.send('Performance.getMetrics')).metrics.find((one) => one.name === name)!.value;
const EVENTS = 200;

async function measure(label: string, ctrl: boolean) {
  const box = (await page.locator('[data-testid="flow-map"]').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const [script0, task0] = [await metric('ScriptDuration'), await metric('TaskDuration')];
  const began = Date.now();
  for (let index = 0; index < EVENTS; index++) {
    ctrl ? await page.keyboard.down('Control') : undefined;
    await page.mouse.wheel(0, ctrl ? (index % 2 === 0 ? -40 : 40) : (index % 2 === 0 ? 60 : -60));
    ctrl ? await page.keyboard.up('Control') : undefined;
  }
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(null))));
  const script = ((await metric('ScriptDuration')) - script0) * 1000;
  const task = ((await metric('TaskDuration')) - task0) * 1000;
  console.log(label, 'script ms/event', (script / EVENTS).toFixed(2), 'task ms/event', (task / EVENTS).toFixed(2), 'wall ms/event', ((Date.now() - began) / EVENTS).toFixed(1));
}

console.log('screens', await page.locator('[data-testid="map-screen"]').count(), 'pictures', await page.locator('[data-testid="map-screen"] img').count());
await measure('pan', false);
await measure('zoom', true);
console.log('heap MB', ((await metric('JSHeapUsedSize')) / 1048576).toFixed(0), 'nodes', await metric('Nodes'), 'documents', await metric('Documents'));

process.exit(0);
