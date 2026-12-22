process.env.FEEGA_TELEMETRY = '0';
process.env.DO_NOT_TRACK = '1';

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openAcpAgent } from '../src/host/ai/acp-session.ts';
import { Attach, startDev } from '../src/host/dev-server.ts';
import { InstallPolicy } from '../src/host/install-policy.ts';
import { nodeGit } from '../src/host/node-git.ts';
import { portAllocator } from '../src/host/parallel/ports.ts';
import { previews } from '../src/host/parallel/previews.ts';
import { treesHost } from '../src/host/parallel/trees-host.ts';
import { BranchOutcome, ToHost, ToView } from '../src/messages.ts';
import { DARK, openPanel } from './harness.mts';

const SHOTS = process.env.SHOTS_DIR!;
const SOURCE = fileURLToPath(new URL('./fixtures/vite-vanilla', import.meta.url));
const MODULES = '/Users/andreabuttarelli/Documents/GitHub/dazero/inspect/test/fixtures/node_modules';
const FAKE = fileURLToPath(new URL('../src/host/ai/fake-acp-agent.mjs', import.meta.url));
const LAUNCHER = fileURLToPath(new URL('../dist/launcher/', import.meta.url));
const SETTLE_MS = 900;
const PAGE = 'index.html';
const IDENTITY = { GIT_AUTHOR_NAME: 'Ana Rossi', GIT_AUTHOR_EMAIL: 'ana@example.com', GIT_COMMITTER_NAME: 'Ana Rossi', GIT_COMMITTER_EMAIL: 'ana@example.com' };
const ENV = { ...process.env, ...IDENTITY };
mkdirSync(SHOTS, { recursive: true });

const root = realpathSync(mkdtempSync(join(tmpdir(), 'parallel-agents-')));
cpSync(SOURCE, root, { recursive: true });
symlinkSync(MODULES, join(root, 'node_modules'));
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
sh(root, 'init', '-q', '-b', 'main');
writeFileSync(join(root, '.gitignore'), 'node_modules\n.svelte-kit\n.feega\nvite.config.js.timestamp-*\n');
sh(root, 'add', '-A');
sh(root, 'commit', '-q', '-m', 'Add the site');
sh(root, 'branch', 'shipped');

const shelf = `${root}-trees`;
mkdirSync(shelf);

function worktree(name: string, branch: string, edit: (text: string) => string) {
  const dir = join(realpathSync(shelf), name);
  sh(root, 'worktree', 'add', '-q', '-b', branch, dir);
  symlinkSync(MODULES, join(dir, 'node_modules'));
  writeFileSync(join(dir, PAGE), edit(readFileSync(join(dir, PAGE), 'utf8')));
  sh(dir, 'commit', '-q', '-am', `Work on ${name}`);

  return dir;
}

const hero = worktree('hero', 'feat/hero-copy', (text) => text.replace('Plan your launch in an afternoon', 'Ship the launch before lunch'));
const color = worktree('color', 'feat/orange-cta', (text) => text.replace('<p>Your whole team can edit.</p>', '<p style="background:#ff6a00;color:#fff;padding:14px 28px;border-radius:8px">Your whole team can edit.</p>'));

const ghOut = JSON.stringify([{ headRefName: 'feat/orange-cta', number: 12, url: 'https://github.com/example/site/pull/12' }]);
const ports = portAllocator({ first: 5400, count: 20, free: async () => true });
const quiet = { log: () => undefined, installing: () => undefined, waiting: () => undefined, spawned: () => undefined, declined: () => undefined, install: InstallPolicy.Skip, signal: new AbortController().signal };
const servers = previews({
  ports,
  post: (list) => void panel.reply({ kind: ToView.TreePreview, previews: list }),
  start: async (dir, port) => {
    const started = await startDev(dir, LAUNCHER, quiet, '', Attach.Never, null, port);

    return 'refused' in started ? { reason: started.refused } : { url: started.url, stop: started.stop };
  }
});

let panelRef: Awaited<ReturnType<typeof openPanel>>;
const host = () =>
  treesHost({
    git: nodeGit(root, ENV),
    gh: async () => ({ code: 0, out: ghOut, err: '' }),
    here: () => root,
    chats: () => panelRef.ai!.rows().map((row) => ({ id: row.id, title: row.title || 'New chat', at: row.updatedAt, running: row.running, cwd: row.cwd ?? root })),
    runs: () => panelRef.runs?.list() ?? [],
    post: (message) => panelRef.reply(message),
    previews: servers,
    forgotten: async () => undefined,
    open: async () => undefined,
    task: async (prompt, agent, placed) => {
      const checkout = await panelRef.runs!.begin(agent, prompt);
      assert.ok(checkout);
      await placed();
      const chat = await panelRef.ai!.start(agent as never, null, (id) => panelRef.runs!.attach(checkout.id, id));
      assert.ok(chat);
      void panelRef.ai!.send(prompt, null, [], chat);

      return { outcome: BranchOutcome.Done, text: `Started an agent on ${checkout.branch}.` };
    }
  });

