import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { designBrief } from '../src/host/agent-loop/design-brief.ts';
import { rolesCacheFile, writeRolesCache } from '../src/host/design-roles-file.ts';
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
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE, 'log=/tmp/feega-run/prompts.log'] }, deps)
});
const { page } = panel;
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });
const settle = (ms: number) => page.waitForTimeout(ms);
const text = async () => (await page.locator('body').innerText()).replace(/\n+/g, ' | ').slice(0, 600);

await settle(6000);
await shot('1-first-start');
await page.locator('[data-testid=first-run-skip]').click({ timeout: 2000 }).catch(() => undefined);
await settle(1500);
await shot('2-chat');
console.log('ids', (await page.locator('[data-testid]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))).join(','));
const plus = async (name: string, kind?: string) => {
  await page.locator('[data-testid=tab-plus]').click();
  await settle(500);
  if (kind) {
    await page.locator(`[data-testid=tab-kind][data-kind="${kind}"]`).click();
    await settle(500);
  }
  await shot(name);
};
console.log('kinds', await (async () => { await page.locator('[data-testid=tab-plus]').click(); await settle(400); return page.locator('[data-testid=tab-kind]').evaluateAll((els) => els.map((e) => e.getAttribute('data-kind') + ':' + e.textContent)); })());
await shot('7-plus-menu');
await page.keyboard.press('Escape');
await page.locator('[data-testid=tab-bar]').click({ position: { x: 600, y: 10 } }).catch(() => undefined);
for (const [kind, name] of [['flows', '5-app-flows'], ['design system', '6-design-system']] as const) {
  await page.locator('[data-testid=tab-plus]').click();
  await settle(300);
  const row = page.locator(`[data-testid=tab-kind][data-kind="${kind}"]`);
  if ((await row.count()) === 0) { console.log('no kind', kind); await page.keyboard.press('Escape'); continue; }
  await row.click();
  await settle(500);
  await page.locator('[data-testid=tab-entry]').first().click().catch(() => undefined);
  await settle(2500);
  await shot(name);
  console.log(name, (await page.locator('[data-testid=chat-column]').boundingBox())?.width);
}
await page.locator('[data-testid=chat-header]').click().catch(() => undefined);
await page.locator('[data-testid=swipe-link]').click().catch(() => console.log('no swipe link'));
await settle(2000);
await shot('4-deck');
const block = ['Feega project roles, measured on the live pages. Reuse them. Never make another style for the same role.', '- page title: 44px, weight 600, rgb(10, 10, 10)', '- main button: 14px, weight 500, radius 6px, fill rgb(224, 79, 51)'].join('\n');
await writeRolesCache(rolesCacheFile(APP), block);
const input = page.locator('.chat-column textarea').first();
await input.fill('Make the page titles one');
await input.press('Enter');
await settle(6000);
await shot('3-chat-after-send');
console.log('--- what the stub agent received ---');
console.log(readFileSync('/tmp/feega-run/prompts.log', 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line).map((part: { text?: string }) => part.text ?? '').join('\n')).join('\n=====\n'));
const brief = await designBrief(APP);
console.log('--- feega_design_brief roles (MCP path) ---');
console.log(brief.roles);
await panel.close();
