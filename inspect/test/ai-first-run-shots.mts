import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const APP = process.env.INSPECT_APP_ROOT!;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const NO_AGENT_MESSAGE = 'No coding agent found on this computer. Install one (Claude Code, Codex…) to chat';
const BOTTOM_GAP_PX = 24;
mkdirSync(SHOTS, { recursive: true });

const open = (binaries: string[]) =>
  openPanel(APP, undefined, undefined, {
    env: () => ({ path: ['/bin'], home: '/none', exists: (p) => binaries.some((b) => p === `/bin/${b}`), appName: '', extensions: [] }),
    open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps)
  });

async function composerSitsAtBottom(page: Page) {
  const box = await page.locator('.composer').boundingBox();
  const viewport = page.viewportSize()!;
  assert.ok(box && viewport.height - (box.y + box.height) <= BOTTOM_GAP_PX, 'the composer sits at the bottom of the panel');
}

const detected = await open(['opencode', 'gemini']);
const { page } = detected;
await detected.pickAt('h1');
await page.waitForTimeout(400);
await page.locator('[data-testid=agents-mode]').click();
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 15_000 });
assert.match(await page.locator('[data-testid=ai-agent]').innerText(), /OpenCode/, 'the first detected agent is preselected');
assert.equal(await page.locator('[data-testid=ai-send]').isDisabled(), true, 'send is disabled while the box is empty');
await composerSitsAtBottom(page);
await page.screenshot({ path: join(SHOTS, '1-first-open.png') });

await page.locator('[data-testid=ai-input]').fill('Make this heading bigger');
assert.equal(await page.locator('[data-testid=ai-send]').isDisabled(), false);
await page.screenshot({ path: join(SHOTS, '2-typed.png') });

await page.locator('[data-testid=ai-plus]').click();
const rows = page.locator('[data-testid=ai-row]');
assert.match((await rows.nth(0).innerText()).replace(/\s+/g, ' '), /Approvals Ask every time/);
assert.match((await rows.nth(1).innerText()).replace(/\s+/g, ' '), /Mode Default/);
await page.screenshot({ path: join(SHOTS, '4-plus-menu.png') });
await page.keyboard.press('Escape');

const chip = page.locator('[data-testid=ai-model-chip]');
assert.equal((await chip.innerText()).replace(/\s+/g, ' '), 'Sonnet Medium');
await chip.click();
await page.locator('[data-testid=ai-config-option][data-category=model]').first().waitFor();
await page.screenshot({ path: join(SHOTS, '5-model-sheet.png') });
await page.locator('[data-testid=ai-effort-row]').click();
await page.locator('[data-testid=ai-config-option][data-category=thought_level]').first().waitFor();
await page.screenshot({ path: join(SHOTS, '6-effort.png') });
await page.keyboard.press('Escape');

await page.locator('[data-testid=ai-plus]').click();
await page.locator('[data-testid=ai-row][data-row=approvals]').click();
await page.screenshot({ path: join(SHOTS, '7-approvals.png') });
await detected.close();

const none = await open([]);
await none.pickAt('h1');
await none.page.waitForTimeout(400);
await none.page.locator('[data-testid=agents-mode]').click();
const input = none.page.locator('[data-testid=ai-input]');
await input.focus();
assert.ok((await none.page.locator('[data-testid=ai-block]').innerText()).includes(NO_AGENT_MESSAGE), 'focusing shows the message');
await input.fill('Make this heading bigger');
await input.press('Enter');
assert.equal(await input.inputValue(), 'Make this heading bigger', 'the text is kept');
assert.ok(await none.page.locator('[data-testid=ai-install]').count(), 'install commands are offered');
await composerSitsAtBottom(none.page);
await none.page.screenshot({ path: join(SHOTS, '3-no-agent.png') });
await none.close();
process.exit(0);
