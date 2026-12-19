import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { gitWorktrees } from './git-worktrees';
import { runRouter } from './run-router';
import { fileRunStore, savedProjects } from './run-store';
import { agentRuns } from './runs';
import { RunStatus } from './run-view';

const IDENTITY = { GIT_AUTHOR_NAME: 'T', GIT_AUTHOR_EMAIL: 't@t.dev', GIT_COMMITTER_NAME: 'T', GIT_COMMITTER_EMAIL: 't@t.dev', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
const ENV = { ...process.env, ...IDENTITY };
const sh = (cwd: string, ...args: string[]) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const made: string[] = [];

const kept = () => true;

function setup() {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'feega-router-restore-')));
  made.push(folder);
  const root = join(folder, 'app');
  mkdirSync(join(root, 'src'), { recursive: true });
  sh(root, 'init', '-q', '-b', 'main');
  writeFileSync(join(root, 'src/page.html'), '<h1>app</h1>\n');
  sh(root, 'add', '-A');
  sh(root, 'commit', '-q', '-m', 'first');
  const saved = join(folder, 'runs');
  let ids = 0;
  const open = () =>
    runRouter({
      current: () => root,
      saved: () => savedProjects(saved),
      post: () => undefined,
      make: (project, post) =>
        agentRuns({
          worktrees: gitWorktrees(project, ENV),
          store: fileRunStore(saved, project),
          base: async () => sh(project, 'rev-parse', 'HEAD'),
          working: async () => null,
          apply: async () => ({ ok: true }),
          post,
          newId: () => `run${++ids}`
        })
    });

  return { open };
}

afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

describe('runs restored across a restart', () => {
  it('finds the worktree of a chat again, so the agent can be reattached to where it works', async () => {
    const t = setup();
    const first = t.open();
    const checkout = (await first.begin('Claude Code', 'fix it'))!;
    first.attach(checkout.id, 'chat1');
    first.began('chat1');
    await first.closeAll(kept);

    const second = t.open();
    await second.restored();

    expect(second.dirOf('chat1')).toBe(checkout.dir);
    expect(second.working('chat1')).toBe(true);
  });

  it('shows a review row for a run that finished while the editor was closed', async () => {
    const t = setup();
    const first = t.open();
    const checkout = (await first.begin('Claude Code', 'fix it'))!;
    first.attach(checkout.id, 'chat1');
    writeFileSync(join(checkout.dir, 'src/page.html'), '<h1>changed</h1>\n');
    await first.ended('chat1', { summary: 'Changed it.', plan: [] });
    await first.closeAll(kept);

    const second = t.open();
    await second.restored();

    expect(second.list().find((run) => run.id === checkout.id)).toMatchObject({ status: RunStatus.Review, summary: 'Changed it.' });
    expect(second.working('chat1')).toBe(false);
  });
});
