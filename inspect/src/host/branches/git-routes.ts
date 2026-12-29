import { BranchOutcome } from '../../messages';
import type { BranchHost } from './branch-host';
import type { Outcome } from './git-branches';

type Route = (query: URLSearchParams, body: unknown) => Promise<unknown>;

const missing = (field: string): Outcome => ({ outcome: BranchOutcome.Failed, text: `Send a ${field}.` });

const stringOf = (body: unknown, field: string): string | null => {
  const value = (body as Record<string, unknown> | null)?.[field];

  return typeof value === 'string' && value.trim() ? value : null;
};

const callerOf = (body: unknown): string | undefined => {
  const value = (body as Record<string, unknown> | null)?.chat;

  return typeof value === 'string' && value ? value : undefined;
};

const write =
  (field: string, act: (value: string, caller?: string) => Promise<Outcome | undefined>): Route =>
  async (_query, body) => {
    const value = stringOf(body, field);

    return value === null ? missing(field) : act(value, callerOf(body));
  };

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
  '/git/checkout': write('sha', host.checkoutCommit),
  '/git/worktree/open': write('path', host.openWorktree)
});
