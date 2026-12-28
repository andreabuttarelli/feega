import { PreviewState, type TreePreview } from '../../messages';
import type { PortAllocator } from './ports';

export type Started = { url: string; stop: () => void } | { reason: string };

export type PreviewDeps = { start: (dir: string, port: number) => Promise<Started>; ports: PortAllocator; post: (list: TreePreview[]) => unknown };

type Held = { view: TreePreview; stop: (() => void) | null; pending: Promise<TreePreview> | null };

export function previews({ start, ports, post }: PreviewDeps) {
  const held = new Map<string, Held>();

  const list = (): TreePreview[] => [...held.values()].map((each) => ({ ...each.view }));

  const publish = () => post(list());

  async function launch(dir: string, entry: Held): Promise<TreePreview> {
    try {
      const port = await ports.take(dir);
      entry.view = { path: dir, state: PreviewState.Starting, url: null, port, reason: null };
      publish();

      const started = await start(dir, port);
      if ('reason' in started) {
        ports.release(dir);
        entry.view = { path: dir, state: PreviewState.Failed, url: null, port: null, reason: started.reason };
      } else {
        entry.stop = started.stop;
        entry.view = { path: dir, state: PreviewState.Ready, url: started.url, port, reason: null };
      }
    } catch (error) {
      entry.view = { path: dir, state: PreviewState.Failed, url: null, port: null, reason: error instanceof Error ? error.message : String(error) };
    }

    entry.pending = null;
    publish();

    return entry.view;
  }

  async function ensure(dir: string): Promise<TreePreview> {
    const known = held.get(dir);
    if (known?.pending) {
      return known.pending;
    }
    if (known && known.view.state !== PreviewState.Failed) {
      return known.view;
    }

    const entry: Held = known ?? { view: { path: dir, state: PreviewState.Starting, url: null, port: null, reason: null }, stop: null, pending: null };
    held.set(dir, entry);
    entry.pending = launch(dir, entry);

    return entry.pending;
  }

  async function release(dir: string) {
    const entry = held.get(dir);
    held.delete(dir);
    publish();

    await entry?.pending;
    entry?.stop?.();
    ports.release(dir);
  }

  const stopAll = () => [...held.keys()].forEach((dir) => void release(dir));

  return { ensure, release, stopAll, list };
}

export type Previews = ReturnType<typeof previews>;
