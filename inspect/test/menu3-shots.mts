import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { openPanel } from './harness.mts';

process.env.LAYOUT_CHAT = '1';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const SLOW_MS = 5000;
let opens = 0;
mkdirSync(SHOTS, { recursive: true });

const panel = await openPanel(APP, undefined, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/claude' || p === '/bin/codex', appName: '', extensions: [] }),
  open: async (launch, deps) => {
    const slow = ++opens > 1;
    slow && (await new Promise((resolve) => setTimeout(resolve, SLOW_MS)));

    return openAcpAgent({ command: process.execPath, args: slow ? [FAKE, 'models'] : [FAKE] }, deps);
  }
});
const { page } = panel;
const shot = (name: string) => page.screenshot({ path: join(SHOTS, name) });

await page.locator('[data-testid=ai-more]').first().waitFor({ timeout: 30_000 });
await page.waitForTimeout(2000);
await page.locator('[data-testid=ai-more]').first().click();
await shot('1-root.png');
for (const row of ['provider', 'model', 'reasoning']) {
  const open = page.locator(`[data-testid=menu-row-${row}]`);
  if (await open.count()) {
    await open.click();
    await shot(`2-${row}.png`);
    await page.locator('[data-testid=menu-back]').click();
  }
}
await page.locator('[data-testid=menu-row-provider]').click();
await page.locator('[data-testid=menu-row-agent-codex]').click();
await shot('3-after-pick.png');
await page.locator('[data-testid=menu-back]').click();
await page.locator('[data-testid=menu-row-model]').click();
await shot('3-codex-loading.png');
await page.waitForTimeout(SLOW_MS + 3000);
await shot('4-codex-loaded.png');
await panel.close();
process.exit(0);
