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
}
console.log('screens', await page.locator('[data-testid="map-screen"]').count(), 'pictures', await page.locator('[data-testid="map-screen"] img').count(), 'rings', await page.locator('svg.over rect').count());
await page.waitForTimeout(1500);
await page.screenshot({ path: join(SHOTS, 'real-1440.png') });

for (let i = 0; i < 2; i++) {
  await page.getByLabel('Zoom out').click();
  await page.waitForTimeout(300);
}
await page.waitForTimeout(1000);
await page.screenshot({ path: join(SHOTS, 'real-zoomed-out.png') });

await panel.close();
process.exit(0);
