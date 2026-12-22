import { describe, expect, it } from 'vitest';
import { ToView, type TreesView, type ViewMessage } from '../../messages';
import type { GitRun } from '../git-panel';
import { treesHost, type TreesPorts } from './trees-host';

const WORKTREES = 'worktree /repo\nHEAD abc\nbranch refs/heads/main\n\nworktree /other\nHEAD def\nbranch refs/heads/work\n';
const PRS = JSON.stringify([{ headRefName: 'work', number: 3, url: 'https://example.test/3' }]);

function fakes(ghAnswersAfter: Promise<void>) {
  const calls: string[][] = [];
  const posted: TreesView[] = [];
  const git: GitRun = async (args) => {
    calls.push(args);
    const out = args[0] === 'worktree' ? WORKTREES : args[0] === 'for-each-ref' ? 'main\nwork\n' : '';

    return { code: 0, out, err: '' };
  };
  const gh: GitRun = async () => {
    await ghAnswersAfter;

    return { code: 0, out: PRS, err: '' };
  };
  const post = (message: ViewMessage) => {
    message.kind === ToView.Trees && posted.push(message.view);
  };
  const ports = { git, gh, here: () => '/repo', chats: () => [], runs: () => [], post, peeks: null } as unknown as TreesPorts;

  return { calls, posted, host: treesHost(ports) };
}

describe('trees host', () => {
  it('shows the worktrees before the pull requests arrive, then fills them in place', async () => {
    let release = () => {};
    const { host, posted } = fakes(new Promise<void>((resolve) => (release = resolve)));

    await host.show();

    expect(posted).toHaveLength(2);
    expect(posted[1].trees.map((tree) => tree.branch)).toEqual(['main', 'work']);
    expect(posted[1].trees.every((tree) => tree.pr === null)).toBe(true);

    release();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(posted).toHaveLength(3);
    expect(posted[2].trees.map((tree) => tree.branch)).toEqual(['main', 'work']);
    expect(posted[2].trees.find((tree) => tree.branch === 'work')?.pr).toMatchObject({ number: 3 });
  });

  it('puts the known pull requests in the first answer of the next opening', async () => {
    const { host, posted } = fakes(Promise.resolve());

    await host.show();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await host.show();

    expect(posted.at(-1)?.trees.find((tree) => tree.branch === 'work')?.pr).toMatchObject({ number: 3 });
  });

  it('starts the probe and the worktree list together, then the full pass, with six git processes', async () => {
    const { host, calls } = fakes(Promise.resolve());

    await host.show();

    expect(calls).toHaveLength(6);
    expect(calls.slice(0, 2).map((args) => args[0]).sort()).toEqual(['rev-parse', 'worktree']);
  });
});
