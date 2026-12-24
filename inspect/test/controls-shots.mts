import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AgentEventKind, type AgentSession, type OpenAgent } from '../src/host/ai/agent-session.ts';
import { seedTeam } from '../src/host/agent-files.ts';
import { DARK, openPanel } from './harness.mts';

const PAGE = 'src/routes/+page.svelte';
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const SHOTS = process.env.SHOTS_DIR ?? '/Users/andreabuttarelli/Documents/feega-videos/redesign/controls';
mkdirSync(SHOTS, { recursive: true });

const parent = realpathSync(mkdtempSync(join(tmpdir(), 'controls-')));
const root = join(parent, 'site');
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n');

const idleAgent: OpenAgent = async () => {
  const session: AgentSession = { id: 'fake', resumed: false, images: true, send: async () => void AgentEventKind, cancel: async () => undefined, answer: () => undefined, setMode: async () => undefined, setConfig: async () => undefined, close: () => undefined };

  return session;
};

await seedTeam(root, 'claude');
const panel = await openPanel(root, DARK, undefined, { env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }), open: idleAgent }, {});
const { page } = panel;
page.setDefaultTimeout(40_000);
page.on('pageerror', (e) => console.log('pageerror', (e.stack ?? e.message).slice(0, 1500)));
await page.setViewportSize({ width: 1440, height: 900 });

const written = () => readFileSync(join(root, PAGE), 'utf8');
const titleRule = () => /\.title\s*\{[^}]*\}/.exec(written())?.[0].replace(/\s+/g, ' ');
const shot = async (name: string) => (await page.waitForTimeout(700), page.screenshot({ path: join(SHOTS, `${name}.png`) }));
const at = (id: string) => page.locator(`[data-testid="${id}"]`);
let frame = page.frameLocator('iframe').nth(0);

await page.waitForTimeout(10_000);
for (let n = 0; n < 75 && !(await Promise.all(page.frames().map((f) => f.locator('#title').count().catch(() => 0)))).some(Boolean); n++) {
  await page.waitForTimeout(2000);
}
await shot('0-chat');
console.log('frames', await page.evaluate(() => [...document.querySelectorAll('iframe')].map((f) => f.getAttribute('data-testid') || f.className)));
await page.waitForTimeout(2500);
await shot('0-chat');
console.log('column:', await at('chat-column').count());

for (const n of [0, 1]) {
  if ((await page.frameLocator('iframe').nth(n).locator('#title').count()) > 0) {
    frame = page.frameLocator('iframe').nth(n);
    break;
  }
}
await page.mouse.click(756, 327);
await page.waitForTimeout(1500);
console.log('hand: nothing selected:', (await at('face-controls').count()) === 0);
await shot('0b-hand');
await at('pill-edit').click();
await page.waitForTimeout(1500);
console.log('column px in edit:', await at('chat-column').evaluate((el) => el.getBoundingClientRect().width));
for (let tries = 0; tries < 6 && (await at('face-controls').count()) === 0; tries++) {
  await page.mouse.click(756, 327);
  await page.waitForTimeout(2000);
}
await at('face-controls').waitFor();
await at('phone-element').waitFor();
await shot('1-title');
console.log('right bar count:', await page.locator('[data-testid="right-bar"]').count());
console.log('tiles:', await page.locator('[data-testid^="phone-tile-"]').evaluateAll((els) => els.map((el) => el.getAttribute('data-testid'))));
console.log('rule before:', titleRule());

await at('phone-tile-text').click();
await shot('2-text-page');
const range = at('phone-range-font-size');
await range.waitFor();
const was = await range.inputValue();
await range.fill(String(Number(was) + 16));
await page.waitForTimeout(4000);
console.log('size was', was, 'rule after:', titleRule(), written().match(/@media[^{]*\{[^}]*\{[^}]*\}/g));
await shot('3-size-bigger');

await page.keyboard.press('Meta+z');
await page.waitForTimeout(4000);
console.log('rule after undo:', titleRule());

await page.keyboard.press('Escape');
await page.waitForTimeout(800);
console.log('hand after second esc:', await (async () => (await page.keyboard.press('Escape'), await page.waitForTimeout(600), await at('pill-hand').getAttribute('aria-pressed')))());
console.log('controls gone after esc:', (await at('face-controls').count()) === 0);
await shot('4-chat-back');

await panel.close();
process.exit(0);
