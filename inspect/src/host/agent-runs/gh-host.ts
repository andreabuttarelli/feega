import { runnerOf } from '../git-runner';
import { gitEditTrees } from '../edit-destination/git-edit-trees';
import type { Applied, Opened, RunHost } from './runs';
import { withoutUnsaved } from './without-unsaved';

const REMOTE = 'origin';

const numberOf = (url: string): number => Number(url.split('/').at(-1));

const lastLine = (text: string, fallback: string): string => text.trim().split('\n').at(-1) || fallback;

export function ghHost(root: string, base: NodeJS.ProcessEnv = process.env): RunHost {
  const git = runnerOf('git', base);
  const gh = runnerOf('gh', base);
  const trees = gitEditTrees(root, base);

  async function open(checkout: Parameters<RunHost['open']>[0], into: string, title: string, body: string): Promise<Opened> {
    const clean = await withoutUnsaved(git, checkout.home, checkout.branch);
    if (!clean.ok) {
      return clean;
    }

    const out = await trees.pullRequest({ ...checkout, commit: clean.commit }, into, title, body);

    return out.ok ? { ok: true, pr: { number: numberOf(out.url), url: out.url } } : out;
  }

  async function sent({ home, branch }: Parameters<RunHost['push']>[0]): Promise<Applied> {
    const clean = await withoutUnsaved(git, home, branch);
    if (!clean.ok) {
      return clean;
    }

    const done = await git.run(home, ['push', '-q', REMOTE, `${clean.commit}:refs/heads/${branch}`]);

    return done.code === 0 ? { ok: true } : { ok: false, reason: lastLine(done.err, 'git push failed') };
  }

  const push = async (checkout: Parameters<RunHost['push']>[0]) => void (await sent(checkout));

  async function merge(checkout: Parameters<RunHost['merge']>[0], pr: Parameters<RunHost['merge']>[1]): Promise<Applied> {
    const pushed = await sent(checkout);
    if (!pushed.ok) {
      return pushed;
    }

    const done = await gh.run(root, ['pr', 'merge', String(pr.number), '--squash']);
    if (done.code !== 0) {
      return { ok: false, reason: lastLine(done.err, 'gh pr merge failed') };
    }

    await git.run(root, ['push', '-q', REMOTE, '--delete', checkout.branch]);
    const pulled = await git.run(root, ['pull', '--ff-only', '-q']);

    return pulled.code === 0 ? { ok: true } : { ok: false, reason: lastLine(pulled.err, 'git pull failed') };
  }

  async function close(checkout: Parameters<RunHost['close']>[0], pr: Parameters<RunHost['close']>[1]) {
    await gh.run(root, ['pr', 'close', String(pr.number)]);
    await git.run(root, ['push', '-q', REMOTE, '--delete', checkout.branch]);
  }

  return { open, push, merge, close };
}
