import { realpath } from 'node:fs/promises';
import { basename } from 'node:path';
import { ClosedReason, GitState, RunPhase, TreeChatState, type ClosedRow, type TreeChat, type TreeRow, type TreesView } from '../../messages';
import { RunStatus, type RunView } from '../agent-runs/run-view';
import { GIT_DISABLED, GIT_MISSING, type GitRun } from '../git-panel';
import { isPeekPath } from '../agent-runs/peek-path';
import { matchChats, within, type ChatFact } from './chat-match';
import { parseTrees } from './tree-parse';

export enum Depth {
  Worktrees = 'worktrees',
  Full = 'full'
}

export type Pr = { number: number; url: string };

export type Prs = Map<string, Pr>;

export type TreesPorts = { git: GitRun; prs: Prs | null; here: string; chats: () => ChatFact[]; runs: () => RunView[]; depth?: Depth };

const BRANCH_LIMIT = 500;
const PR_LIMIT = '100';
const PR_ARGS = ['pr', 'list', '--state', 'open', '--json', 'headRefName,number,url', '--limit', PR_LIMIT];
const NAMES = ['for-each-ref', '--sort=-committerdate', '--format=%(refname:short)', 'refs/heads'];

const PHASES: Record<RunStatus, RunPhase> = {
  [RunStatus.Working]: RunPhase.Working,
  [RunStatus.Review]: RunPhase.Review,
  [RunStatus.Applying]: RunPhase.Other,
  [RunStatus.Conflict]: RunPhase.Other,
  [RunStatus.Failed]: RunPhase.Other,
  [RunStatus.Interrupted]: RunPhase.Other
};

const lines = (out: string) => out.split('\n').map((line) => line.trim()).filter(Boolean);

const canon = (path: string) => realpath(path).catch(() => path);

const emptyView = (state: GitState): TreesView => ({ state, base: null, trees: [], closed: [], gh: false, peek: false });

export async function openPrs(gh: GitRun | null): Promise<Prs | null> {
  if (!gh) {
    return null;
  }

  const done = await gh(PR_ARGS);
  if (done.code !== 0) {
    return null;
  }

  try {
    const rows = JSON.parse(done.out) as { headRefName: string; number: number; url: string }[];

    return new Map(rows.map((row) => [row.headRefName, { number: row.number, url: row.url }]));
  } catch {
    return null;
  }
}

const chatOf = (chat: ChatFact): TreeChat => ({ id: chat.id, title: chat.title, at: chat.at, state: chat.running ? TreeChatState.Running : TreeChatState.Idle });

export function withPrs(view: TreesView, prs: Prs | null): TreesView {
  if (!prs) {
    return view;
  }

  return { ...view, gh: true, trees: view.trees.map((row) => ({ ...row, pr: row.pr ?? prs.get(row.branch) ?? null })) };
}

export async function treesView({ git, prs, here, chats, runs, depth = Depth.Full }: TreesPorts): Promise<TreesView> {
  const full = depth === Depth.Full;
  const none = { code: 0, out: '', err: '' };
  const [probe, worktreeList, branchList] = await Promise.all([git(['rev-parse', '--show-prefix']), git(['worktree', 'list', '--porcelain']), full ? git(NAMES) : none]);
  if (probe.code === GIT_DISABLED) {
    return emptyView(GitState.Off);
  }
  if (probe.code === GIT_MISSING) {
    return emptyView(GitState.NoGit);
  }
  if (probe.code !== 0) {
    return emptyView(GitState.NotRepo);
  }

  const listed = parseTrees(worktreeList.out);
  const alive = await Promise.all(listed.filter((tree) => !tree.prunable && !isPeekPath(tree.path)).map(async (tree) => ({ ...tree, path: await canon(tree.path) })));
  const base = alive[0]?.branch ?? null;
  const facts = await Promise.all(chats().map(async (chat) => ({ ...chat, cwd: await canon(chat.cwd) })));
  const matched = matchChats(alive.map((tree) => tree.path), facts);
  const now = await canon(here);
  const runOf = (branch: string | null) => runs().find((run) => run.branch === branch);

  const trees: TreeRow[] = alive.map((tree, at) => {
    const chatRows = (matched.byTree.get(tree.path) ?? []).sort((a, b) => b.at - a.at);
    const run = runOf(tree.branch);
    const runPr = run?.pr ?? null;

    return {
      path: tree.path,
      branch: tree.branch ?? tree.head.slice(0, 7),
      current: within(now, tree.path),
      primary: at === 0,
      running: run?.status === RunStatus.Working || chatRows.some((chat) => chat.running),
      pr: runPr,
      run: run ? PHASES[run.status] : null,
      chats: chatRows.map(chatOf)
    };
  });

  const names = lines(branchList.out);
  const merged = new Set(base && full ? lines((await git(['branch', '--merged', base, '--format=%(refname:short)'])).out) : []);
  const checkedOut = new Set(alive.map((tree) => tree.branch));
  const loose = names.filter((name) => !checkedOut.has(name) && !merged.has(name));
  const looseRows: TreeRow[] = loose.slice(0, BRANCH_LIMIT).map((name) => ({ path: null, branch: name, current: false, primary: false, running: false, pr: null, run: null, chats: [] }));

  const closed: ClosedRow[] = [
    ...names.filter((name) => !checkedOut.has(name) && merged.has(name)).map((name) => ({ name, reason: ClosedReason.Merged })),
    ...listed.filter((tree) => tree.prunable).map((tree) => ({ name: basename(tree.path), reason: ClosedReason.Removed })),
    ...[...new Set(matched.orphans.map((chat) => basename(chat.cwd)))].map((name) => ({ name, reason: ClosedReason.Removed }))
  ];

  return withPrs({ state: GitState.Ready, base, trees: [...trees, ...looseRows], closed, gh: false, peek: false }, prs);
}
