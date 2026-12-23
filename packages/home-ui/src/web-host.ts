import { GUTTER } from './chrome';
import type { HomeHost, NewProjectAsk } from './host';

export type Route = 'open' | 'create';

export type Outcome = { ok: true } | { ok: false; reason: string };

export type WebHostDeps = {
  post: (route: Route, body: unknown) => Promise<unknown>;
  busy: (name: string) => void;
  failed: (name: string, reason: string) => void;
  reload: () => void;
  pick?: () => Promise<string | null>;
};

const nameOf = (dir: string) => dir.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || dir;

const nothing = async () => undefined;

export function webHost({ post, busy, failed, reload, pick }: WebHostDeps): HomeHost {
  const settle = async (name: string, route: 'open' | 'create', body: unknown) => {
    busy(name);
    const outcome = (await post(route, body)) as Outcome;
    if (outcome.ok) {
      reload();
      return;
    }

    failed(name, outcome.reason);
  };

  const open = (dir: string) => settle(nameOf(dir), 'open', { dir });

  const pickFolder = async () => {
    const dir = await pick?.();
    if (dir) {
      await open(dir);
    }
  };

  return {
    titlebarInset: GUTTER,
    open,
    create: (ask: NewProjectAsk) => settle(ask.name, 'create', ask),
    pickFolder: pick ? pickFolder : nothing,
    pickParent: pick ?? (async () => null),
    openInBrowser: nothing,
    clone: nothing
  };
}
