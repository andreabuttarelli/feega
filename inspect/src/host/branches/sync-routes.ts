import type { GitView, PrView } from '../../messages';
import type { Outcome } from './git-branches';

type Route = (query: URLSearchParams, body: unknown) => Promise<unknown>;

export type SyncHost = {
  sync: () => Promise<GitView>;
  update: () => Promise<Outcome>;
  pr: () => Promise<PrView>;
};

export const syncRoutes = (host: SyncHost): Record<string, Route> => ({
  '/git/sync': async () => {
    const { state, branch, upstream, ahead, behind } = await host.sync();

    return { state, branch, upstream, ahead, behind };
  },
  '/git/update': () => host.update(),
  '/git/pr': () => host.pr()
});
