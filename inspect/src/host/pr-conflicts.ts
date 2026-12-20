import { PrState, ToView, type PrView, type ViewMessage } from '../messages';
import type { GitRun } from './git-panel';
import type { PullState } from './github-account';

export type PrWatchHost = {
  run: GitRun;
  pull: (repo: string, branch: string) => Promise<PullState | null>;
  post: (message: ViewMessage) => unknown;
};

const GITHUB_REPO = /^(?:[a-z+]+:\/\/(?:[^@/]+@)?|[^@/\s]+@)github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i;
const DEFAULT_REMOTE = 'origin';

const NONE: PrView = { state: PrState.None, number: null, url: null, base: null, files: [] };

export const githubRepoOf = (url: string): string | null => url.trim().match(GITHUB_REPO)?.[1] ?? null;

const linesOf = (out: string) => out.split('\n').map((l) => l.trim()).filter(Boolean);

export function prConflicts({ run, pull, post }: PrWatchHost) {
  let current: PrView = NONE;

  const show = async (view: PrView) => {
    current = view;
    await post({ kind: ToView.GitPr, view });
  };

  async function conflictFiles(base: string, branch: string): Promise<string[]> {
    await run(['fetch', '--quiet', DEFAULT_REMOTE, base, branch]);
    const head = (await run(['rev-parse', '--verify', '--quiet', `${DEFAULT_REMOTE}/${branch}`])).code === 0 ? `${DEFAULT_REMOTE}/${branch}` : 'HEAD';
    const merged = await run(['merge-tree', '--write-tree', '--name-only', '--no-messages', head, `${DEFAULT_REMOTE}/${base}`]);

    return merged.code === 0 ? [] : linesOf(merged.out).slice(1);
  }

  async function lookup(): Promise<PrView> {
    const [url, branch] = await Promise.all([run(['config', '--get', `remote.${DEFAULT_REMOTE}.url`]), run(['branch', '--show-current'])]);
    const repo = url.code === 0 ? githubRepoOf(url.out) : null;
    const name = branch.out.trim();
    if (!repo || !name) {
      return NONE;
    }

    const found = await pull(repo, name).catch(() => null);
    if (!found || found.mergeable === null) {
      return NONE;
    }
    if (found.mergeable) {
      return { ...NONE, state: PrState.Clean, number: found.number, url: found.url, base: found.base };
    }

    return { state: PrState.Conflicts, number: found.number, url: found.url, base: found.base, files: await conflictFiles(found.base, name) };
  }

  async function refresh() {
    const view = await lookup();
    await show(view);

    return view;
  }

  function prompt(): string | null {
    if (current.state !== PrState.Conflicts) {
      return null;
    }

    return [
      `Pull request #${current.number} (${current.url}) cannot merge into ${current.base}: the branch conflicts with it.`,
      `Conflicting files: ${current.files.join(', ') || 'unknown, run git merge-tree to find them'}.`,
      `Merge or rebase ${current.base} into this branch, resolve each conflict keeping the intent of both sides, and run the project's checks.`,
      'Never force push, never discard uncommitted work, and never rewrite commits that are already pushed. Explain what you did when you are done.'
    ].join('\n');
  }

  return { refresh, prompt };
}
