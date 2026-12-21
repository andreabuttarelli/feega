import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { claudeDirOf } from '../src/host/import-chat/sources.ts';
import { DARK, openPanel } from './harness.mts';

process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'import-shots-'));
  cpSync(SOURCE, root, { recursive: true });
  symlinkSync(MODULES, join(root, 'node_modules'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Shots');
  git('config', 'user.email', 'shots@example.com');
  execFileSync('sh', ['-c', 'printf "node_modules\\n" > .gitignore'], { cwd: root });
  git('add', '-A');
  git('commit', '-q', '-m', 'Site');
  return root;
}

const line = (value: object): string => JSON.stringify(value);

const claudeSession = (id: string, cwd: string, turns: [string, string][], at: string): string =>
  turns
    .flatMap(([ask, answer], n) => [
      line({ type: 'user', sessionId: id, cwd, timestamp: at, message: { role: 'user', content: ask } }),
      line({ type: 'assistant', sessionId: id, timestamp: at, message: { role: 'assistant', content: [{ type: 'text', text: answer }] } }),
      ...(n === 0 ? [line({ type: 'assistant', sessionId: id, timestamp: at, message: { role: 'assistant', content: [{ type: 'tool_use', id: 't', name: 'Edit', input: { file_path: `${cwd}/src/routes/+page.svelte`, old_string: 'font-size: 4rem', new_string: 'font-size: 3rem' } }] } })] : [])
    ])
    .join('\n');

const codexSession = (id: string, cwd: string, ask: string, answer: string): string =>
  [
    line({ timestamp: '2026-12-19T09:00:00Z', type: 'session_meta', payload: { id, cwd } }),
    line({ timestamp: '2026-12-19T09:00:01Z', type: 'response_item', payload: { type: 'message', role: 'user', content: [{ type: 'input_text', text: ask }] } }),
    line({ timestamp: '2026-12-19T09:00:02Z', type: 'response_item', payload: { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: answer }] } })
  ].join('\n');

const root = prepared();
const home = mkdtempSync(join(tmpdir(), 'import-fake-home-'));
const projects = join(home, '.claude', 'projects', claudeDirOf(root));
const rollouts = join(home, '.codex', 'sessions', '2026', '12', '19');
mkdirSync(projects, { recursive: true });
mkdirSync(rollouts, { recursive: true });
writeFileSync(join(projects, 'cc-hero.jsonl'), claudeSession('cc-hero', root, [['Make the hero heading smaller', 'The hero heading is now 3rem instead of 4rem, so it fits on one line on phones.'], ['Also tighten the spacing under it', 'Reduced the bottom margin from 2rem to 1rem.']], '2026-12-20T10:00:00Z'));
writeFileSync(join(projects, 'cc-nav.jsonl'), claudeSession('cc-nav', root, [['Add a sticky navigation bar', 'Added a sticky nav with three links.']], '2026-12-15T10:00:00Z'));
writeFileSync(join(rollouts, 'rollout-2026-12-19T09-00-00-cx-dark.jsonl'), codexSession('cx-dark', root, 'Add a dark mode toggle', 'I added a toggle to the header that stores the choice.'));
const elsewhere = join(home, '.claude', 'projects', claudeDirOf('/somewhere/else'));
mkdirSync(elsewhere, { recursive: true });
writeFileSync(join(elsewhere, 'other.jsonl'), claudeSession('other', '/somewhere/else', [['Not this project', 'Right.']], '2026-12-21T10:00:00Z'));

const promptLog = join(mkdtempSync(join(tmpdir(), 'import-prompts-')), 'prompts.jsonl');
const BINARIES = ['claude', 'codex'];
const panel = await openPanel(
  root,
  DARK,
  undefined,
  {
    home,
    env: () => ({ path: ['/bin'], home: '/none', exists: (p) => BINARIES.some((b) => p === `/bin/${b}`), appName: '', extensions: [] }),
    open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE, 'load', `log=${promptLog}`] }, deps)
  }
);
const { page } = panel;
await page.setViewportSize({ width: 1440, height: 900 });
const ready = () => page.locator('[data-testid=ai-state][aria-label=Ready]').waitFor({ timeout: 10_000 });
const prompts = () => readFileSync(promptLog, 'utf8').trim().split('\n').map((each) => JSON.stringify(JSON.parse(each)));

