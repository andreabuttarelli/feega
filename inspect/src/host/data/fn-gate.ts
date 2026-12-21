type Entry = { key: string; writes: boolean; muted: string[] };

export type FnEntries = Record<string, Entry>;

export type FnGate = {
  approved: (id: string, key: string) => boolean;
  approve: (id: string, key: string) => void;
  writes: (id: string, key: string) => boolean;
  enableWrites: (id: string, key: string) => void;
  muted: (id: string, key: string, fn: string) => boolean;
  mute: (id: string, key: string, fn: string) => void;
};

type Store = { read: () => FnEntries | undefined; write: (value: FnEntries) => unknown; root: () => string };

const SEPARATOR = '::';

export function storedFnGate({ read, write, root }: Store): FnGate {
  const slot = (id: string) => `${root()}${SEPARATOR}${id}`;
  const current = (id: string, key: string): Entry | undefined => {
    const entry = read()?.[slot(id)];

    return entry?.key === key ? entry : undefined;
  };
  const put = (id: string, entry: Entry) => void write({ ...read(), [slot(id)]: entry });
  const change = (id: string, key: string, edit: (entry: Entry) => Entry) => {
    const entry = current(id, key);
    entry && put(id, edit(entry));
  };

  return {
    approved: (id, key) => current(id, key) !== undefined,
    approve: (id, key) => put(id, { key, writes: false, muted: [] }),
    writes: (id, key) => current(id, key)?.writes === true,
    enableWrites: (id, key) => change(id, key, (entry) => ({ ...entry, writes: true })),
    muted: (id, key, fn) => current(id, key)?.muted.includes(fn) === true,
    mute: (id, key, fn) => change(id, key, (entry) => ({ ...entry, muted: [...new Set([...entry.muted, fn])] }))
  };
}

export function memoryFnGate(root = ''): FnGate {
  let kept: FnEntries | undefined;

  return storedFnGate({ read: () => kept, write: (value) => void (kept = value), root: () => root });
}
