import { z } from 'zod';
import type { Tool } from './tools';

type Ask = (path: string, project?: string, body?: unknown) => Promise<Record<string, unknown>>;

type Input = { project?: string };

const PROJECT = z.string().optional().describe('Project folder of the Feega editor to ask; defaults to the editor of the current folder');
const NAME = z.string().describe('Branch name');
const FAILED = 'failed';

const read = (ask: Ask, path: string) => async ({ project }: Input) => {
  const reply = await ask(path, project);
  if (typeof reply.error === 'string') {
    throw new Error(reply.error);
  }

  return reply;
};

const write = (ask: Ask, path: string, field: string, chat?: string) => async ({ project, ...input }: Input & Record<string, unknown>) => {
  const reply = await ask(path, project, { [field]: input[field], ...(chat && { chat }) });
  if (typeof reply.error === 'string' || reply.outcome === FAILED) {
    throw new Error(String(reply.error ?? reply.text));
  }

  return reply;
};

const act = (ask: Ask, path: string) => async ({ project }: Input) => {
  const reply = await ask(path, project, {});
  if (typeof reply.error === 'string' || reply.outcome === FAILED) {
    throw new Error(String(reply.error ?? reply.text));
  }

  return reply;
};

export function gitTools(ask: Ask, chat?: string): Record<string, Tool> {
  return {
    feega_git_status: {
      description: 'Git state of the project in the running Feega editor: the branch (or the short hash when HEAD is detached), how many files have uncommitted changes, and whether the tree is clean. Switching branch or commit needs a clean tree. Needs Feega open in this project; no sign-in.',
      input: { project: PROJECT },
      run: read(ask, '/git/status')
    },
    feega_git_branches: {
      description: 'The local branches of the project, most recently committed first, with the current one marked. Needs Feega open in this project.',
      input: { project: PROJECT },
      run: read(ask, '/git/branches')
    },
    feega_git_switch: {
      description: 'Switch the project to an existing local branch, like the branch menu in the Feega top bar. With uncommitted changes it does nothing and returns outcome dirty with the reason: commit first (the Changes tab), then switch. Never stashes, resets, forces or discards. The preview reloads on success.',
      input: { name: NAME, project: PROJECT },
      run: write(ask, '/git/switch', 'name', chat)
    },
    feega_git_branch_create: {
      description: 'Create a new branch from the current HEAD and switch to it. Uncommitted changes come along untouched. Fails when the name is invalid or taken.',
      input: { name: z.string().describe('Name of the new branch'), project: PROJECT },
      run: write(ask, '/git/branch/create', 'name')
    },
    feega_git_sync: {
      description: 'How far the branch is behind and ahead of its remote, as the editor last fetched it (the editor fetches quietly every minute and backs off when offline). behind above zero is what the "update" notice in the Changes tab shows. Needs Feega open in this project.',
      input: { project: PROJECT },
      run: read(ask, '/git/sync')
    },
    feega_git_update: {
      description: 'Bring the branch up to date with its remote, like the update button in the Changes tab: fast-forward, or a rebase when you also have local commits. A conflict aborts the rebase and leaves the repository as it was, then fails with the reason so you can resolve it yourself. Refuses to rebase over uncommitted changes. Never merges, forces, stashes or discards. Does not push.',
      input: { project: PROJECT },
      run: act(ask, '/git/update')
    },
    feega_git_pr: {
      description: 'Whether the open GitHub pull request of the current branch conflicts with its base, with the conflicting files. state is conflicts, clean or none (no pull request, GitHub not connected, or GitHub has not computed it yet). Uses the GitHub connection of the Feega team. Resolve a conflict yourself by merging the base into the branch.',
      input: { project: PROJECT },
      run: read(ask, '/git/pr')
    },
    feega_git_worktrees: {
      description: 'The git worktrees of the project: path, branch (null when detached) and which one this editor is in.',
      input: { project: PROJECT },
      run: read(ask, '/git/worktrees')
    },
    feega_git_worktree_open: {
      description: 'Open another worktree of this repository in Feega, from the paths of feega_git_worktrees. Works with uncommitted changes, which stay where they are. Fails when the host cannot switch folders.',
      input: { path: z.string().describe('Path of the worktree, from feega_git_worktrees'), project: PROJECT },
      run: write(ask, '/git/worktree/open', 'path')
    },
    feega_git_commits: {
      description: 'The last 20 commits of the current branch: hash, short hash, subject, author and time. Pass a hash to feega_git_checkout_commit.',
      input: { project: PROJECT },
      run: read(ask, '/git/commits')
    },
    feega_git_checkout_commit: {
      description: 'Check out a commit, which leaves a detached HEAD: new commits belong to no branch until feega_git_branch_create. With uncommitted changes it does nothing and returns outcome dirty with the reason. Never stashes, resets, forces or discards. The preview reloads on success.',
      input: { sha: z.string().describe('Commit hash from feega_git_commits'), project: PROJECT },
      run: write(ask, '/git/checkout', 'sha', chat)
    }
  };
}
