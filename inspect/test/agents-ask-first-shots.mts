import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/sveltekit-css', import.meta.url));
const MODULES = fileURLToPath(new URL('../../node_modules', import.meta.url));
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const SETTLE_MS = 9000;
const ANSWER_MS = 3000;
mkdirSync(SHOTS, { recursive: true });

function prepared(): string {
  const root = mkdtempSync(join(tmpdir(), 'ask-first-'));
  cpSync(SOURCE, root, { recursive: true });
  symlinkSync(MODULES, join(root, 'node_modules'));
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root });
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Shots');
  git('config', 'user.email', 'shots@example.com');
  execFileSync('sh', ['-c', 'printf "node_modules\\n.svelte-kit\\n" > .gitignore'], { cwd: root });
  git('add', '-A');
  git('commit', '-q', '-m', 'Site');

  return root;
}

const status = (root: string) => execFileSync('git', ['status', '--porcelain'], { cwd: root }).toString();

const prompts = (log: string): string[] => (existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean) : []);

const DEFS = [
  { slug: 'designer', name: 'Designer', role: 'Leads the team', provider: 'opencode', instructions: 'Design.' },
  { slug: 'developer', name: 'Developer', role: 'Errors and speed', provider: 'opencode', instructions: 'Build.' },
  { slug: 'seo-geo', name: 'SEO & GEO', role: 'Meta and schema', provider: 'opencode', instructions: 'SEO.' }
];

async function opened(root: string, log: string) {
  const panel = await openPanel(root, DARK, undefined, {
    env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }),
    open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE, `log=${log}`] }, deps),
    agents: async () => DEFS
  });
  await panel.page.setViewportSize({ width: 1440, height: 900 });
  await panel.page.evaluate((agents) => window.postMessage({ kind: 'agent-defs', agents }, '*'), DEFS);
  await panel.page.evaluate(() => window.postMessage({ kind: 'onboarding', state: 'seen' }, '*'));
  await panel.page.waitForTimeout(SETTLE_MS);

  return panel;
}

const askedAgent = async (page: import('playwright').Page): Promise<string | null> => {
  for (const slug of ['designer', 'developer', 'seo-geo']) {
    await page.locator(`[data-testid=rail-agent][data-slug=${slug}]`).click();
    await page.waitForTimeout(700);
    if ((await page.locator('text=/Fix them\\?|Go ahead\\?/').count()) > 0) {
      return slug;
    }
    await page.locator('[data-testid=overlay-close]').click();
  }

  return null;
};

const rootYes = prepared();
const logYes = join(mkdtempSync(join(tmpdir(), 'ask-first-log-')), 'prompts.log');
const yes = await opened(rootYes, logYes);

assert.deepEqual(prompts(logYes), [], 'opening the editor must not start a model run');
assert.equal(status(rootYes), '', 'opening the editor must not edit files');

const agent = await askedAgent(yes.page);
assert.notEqual(agent, null, 'a proposal waits in an agent chat');
await yes.page.waitForTimeout(500);
await yes.page.screenshot({ path: join(SHOTS, '1-proposal-in-chat.png') });
assert.deepEqual(prompts(logYes), [], 'the proposal costs no model run');

await yes.page.locator('[data-testid=ai-input]').fill('yes');
await yes.page.locator('[data-testid=ai-send]').click();
await yes.page.waitForTimeout(ANSWER_MS);
await yes.page.screenshot({ path: join(SHOTS, '2-yes-runs-the-work.png') });
assert.equal(prompts(logYes).length, 1, 'a yes runs the work once');
assert.match(prompts(logYes)[0]!, /Budget: about/, 'the work carries the stated budget');
await yes.close();

const reopened = await opened(rootYes, logYes);
assert.equal(await askedAgent(reopened.page), null, 'the same findings are not asked again');
await reopened.page.screenshot({ path: join(SHOTS, '3-no-second-ask.png') });
await reopened.close();

const rootNo = prepared();
const logNo = join(mkdtempSync(join(tmpdir(), 'ask-first-log-')), 'prompts.log');
const no = await opened(rootNo, logNo);
assert.notEqual(await askedAgent(no.page), null);
await no.page.locator('[data-testid=ai-input]').fill('no');
await no.page.locator('[data-testid=ai-send]').click();
await no.page.waitForTimeout(ANSWER_MS);
await no.page.screenshot({ path: join(SHOTS, '4-no-runs-nothing.png') });
assert.deepEqual(prompts(logNo), [], 'a no runs nothing');
assert.equal(status(rootNo), '', 'a no edits nothing');
await no.close();

console.log('ask-first e2e ok');
