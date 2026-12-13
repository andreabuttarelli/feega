import { BranchOutcome, PullDraft, PullPush } from '../../messages';
import type { BranchHost } from './branch-host';
import type { Outcome } from './git-branches';

type Route = (query: URLSearchParams, body: unknown) => Promise<unknown>;

const missing = (field: string): Outcome => ({ outcome: BranchOutcome.Failed, text: `Send a ${field}.` });

const stringOf = (body: unknown, field: string): string | null => {
  const value = (body as Record<string, unknown> | null)?.[field];

  return typeof value === 'string' && value.trim() ? value : null;
};

const write =
  (field: string, act: (value: string) => Promise<Outcome>): Route =>
  async (_query, body) => {
    const value = stringOf(body, field);

    return value === null ? missing(field) : act(value);
  };

const textOf = (body: unknown, field: string): string => {
  const value = (body as Record<string, unknown> | null)?.[field];

  return typeof value === 'string' ? value : '';
};

const flagOf = (body: unknown, field: string) => (body as Record<string, unknown> | null)?.[field] === true;

export const gitRoutes = (host: BranchHost): Record<string, Route> => ({
  '/git/status': async () => {
    const { state, branch, detached, dirty } = await host.show();

    return { state, branch, detached, dirty, clean: dirty === 0 };
  },
  '/git/branches': async () => {
    const { branch, detached, branches } = await host.show();

    return { branch, detached, branches };
  },
  '/git/worktrees': async () => ({ worktrees: (await host.show()).worktrees }),
  '/git/commits': async () => ({ commits: (await host.show()).commits }),
  '/git/switch': write('name', host.switchBranch),
  '/git/branch/create': write('name', host.createBranch),
  '/git/branch/from-current': write('name', host.branchFromCurrent),
  '/git/pr': async () => host.pullState(),
  '/git/pr/create': async (_query, body) => {
    const given = (field: string) => typeof (body as Record<string, unknown> | null)?.[field] === 'string';
    const defaults = given('title') && given('body') ? null : await host.pullState();

    return host.createPull({
      base: textOf(body, 'base'),
      title: given('title') ? textOf(body, 'title') : (defaults?.title ?? ''),
      body: given('body') ? textOf(body, 'body') : (defaults?.body ?? ''),
      draft: flagOf(body, 'draft') ? PullDraft.Yes : PullDraft.No,
      push: flagOf(body, 'push') ? PullPush.Push : PullPush.Skip
    });
  },
  '/git/checkout': write('sha', host.checkoutCommit),
  '/git/worktree/open': write('path', host.openWorktree)
});