let trees: ReturnType<typeof host>;
const panel = await openPanel(
  root,
  DARK,
  undefined,
  { env: () => ({ path: ['/bin'], home: '/none', exists: (p) => p === '/bin/opencode', appName: '', extensions: [] }), open: (_launch, deps) => openAcpAgent({ command: process.execPath, args: [FAKE] }, deps) },
  {
    runs: true,
    session: true,
    trees: async (m) => {
      const message = m as unknown as { kind: ToHost; prompt: string; agent: string; base: string; path: string; mode: never; force: boolean; paths: string[] };
      const table: Partial<Record<ToHost, () => unknown>> = {
        [ToHost.Trees]: () => trees.show(),
        [ToHost.TreeTask]: () => trees.task(message.prompt, message.agent),
        [ToHost.TreeOpen]: () => trees.open(message.path),
        [ToHost.TreeReview]: () => trees.review(message.base, message.path),
        [ToHost.TreeMerge]: () => trees.merge(message.base, message.path, message.mode),
        [ToHost.TreeDiscard]: () => trees.discard(message.path, message.force),
        [ToHost.TreeCompare]: () => trees.compare(message.paths)
      };
      const handler = table[message.kind];
      await handler?.();

      return handler !== undefined;
    }
  }
);
panelRef = panel;
trees = host();
const { page } = panel;
await page.waitForTimeout(SETTLE_MS);
panel.ai!.list();

const shot = async (name: string) => {
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
};

const rail = page.locator('[data-testid=rail-branches]');
const sheet = page.locator('[data-testid=worktree-panel]');
const indicator = page.locator('[data-testid=worktree-indicator]');

await rail.click();
await sheet.waitFor();
await page.locator('[data-testid=worktree-branch]').first().waitFor();
assert.equal(await page.locator('[data-testid=worktree-branch]').count(), 3);
assert.equal(await page.locator('[data-testid=worktree-pr]').count(), 1);
await page.locator('[data-testid=worktree-closed]').click();
assert.equal(await page.locator('[data-testid=worktree-closed-row]').count(), 1);
await shot('1-panel-real-worktrees');
await page.locator('[data-testid=worktree-closed]').click();

await page.locator('[data-testid=worktree-new]').click();
await page.locator('[data-testid=worktree-task-input]').fill('Make the hero headline shorter and punchier');
await shot('2-new-task-composer');
await page.locator('[data-testid=worktree-task-start]').click();
await page.locator('[data-testid=worktree-running], [data-testid=worktree-branch][data-branch^="feega/agent-"]').first().waitFor({ timeout: 240_000 });
assert.equal(await page.locator('[data-testid=worktree-branch][data-branch^="feega/agent-"]').count(), 1);
assert.ok(sh(root, 'worktree', 'list').includes('feega/agent-'));
await shot('3-new-task-created-worktree');

await page.locator('[data-testid=worktree-compare][data-branch="feat/hero-copy"]').click();
await page.locator('[data-testid=compare]').waitFor();
await page.locator('[data-testid=compare-frame]').nth(1).waitFor({ timeout: 90_000 });
await page.waitForTimeout(4000);
const labels = await page.locator('[data-testid=compare-label]').allTextContents();
assert.ok(labels[0].startsWith('main') && labels[1].startsWith('feat/hero-copy'));
const text = (index: number) => page.frameLocator('[data-testid=compare-frame]').nth(index).locator('h1');
assert.equal(await text(0).textContent(), 'Plan your launch in an afternoon');
assert.equal(await text(1).textContent(), 'Ship the launch before lunch');
await page.locator('[data-testid=compare-files] li').first().waitFor();
await shot('4-compare-side-by-side');

await page.locator('[data-testid=compare-diff]').click();
await page.locator('[data-testid=compare-stat]').waitFor({ timeout: 120_000 });
await shot('5-pixel-diff-overlay');
await page.locator('[data-testid=compare-diff]').click();

await page.locator('[data-testid=compare-merge]').click();
await page.locator('[data-testid=compare-confirm]').waitFor();
await shot('6-merge-confirm');
await page.locator('[data-testid=confirm-merge]').click();
await page.waitForFunction(() => document.querySelector('[data-testid=compare-note]')?.textContent?.startsWith('Merged'), null, { timeout: 30_000 });
assert.ok(readFileSync(join(root, PAGE), 'utf8').includes('Ship the launch before lunch'));
await shot('7-merged');

await page.locator('[data-testid=compare-discard]').click();
await page.locator('[data-testid=confirm-discard]').click();
await page.waitForFunction(() => !document.querySelector('[data-testid=compare]'), null, { timeout: 30_000 });
assert.ok(!existsSync(hero));
assert.equal(sh(root, 'branch', '--list', 'feat/hero-copy'), '');
await shot('8-after-discard');

assert.ok(existsSync(color));
servers.stopAll();
await panel.close?.();
process.exit(0);
