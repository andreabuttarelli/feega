import { GUTTER } from './chrome';
import { folderNameOf } from '../../../cli/lib/figma-sites/project';
import { MigrateState, type HomeHost, type MigrateAsk, type MigrateProgress, type NewProjectAsk } from './host';

export type Route = 'open' | 'create' | 'migrate' | 'migrate-progress';

export type Outcome = { ok: true } | { ok: false; reason: string };

export type WebHostDeps = {
  post: (route: Route, body: unknown) => Promise<unknown>;
  busy: (name: string) => void;
  done: (lines: string[]) => void;
  failed: (name: string, reason: string) => void;
  reload: () => void;
  progress: (lines: string[]) => void;
  wait: (ms: number) => Promise<void>;
  pick?: () => Promise<string | null>;
};

const nameOf = (dir: string) => dir.replace(/[\\/]+$/, '').split(/[\\/]/).pop() || dir;

const POLL_MS = 700;

const nothing = async () => undefined;

export function webHost({ post, busy, done, failed, reload, progress, wait, pick }: WebHostDeps): HomeHost {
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

  const migrate = async (ask: MigrateAsk) => {
    const name = folderNameOf(ask.url);
    busy(name);
    const started = (await post('migrate', ask)) as Outcome;
    if (!started.ok) {
      failed(name, started.reason);
      return;
    }

    for (;;) {
      const state = (await post('migrate-progress', null)) as MigrateProgress;
      progress(state.lines);
      if (state.state === MigrateState.Done) {
        done(state.lines);
        return;
      }
      if (state.state === MigrateState.Failed) {
        failed(name, state.reason);
        return;
      }
      await wait(POLL_MS);
    }
  };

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
    clone: nothing,
    migrate
  };
}
