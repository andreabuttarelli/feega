import { OwnerRefused } from './owner-claim';
import { HostKind, type Host } from './relay';

export const LAST_HOST_KEY = 'feega.lastHost';
const LEFT_KEY = 'feega.removed';
const SEEK_SOON_MS = 5_000;
const SEEK_LATER_MS = 30_000;
const SOON_FOR_MS = 60_000;

type Store = { get: (key: string) => Promise<string | null>; set: (key: string, value: string) => Promise<void> };

export type Left = { all: () => Promise<string[]>; add: (id: string) => Promise<void>; remove: (id: string) => Promise<void> };

export function leftComputers(store: Store): Left {
  const all = async (): Promise<string[]> => JSON.parse((await store.get(LEFT_KEY)) ?? '[]');
  const keep = (ids: string[]) => store.set(LEFT_KEY, JSON.stringify(ids));

  return {
    all,
    add: async (id) => keep([...new Set([...(await all()), id])]),
    remove: async (id) => keep((await all()).filter((kept) => kept !== id))
  };
}

const seenAt = (host: Host): number => Date.parse(host.lastSeenAt ?? '') || 0;

const newestFirst = (hosts: Host[]): Host[] => [...hosts].sort((a, b) => seenAt(b) - seenAt(a));

export function computersOn(hosts: Host[], lastUsed: string | null): Host[] {
  const on = newestFirst(hosts.filter((host) => host.kind === HostKind.Own && host.online));

  return [...on.filter((host) => host.id === lastUsed), ...on.filter((host) => host.id !== lastUsed)];
}

export enum Computer {
  Looking = 'looking',
  Found = 'found',
  None = 'none',
  Off = 'off',
  Silent = 'silent',
  Unlisted = 'unlisted'
}

export type Sought = { state: Computer; name: string; why: string };

export const sought = (state: Computer, name = '', why = ''): Sought => ({ state, name, why });

export type JoinPorts = {
  hosts: () => Promise<Host[]>;
  store: Store;
  use: (host: Host) => Promise<void>;
  scanFirst: (why: string) => void;
  still: () => boolean;
  refused: Map<string, string>;
};

const needsScan = (error: unknown): error is OwnerRefused => error instanceof OwnerRefused && error.needsNewScan;

export async function connectOwnComputer({ hosts, store, use, scanFirst, still, refused }: JoinPorts): Promise<Sought | null> {
  const listed = await hosts().catch(() => null);
  if (!listed) {
    return sought(Computer.Unlisted);
  }

  const removed = await leftComputers(store).all();
  const own = newestFirst(listed.filter((host) => host.kind === HostKind.Own && !removed.includes(host.id)));
  if (!own.length) {
    return sought(Computer.None);
  }

  const on = computersOn(own, await store.get(LAST_HOST_KEY));
  if (!on.length) {
    return sought(Computer.Off, own[0].name);
  }

  let silent: Sought | null = null;
  let toScan = '';
  for (const host of on) {
    if (!still()) {
      return null;
    }

    const known = refused.get(host.id);
    if (known !== undefined) {
      silent ??= sought(Computer.Silent, host.name, known);
      continue;
    }

    try {
      await use(host);
      await store.set(LAST_HOST_KEY, host.id);

      return sought(Computer.Found, host.name);
    } catch (error) {
      const why = error instanceof OwnerRefused ? error.message : '';
      silent ??= sought(Computer.Silent, host.name, why);
      if (needsScan(error)) {
        refused.set(host.id, why);
        toScan ||= why;
      }
    }
  }

  toScan && scanFirst(toScan);

  return silent;
}

export type SeekPorts = { join: () => Promise<boolean>; sleep: (ms: number) => Promise<void>; stopped: () => boolean };

export async function seekComputer({ join, sleep, stopped }: SeekPorts): Promise<void> {
  let lookedMs = 0;
  while (!stopped()) {
    const found = await join().catch(() => false);
    const napMs = found || lookedMs < SOON_FOR_MS ? SEEK_SOON_MS : SEEK_LATER_MS;
    lookedMs = found ? 0 : lookedMs + napMs;
    await sleep(napMs);
  }
}
