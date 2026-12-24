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

await settle(6000);
await page.locator('[data-testid=first-run-skip]').click({ timeout: 2000 }).catch(() => undefined);
await settle(1000);
await shot('1-bring-in-row');

await page.locator('[data-testid=bring-in-figma]').click().catch(() => console.log('no row'));
await settle(1500);
await shot('1b-figma-opened');
await page.keyboard.press('Escape');

const input = page.locator('.chat-column textarea').first();
await input.fill('bring this in https://www.figma.com/design/AbC123xyz/Leads-landing?node-id=1-2');
await input.press('Enter');
await settle(3000);
await shot('4-link-card');

await page.locator('[data-testid=design-link-bring]').click();
await settle(2500);
await shot('4b-link-opened-import');
await page.keyboard.press('Escape');
await settle(500);
await page.locator('[data-testid=tab-plus]').click();
await settle(300);
await page.locator('[data-testid=tab-kind][data-kind="designs"]').click();
await settle(2000);
await shot('2-designs-tab');
console.log('AT', await page.evaluate(() => { const t = document.querySelector('[data-testid=designs-tab]')!; const r = t.getBoundingClientRect(); const e = document.elementFromPoint(r.x + 50, r.y + 50); return JSON.stringify(r) + ' top=' + (e?.className ?? '') + ' ' + (e?.closest('[data-testid]')?.getAttribute('data-testid') ?? ''); }));
console.log('DBG', await page.locator('[data-testid=designs-tab]').count(), await page.locator('[data-testid=tab-view]').count(), await page.evaluate(() => document.querySelector('main')?.getAttribute('data-side')));
console.log('done');
process.exit(0);
