import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const EDITS = { 'claude-opus-5-6': 19, 'claude-sonnet-5-6': 10, 'claude-haiku-5-5': 1, 'openai/gpt-6.3-astra': 37, 'openai/gpt-6.2-sol': 10, 'openai/gpt-6-luna': 1, 'google/gemini-4-neon': 14, 'google/gemini-helium': 7, 'google/gemini-3.8-flash': 4, 'deepseek/deepseek-v4.1-flash-1214': 2, 'zai/glm-5.4': 6, 'zai/glm-5.3-flash': 1, 'nvidia/nemotron-3.5-lightning-free': 0, 'recursive/flint-v1.1': 0, 'reflection/beam-contributor': 0, 'stealth/glyph-cluster': 0 };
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
  { value: 'sonnet', name: 'Default', description: 'Sonnet 5.6' },
  { value: 'opus', name: 'Opus', description: 'Most capable' },
  { value: 'haiku', name: 'Haiku', description: 'Fastest' }
]);

const panel = await openPanel(prepared(), DARK, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (path: string) => path === '/bin/opencode', appName: '', extensions: [], feega: true, onlyFeega: true }),
  open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps),
  gateway: async () => ({ url: 'https://oh.test/api/v1/ai', token: 'account' }),
  credits: async () => ({ balance: 420, buyUrl: 'https://oh.test/buy', enabled: true, edits: EDITS, popular: (process.env.POPULAR ?? '').split(',').filter(Boolean), fresh: (process.env.FRESH ?? '').split(',').filter(Boolean) })
});
const { page } = panel;

await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(800);
await panel.pickAt('h1');
await page.locator('[data-testid=ai-state]').first().waitFor({ state: 'attached', timeout: 20_000 }).catch(() => undefined);
await page.waitForTimeout(2_000);

await page.locator('[data-testid=ai-more]').click();
await page.locator('[data-testid=menu-row-model]').click();
await page.waitForTimeout(800);
await page.screenshot({ path: join(SHOTS, 'editor-menu.png') });
await page.locator('[data-testid=feego-menu] [role=menuitemradio]').last().scrollIntoViewIfNeeded();
await page.screenshot({ path: join(SHOTS, 'editor-menu-end.png') });
await panel.close();
process.exit(0);
