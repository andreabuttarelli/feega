import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.env.LAYOUT_CHAT = '1';
process.env.FEEGA_HOME = mkdtempSync(join(tmpdir(), 'limit-home-'));

const SHOTS = process.env.SHOTS_DIR ?? mkdtempSync(join(tmpdir(), 'limit-shots-'));
const START_MS = 60_000;
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const RESUME_WAIT_MS = 100_000;
mkdirSync(SHOTS, { recursive: true });

const root = mkdtempSync(join(tmpdir(), 'limit-app-'));
cpSync(fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url)), root, { recursive: true });
symlinkSync(fileURLToPath(new URL('../../node_modules', import.meta.url)), join(root, 'node_modules'));
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n.feega\n');
const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
git('init', '-q', '-b', 'main');
git('add', '-A');
git('-c', 'user.name=Shots', '-c', 'user.email=shots@example.com', 'commit', '-q', '-m', 'Site');

const { openPanel, DARK } = await import('./harness.mts');
const { openAcpAgent } = await import('../src/host/ai/acp-session.ts');
const { AgentEventKind } = await import('../src/host/ai/agent-session.ts');

const limits = ['429 usage limit reached, try again in 3 hours', '429 rate limit exceeded', '429 usage limit reached, try again in 1 second'];
const prompts: string[] = [];

const panel = await openPanel(root, DARK, undefined, {
  env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
  open: async (_launch, deps) => {
    const session = await openAcpAgent({ command: process.execPath, args: [FAKE] }, deps);

    return {
      ...session,
      send: async (text, images) => {
        prompts.push(text);
        const reason = limits.shift();
        if (reason === undefined) {
          return session.send(text, images);
        }
        deps.emit({ kind: AgentEventKind.Text, text: 'I changed the header and I am on the footer.' });
        deps.emit({ kind: AgentEventKind.Failed, reason });
      }
    };
  }
});
const { page } = panel;
const pause = page.locator('[data-testid=ai-limit-pause]');
const input = page.locator('[data-testid=ai-input]').first();
const shot = (name: string) => page.screenshot({ path: join(SHOTS, `${name}.png`) });

await page.setViewportSize({ width: 1440, height: 900 });
await input.waitFor({ timeout: START_MS });
await page.waitForTimeout(1500);

await input.fill('Fix the header and the footer');
await input.press('Enter');
await pause.waitFor({ timeout: 10_000 });
assert.match(await pause.innerText(), /Paused until .*continues by itself/s);
await shot('1-paused-until');

await pause.locator('[data-testid=ai-resume-now]').click();
await page.waitForFunction(() => document.querySelector('[data-testid=ai-limit-pause]')?.textContent?.includes('No reset time'));
await shot('2-no-reset-time');

await pause.locator('[data-testid=ai-pause-cancel]').click();
await pause.waitFor({ state: 'detached' });
await page.locator('[data-testid=ai-retry]').waitFor();
await shot('3-cancelled');

await input.fill('Now the footer');
await input.press('Enter');
await pause.waitFor({ timeout: 10_000 });
const before = prompts.length;
await pause.waitFor({ state: 'detached', timeout: RESUME_WAIT_MS });
await page.locator('.agent', { hasText: 'Hello' }).waitFor({ timeout: 10_000 });
assert.equal(prompts.length, before + 1, 'the chat resumed once');
assert.ok(!prompts.at(-1)!.split('</earlier_conversation>').at(-1)!.includes('Now the footer'), 'the request is not sent twice');
await shot('4-resumed-by-itself');

await panel.close();
console.log('limit pause ok');
process.exit(0);
