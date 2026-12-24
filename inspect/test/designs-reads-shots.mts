import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { saveAgent } from '../src/host/agent-files.ts';
import { LEAD } from '../src/agents/agent-def.ts';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

await saveAgent(APP, { ...LEAD, slug: 'designer' });
const panel = await openPanel(APP, undefined, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p.startsWith('/bin/'), appName: '', extensions: [] }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
});
const { page } = panel;
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const settle = (ms: number) => page.waitForTimeout(ms);
const count = (id: string) => page.locator(`[data-testid=${id}]`).count();

await settle(6000);
await page.locator('[data-testid=first-run-skip]').click({ timeout: 2000 }).catch(() => undefined);
await settle(1000);

const input = page.locator('.chat-column textarea').first();
await input.fill('bring this in https://www.figma.com/design/Screens555/Studio-screens');
await input.press('Enter');
await settle(4000);
await shot('1-link-card-picture');
console.log('LINK PICTURE', await count('design-link-picture'));

await page.locator('[data-testid=tab-plus]').click();
await settle(300);
await page.locator('[data-testid=tab-kind][data-kind="designs"]').click();
await settle(1500);
await shot('2a-after-open');
console.log('TEXT', await page.evaluate(() => { const t = document.querySelector('[data-testid=designs-tab]')!; const r = t.getBoundingClientRect(); return JSON.stringify([r.x, r.y, r.width, r.height, t.textContent?.slice(0, 80), getComputedStyle(t).color, getComputedStyle(t).display]); }));
page.on('pageerror', (e) => console.log('PAGEERR', e.message));
console.log('TABVIEW', await count('tab-view'), 'TAB', await count('designs-tab'), await page.evaluate(() => document.querySelector('main')?.getAttribute('data-side')));
await page.locator('[data-testid=design-project]').fill('555');
await page.locator('[data-testid=design-project]').press('Enter');
await settle(2000);
await shot('2-designs-cards-with-pictures');
console.log('FILE CARDS', await count('design-file-card'));

await page.locator('[data-testid=design-file-card]').first().click();
await settle(2500);
await shot('3-file-pages-and-frames');
console.log('FRAMES', await count('design-frame'), 'COMPONENTS', await count('design-components'));

await page.locator('[data-testid=design-frame]').nth(0).click();
await page.locator('[data-testid=design-frame]').nth(1).click();
await settle(400);
await shot('4-two-frames-picked');
console.log('BRING LABEL', await page.locator('[data-testid=design-bring]').textContent());

await page.locator('[data-testid=design-compare]').click();
await settle(2000);
await shot('5-design-swipe');
console.log('SWIPE', await count('design-swipe'));

await panel.close?.();
process.exit(0);
