import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_AGENTS } from '../src/agents/agent-def.ts';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { ToView } from '../src/messages.ts';
import { openPanel } from './harness.mts';

const AGENTS = DEFAULT_AGENTS.map((def) => ({ ...def, provider: 'opencode' }));
const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const HOME_PAGE = join(APP, 'src/routes/+page.svelte');
const FRAMES = '[data-testid="canvas-frame"]';
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(APP, undefined, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
  agents: async () => AGENTS,
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
const { page } = panel;
page.on('console', (m) => process.env.PROBE && console.log('console', m.text().slice(0, 300)));
await page.evaluate((m) => window.postMessage(m, '*'), { kind: ToView.AgentDefs, agents: AGENTS });
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const keys = () => page.$$eval(FRAMES, (els) => els.map((el) => `${el.getAttribute('data-key')}|${el.querySelector('iframe')?.getAttribute('data-ready') ?? '-'}|${el.querySelector('iframe')?.getAttribute('src') ?? ''}`));

await page.locator('[data-testid="pages-tab"]').click();
await page.locator('[data-testid="page-row"]').first().waitFor();
await page.locator('[data-testid=flows-mode]').click();
await page.locator('[data-testid="pages-canvas"]').waitFor();
await page.waitForFunction(() => document.querySelectorAll('[data-testid="canvas-frame"]').length >= 3, undefined, { timeout: 60_000 });
await page.locator('[data-testid="canvas-fit"]').click();
if ((await page.locator('[data-testid=canvas-chip]').count()) === 0) {
  await page.locator('[aria-label="Show details"]').click();
}
await page.waitForTimeout(12000);
console.log(await keys());
await shot('0-overview');

await page.locator('[data-testid=canvas-chip]').first().click();
await page.waitForTimeout(15000);
console.log(await keys());
await shot('1-expanded');
const card = (key: string) => page.locator(`${FRAMES}[data-key="${key}"]`);
const inCard = (key: string, selector: string) => page.frameLocator(`${FRAMES}[data-key="${key}"] iframe`).locator(selector);
const openIn = async (key: string, selector: string) => (await (await page.locator(`${FRAMES}[data-key="${key}"] iframe`).elementHandle())!.contentFrame())!.locator(selector).count();

assert.equal(await openIn('/::branch:b1', '[role=menu]'), 1, 'the menu card holds the menu open');
assert.equal(await openIn('/::branch:b2', '[role=menu]'), 2, 'the submenu card holds both menus open');
assert.equal(await openIn('/::branch:b3', '[role=dialog]'), 1, 'the dialog card holds the dialog open');
assert.equal(await page.locator('[data-testid=card-notice]').count(), 0, 'no card is broken');
assert.equal(await page.locator('[data-testid=canvas-broken]').count(), 0);
assert.equal(await page.locator('[data-testid=canvas-section]').count(), 2, 'Before and After login');
assert.equal(await page.locator('[data-testid=canvas-login-step]').count(), 1, 'a labelled login step');
await page.waitForTimeout(1500);
await shot('2-live-states');
await card('/::branch:b2').scrollIntoViewIfNeeded();
await page.waitForTimeout(500);
await shot('3-submenu-live');

const item = (await inCard('/::branch:b1', '[role=menuitem]').first().boundingBox())!;
await page.mouse.click(item.x + item.width / 2, item.y + item.height / 2);
await page.locator('[data-testid=ai-chip]').waitFor({ timeout: 15_000 });
assert.equal(await page.locator('[data-testid=pick-outline]').count(), 1, 'one click inside the open menu selects the element');
await page.waitForTimeout(1200);
await shot('4-element-in-menu-with-chat');
await page.keyboard.press('Escape');

const source = readFileSync(HOME_PAGE, 'utf8');
const SERVER = join(APP, 'src/routes/+page.server.js');
writeFileSync(HOME_PAGE, source.replace('>Add</button>', '>Create</button>'));
writeFileSync(SERVER, "import { error } from '@sveltejs/kit';\nexport const load = () => error(500, 'broken');\n");
for (let i = 0; i < 14; i++) {
  await page.waitForTimeout(1000);
  const n = await page.locator('[data-testid=card-notice][data-kind=broken]').count();
  console.log('poll', i, n, (await keys()).length);
  if (n > 0) {
    break;
  }
}
await page.waitForTimeout(1500);
console.log('alerts', await page.locator('[data-testid=card-notice-text]').allInnerTexts());
console.log('count', await page.locator('[data-testid=canvas-broken]').innerText().catch(() => 'none'));
await shot('5-broken-flow-alert');
writeFileSync(HOME_PAGE, source);
await import('node:fs').then((fs) => fs.rmSync(SERVER, { force: true }));
await panel.close();
