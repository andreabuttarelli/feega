import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const EDITS = { 'claude-opus-5-6': 17, 'claude-sonnet-5-6': 9, 'claude-haiku-5-5': 1, 'openai/gpt-6.3-astra': 12, 'openai/gpt-6.2-sol': 5, 'google/gemini-4-neon': 7, 'google/gemini-3.8-flash': 1 };
mkdirSync(SHOTS, { recursive: true });

const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'models-shots-'));
  cpSync(SOURCE, root, { recursive: true });
  symlinkSync(MODULES, join(root, 'node_modules'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Shots');
  git('config', 'user.email', 'shots@example.com');
  writeFileSync(join(root, '.gitignore'), 'node_modules\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Site');

  return root;
}

process.env.FAKE_MODELS = JSON.stringify([
  { value: 'default', name: 'Default', description: 'Sonnet 5.6' },
  { value: 'opus', name: 'Opus', description: 'Most capable' },
  { value: 'haiku', name: 'Haiku', description: 'Fastest' }
]);

const panel = await openPanel(prepared(), DARK, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: () => false, appName: '', extensions: [], feega: true }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps),
  gateway: async () => ({ url: 'https://oh.test/api/v1/ai', token: 'account' }),
  credits: async () => ({ balance: 420, buyUrl: 'https://oh.test/buy', enabled: true, edits: EDITS })
});
const { page } = panel;

await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(800);
await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'designer', name: 'Designer', role: 'Edits the page', provider: 'feega', instructions: 'Edit the page.' }] }, '*'));
await panel.pickAt('h1');
await page.waitForTimeout(600);
await page.locator('[data-testid=rail-agent][data-slug=designer]').click();
await page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 8_000 });

await page.locator('[data-testid=ai-model-chip]').click();
await page.locator('[data-testid=ai-config-option][data-value="openai/gpt-6.2-sol"]').waitFor();
assert.deepEqual(await page.locator('[data-testid=ai-model-maker]').allInnerTexts(), ['Anthropic', 'OpenAI', 'Google']);
await page.screenshot({ path: join(SHOTS, 'editor-picker.png') });

await page.locator('[data-testid=ai-config-option][data-value="openai/gpt-6.2-sol"]').click();
await page.locator('[data-testid=ai-model-chip]', { hasText: 'GPT-6.2 Sol' }).waitFor({ timeout: 8_000 });
await page.screenshot({ path: join(SHOTS, 'editor-switched.png') });
await panel.close();
process.exit(0);
