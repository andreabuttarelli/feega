import { BranchOutcome, ToView, type MergeMode, type TreesView, type ViewMessage } from '../../messages';
import type { Peeks } from '../agent-runs/git-worktrees';
import type { RunView } from '../agent-runs/run-view';
import type { GitRun } from '../git-panel';
import type { ChatFact } from './chat-match';
import type { Previews } from './previews';
import { treeReview, type Result } from './review';
import { scopeOf } from './import-scope';
import { Depth, openPrs, treesView, withPrs, type Prs } from './trees-view';

export type TreesPorts = {
  git: GitRun;
  gh: GitRun | null;
  here: () => string;
  chats: () => ChatFact[];
  runs: () => RunView[];
  post: (message: ViewMessage) => unknown;
  task: (prompt: string, agent: string, placed: () => Promise<void>) => Promise<Result>;
  open: (path: string) => Promise<unknown>;
  visit: (branch: string) => Promise<Result | undefined>;
  forgotten: (path: string) => Promise<unknown>;
  previews: Previews;
  peeks: Peeks | null;
};

export function treesHost(ports: TreesPorts) {
  const { git, post, previews } = ports;
  const review = treeReview(git);
  let turn: Promise<unknown> = Promise.resolve();

  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const next = turn.then(work, work);
    turn = next.catch(() => undefined);

    return next;
  };

  let known: Prs | null = null;
  let asking: Promise<void> | null = null;
  let latest: TreesView | null = null;

  const posted = (view: TreesView) => post({ kind: ToView.Trees, view: { ...view, peek: ports.peeks !== null } });

  const askPrs = () => {
    if (!ports.gh || asking) {
      return;
    }
    asking = openPrs(ports.gh)
      .then(async (prs) => {
        if (prs === null || JSON.stringify([...prs]) === JSON.stringify([...(known ?? [])])) {
          return;
        }
        known = prs;
        latest && (await posted(withPrs(latest, prs)));
      })
      .finally(() => (asking = null));
  };

  const showAt = async (depth: Depth) => {
    const view = await treesView({ git, prs: known, here: ports.here(), chats: ports.chats, runs: ports.runs, depth });
    latest = view;
    await posted(view);
  };

  const show = async () => {
    await showAt(Depth.Worktrees);
    await showAt(Depth.Full);
    askPrs();
  };

  const settle = async (result: Result, path?: string) => {
    await post({ kind: ToView.TreeResult, outcome: result.outcome, text: result.text, path });
    await show();

    return result;
  };

  const showReview = async (base: string, path: string) => {
    const found = await review.show(base, path);
    found && (await post({ kind: ToView.TreeReview, review: found }));
  };

  async function merge(base: string, path: string, mode: MergeMode) {
    const result = await review.merge(base, path, mode);
    await settle(result, path);
    await showReview(base, path);

    return result;
  }

  async function discard(path: string, force: boolean) {
    if (path === ports.here()) {
      return settle({ outcome: BranchOutcome.Failed, text: 'This is the worktree you are in. Switch to another one first.' }, path);
    }

    const result = await review.discard(path, force);
    if (result.outcome === BranchOutcome.Done) {
      await previews.release(path);
      await ports.forgotten(path);
    }

    return settle(result, path);
  }

  const NO_PEEKS = 'Temporary worktrees are not available here.';

  const peeked = (branch: string, path: string | null, reason: string | null) => post({ kind: ToView.TreePeeked, peeked: { branch, path, reason } });

  async function peek(branch: string) {
    const { peeks } = ports;
    if (!peeks) {
      await peeked(branch, null, NO_PEEKS);

      return;
    }

    try {
      const path = await peeks.peek(branch);
      void previews.ensure(path);
      await peeked(branch, path, null);
    } catch (error) {
      await peeked(branch, null, error instanceof Error ? error.message : String(error));
    }
  }

  async function unpeek(paths: string[]) {
    for (const path of paths) {
      await previews.release(path);
      await ports.peeks?.unpeek(path).catch(() => undefined);
    }
  }

  async function scope(file: string, paths: string[]) {
    const scopes = Object.fromEntries(await Promise.all(paths.map(async (path) => [path, await scopeOf(path, file)] as const)));
    await post({ kind: ToView.TreeScoped, file, scopes });
  }

  const warm = (paths: string[]) => void Promise.all(paths.map((path) => previews.ensure(path)));

  return {
    show: () => inTurn(show),
    task: (prompt: string, agent: string) => inTurn(async () => settle(await ports.task(prompt, agent, show).catch((error: Error) => ({ outcome: BranchOutcome.Failed, text: error.message })))),
    open: (path: string) => inTurn(async () => (await ports.open(path), show())),
    visit: (branch: string) =>
      inTurn(async () => {
        const result = await ports.visit(branch).catch((error: Error) => ({ outcome: BranchOutcome.Failed, text: error.message }));
        await (result ? settle(result) : show());

        return result;
      }),
    review: (base: string, path: string) => inTurn(() => showReview(base, path)),
    merge: (base: string, path: string, mode: MergeMode) => inTurn(() => merge(base, path, mode)),
    discard: (path: string, force: boolean) => inTurn(() => discard(path, force)),
    peek: (branch: string) => inTurn(() => peek(branch)),
    unpeek: (paths: string[]) => inTurn(() => unpeek(paths)),
    scope: (file: string, paths: string[]) => inTurn(() => scope(file, paths)),
    compare: warm,
    warm
  };
}

export type TreesHost = ReturnType<typeof treesHost>;