async function openImport() {
  await page.locator('[data-testid=ai-plus]').click();
  await page.locator('[data-testid=ai-import]').click();
  await page.locator('[data-testid=import-dialog]').waitFor();
  await page.locator('[data-testid=import-row]').first().waitFor();
}

await page.evaluate(() => window.postMessage({ kind: 'agent-defs', agents: [{ slug: 'copy-editor', name: 'Copy Editor', role: 'Tightens the words', provider: 'claude', instructions: 'Cut filler.' }] }, '*'));
await panel.pickAt('h1');
await page.waitForTimeout(600);
await page.locator('[data-testid=rail-agent][data-slug=copy-editor]').click();
await ready();

await openImport();
assert.equal(await page.locator('[data-testid=import-row]').count(), 3, 'three sessions of this project, none of the other one');
await page.waitForTimeout(300);
await page.screenshot({ path: join(SHOTS, '1-import-list.png') });

await page.locator('[data-testid=import-row]', { hasText: 'Make the hero heading smaller' }).click();
await page.locator('[data-testid=import-dialog]').waitFor({ state: 'detached' });
await page.locator('.user', { hasText: 'Make the hero heading smaller' }).waitFor({ timeout: 10_000 });
await ready();
await page.locator('[data-testid=ai-input]').fill('Now the footer');
await page.locator('[data-testid=ai-send]').click();
await page.locator('.agent', { hasText: 'Hello' }).waitFor({ timeout: 10_000 });
await page.waitForTimeout(500);
await page.screenshot({ path: join(SHOTS, '2-resumed-chat.png') });
assert.ok(!prompts().at(-1)!.includes('This chat continues'), 'a resumed chat sends no summary');

await openImport();
await page.locator('[data-testid=import-agent]').selectOption('codex');
await page.waitForTimeout(200);
await page.screenshot({ path: join(SHOTS, '3-import-list-other-agent.png') });
await page.locator('[data-testid=import-row]', { hasText: 'Add a sticky navigation bar' }).click();
await page.locator('[data-testid=ai-imported]').waitFor({ timeout: 10_000 });
await ready();
await page.waitForTimeout(400);
await page.screenshot({ path: join(SHOTS, '4-summary-chat-collapsed.png') });
await page.locator('[data-testid=ai-imported] summary').click();
await page.waitForTimeout(300);
await page.screenshot({ path: join(SHOTS, '5-summary-chat-expanded.png') });
await page.locator('[data-testid=ai-input]').fill('Make the nav links bigger');
await page.locator('[data-testid=ai-send]').click();
await page.locator('.agent', { hasText: 'Hello' }).first().waitFor({ timeout: 10_000 });
await page.waitForTimeout(500);
await page.screenshot({ path: join(SHOTS, '6-summary-chat-after-send.png') });
const handoff = prompts().at(-1)!;
assert.ok(handoff.includes('This chat continues a conversation held with Claude Code'), 'the summary leads the first prompt');
assert.ok(handoff.includes('Add a sticky navigation bar'), 'the summary holds the asks');

await openImport();
await page.locator('[data-testid=import-paste]').click();
await page.locator('[data-testid=import-text]').fill('You: Why is my hero image slow?\nChatGPT: It is 4 MB. Resize it to 1600px and serve webp.\n\nYou: Which file?\nChatGPT: public/hero.png');
await page.waitForTimeout(200);
await page.screenshot({ path: join(SHOTS, '7-paste.png') });
await page.locator('[data-testid=import-text-go]').click();
await page.locator('[data-testid=ai-imported]').waitFor({ timeout: 10_000 });
await ready();
await page.waitForTimeout(300);
await page.screenshot({ path: join(SHOTS, '8-pasted-chat.png') });

await panel.close();
process.exit(0);
