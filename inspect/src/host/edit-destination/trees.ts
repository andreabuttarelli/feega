export type Probe = { git: boolean; branch: string | null; dirty: boolean };

export type Tree = { home: string; branch: string };

export type Merged = { ok: true } | { ok: false; reason: string; conflicts: string[] };

export type Opened = { ok: true; url: string } | { ok: false; reason: string };

export type EditTrees = {
  probe: () => Promise<Probe>;
  commitAll: (tree: Tree, message: string) => Promise<void>;
  ahead: (tree: Tree) => Promise<number>;
  merge: (tree: Tree) => Promise<Merged>;
  pullRequest: (tree: Tree & { commit?: string }, base: string, title: string, body?: string) => Promise<Opened>;
};
