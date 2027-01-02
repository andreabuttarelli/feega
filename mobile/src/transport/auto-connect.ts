import { OwnerRefused } from './owner-claim';
import { HostKind, type Host } from './relay';

export const LAST_HOST_KEY = 'feega.lastHost';
const LEFT_KEY = 'feega.left';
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

export function pickComputer(hosts: Host[], lastUsed: string | null, left: string[]): Host | null {
  const on = hosts.filter((host) => host.kind === HostKind.Own && host.online && !left.includes(host.id));

  return on.find((host) => host.id === lastUsed) ?? on.sort((a, b) => seenAt(b) - seenAt(a))[0] ?? null;
}

export type JoinPorts = {
  hosts: () => Promise<Host[]>;
  store: Store;
  use: (host: Host) => Promise<void>;
  scanFirst: (why: string) => void;
  still: () => boolean;
};

export async function connectOwnComputer({ hosts, store, use, scanFirst, still }: JoinPorts): Promise<void> {
  const left = leftComputers(store);
  const listed = await hosts().catch(() => []);
  const host = pickComputer(listed, await store.get(LAST_HOST_KEY), await left.all());
  if (!host || !still()) {
    return;
  }

  try {
    await use(host);
    await store.set(LAST_HOST_KEY, host.id);
  } catch (error) {
    if (!(error instanceof OwnerRefused && error.needsNewScan)) {
      return;
    }

    await left.add(host.id);
    scanFirst(error.message);
  }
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
