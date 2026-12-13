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

const writeFields = (ask: Ask, path: string, fields: string[]) => async ({ project, ...input }: Input & Record<string, unknown>) => {
  const body = Object.fromEntries(fields.filter((field) => input[field] !== undefined).map((field) => [field, input[field]]));
  const reply = await ask(path, project, body);
  if (typeof reply.error === 'string' || reply.outcome === FAILED) {
    throw new Error(String(reply.error ?? reply.text));
  }

  return reply;
};

const write = (ask: Ask, path: string, field: string) => writeFields(ask, path, [field]);

export function gitTools(ask: Ask): Record<string, Tool> {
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
      run: write(ask, '/git/switch', 'name')
    },
    feega_git_branch_create: {
      description: 'Create a new branch from the current HEAD and switch to it. Uncommitted changes come along untouched. Fails when the name is invalid or taken.',
      input: { name: z.string().describe('Name of the new branch'), project: PROJECT },
      run: write(ask, '/git/branch/create', 'name')
    },
    feega_git_branch_from_current: {
      description: 'Move the uncommitted changes to a new branch: creates the branch from the current HEAD, switches to it and carries the working tree along, so the original branch stays as it was. Uses git switch -c, never stashes, resets or discards. Works when the tree is clean too. Fails when the name is invalid or taken. The preview reloads on success.',
      input: { name: z.string().describe('Name of the new branch'), project: PROJECT },
      run: write(ask, '/git/branch/from-current', 'name')
    },
    feega_git_pr: {
      description: 'Pull request state of the current branch: whether one can be opened (status ready), why not (refused or unsupported, with the reason), the default base and the other bases of origin, the suggested title and body, whether the branch is pushed, how many uncommitted changes a pull request would leave out, how it would be created (gh, api or url) and, when one is already open, its number, link, state and checks summary.',
      input: { project: PROJECT },
      run: read(ask, '/git/pr')
    },
    feega_git_create_pr: {
      description: 'Open a pull request for the current branch, like Create pull request in the Feega branch menu. Refuses, with the reason, on the default branch, without commits ahead of the base, when a pull request is already open, or on a remote that is not GitHub. A branch not on origin needs push true, which runs git push -u origin and never forces. Uses the gh CLI when signed in, else the team GitHub connection of Feega, else opens the GitHub compare page in the browser. Uncommitted changes are not included and the answer says so. Returns the pull request link.',
      input: {
        title: z.string().optional().describe('Title; defaults to the last commit subject'),
        body: z.string().optional().describe('Description; defaults to the commit list'),
        base: z.string().optional().describe('Base branch; defaults to the default branch of origin'),
        draft: z.boolean().optional().describe('Open as a draft'),
        push: z.boolean().optional().describe('Push the branch first when it is not on origin'),
        project: PROJECT
      },
      run: writeFields(ask, '/git/pr/create', ['title', 'body', 'base', 'draft', 'push'])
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
      run: write(ask, '/git/checkout', 'sha')
    }
  };
}
