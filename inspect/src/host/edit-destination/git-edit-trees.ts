import { linkedShared } from '../agent-runs/git-worktrees';
import { MISSING, runnerOf } from '../git-runner';
import type { EditTrees, Merged, Opened, Tree } from './trees';

const FALLBACK_IDENTITY = { GIT_AUTHOR_NAME: 'Feega', GIT_AUTHOR_EMAIL: 'noreply@feega.app', GIT_COMMITTER_NAME: 'Feega', GIT_COMMITTER_EMAIL: 'noreply@feega.app' };
const REMOTE = 'origin';
const PR_BODY = 'Edits made in Feega.';
const NO_GH = 'The GitHub CLI (gh) is not installed. Install it from cli.github.com, or push the branch yourself.';
const GH_SIGNED_OUT = 'The GitHub CLI is not signed in. Run `gh auth login`, then try again.';
const NO_REMOTE = `This repository has no ${REMOTE} remote to push to.`;

const lines = (text: string) => text.split('\n').filter(Boolean);

export function gitEditTrees(root: string, base: NodeJS.ProcessEnv = process.env): EditTrees {
  const git = runnerOf('git', base);
  const gh = runnerOf('gh', base);

  const identity = async (cwd: string) => ((await git.run(cwd, ['var', 'GIT_COMMITTER_IDENT'])).code === 0 ? {} : FALLBACK_IDENTITY);

  const top = () => git.text(root, ['rev-parse', '--show-toplevel']);

  async function probe() {
    if ((await git.run(root, ['rev-parse', '--is-inside-work-tree'])).code !== 0) {
      return { git: false, branch: null, dirty: false };
    }

    const branch = lines((await git.run(root, ['symbolic-ref', '--short', '-q', 'HEAD'])).out.toString('utf8'))[0] ?? null;
    const status = await git.run(root, ['status', '--porcelain', '--untracked-files=no']);
    if (status.code !== 0) {
      return { git: false, branch: null, dirty: false };
    }

    return { git: true, branch, dirty: status.out.toString('utf8').trim() !== '' };
  }

  async function commitAll({ home }: Tree, message: string) {
    const linked = (await linkedShared(home, await git.text(root, ['rev-parse', '--show-prefix']))).map((path) => `:(exclude)${path}`);
    await git.must(home, ['add', '-A', '--', '.', ...linked]);
    if ((await git.run(home, ['diff', '--cached', '--quiet'])).code === 0) {
      return;
    }

    await git.must(home, ['-c', 'commit.gpgsign=false', 'commit', '-q', '--no-verify', '-m', message], await identity(home));
  }

  async function ahead({ branch }: Tree) {
    return Number(await git.text(root, ['rev-list', '--count', `HEAD..${branch}`]));
  }

  async function merge({ branch }: Tree): Promise<Merged> {
    const at = await top();
    const done = await git.run(at, ['-c', 'commit.gpgsign=false', 'merge', '--no-ff', '--no-edit', '-m', `Merge ${branch}`, branch], await identity(at));
    if (done.code === 0) {
      return { ok: true };
    }

    const conflicts = lines((await git.run(at, ['diff', '--name-only', '--diff-filter=U'])).out.toString('utf8'));
    conflicts.length && (await git.run(at, ['merge', '--abort']));
    const reason = conflicts.length ? `Merge conflict in ${conflicts.join(', ')}. Nothing was merged and your branch is as it was.` : lines(done.err)[0] ?? `git merge ${branch} failed`;

    return { ok: false, reason, conflicts };
  }

  async function pullRequest({ home, branch, commit = `refs/heads/${branch}` }: Tree & { commit?: string }, into: string, title: string, body = PR_BODY): Promise<Opened> {
    const version = await gh.run(home, ['--version']);
    if (version.code === MISSING) {
      return { ok: false, reason: NO_GH };
    }
    if ((await gh.run(home, ['auth', 'status'])).code !== 0) {
      return { ok: false, reason: GH_SIGNED_OUT };
    }
    if ((await git.run(home, ['remote', 'get-url', REMOTE])).code !== 0) {
      return { ok: false, reason: NO_REMOTE };
    }

    const pushed = await git.run(home, ['push', '-q', '-u', REMOTE, `${commit}:refs/heads/${branch}`]);
    if (pushed.code !== 0) {
      return { ok: false, reason: lines(pushed.err).at(-1) ?? `git push ${branch} failed` };
    }

    const made = await gh.run(home, ['pr', 'create', '--base', into, '--head', branch, '--title', title, '--body', body]);
    const url = lines(made.out.toString('utf8')).at(-1);

    return made.code === 0 && url ? { ok: true, url } : { ok: false, reason: lines(made.err).at(-1) ?? 'gh pr create failed' };
  }

  return { probe, commitAll, ahead, merge, pullRequest };
}
