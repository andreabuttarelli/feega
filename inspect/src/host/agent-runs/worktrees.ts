export enum WorktreeKind {
  Agent = 'agent',
  Edit = 'edit'
}

export const WORKTREE_KINDS: Record<WorktreeKind, { branchRoot: string }> = {
  [WorktreeKind.Agent]: { branchRoot: 'feega/agent-' },
  [WorktreeKind.Edit]: { branchRoot: 'feega/edit-' }
};

export type Checkout = { id: string; dir: string; home: string; branch: string; base: string };

export type Delta = { path: string; before: Buffer | null; after: Buffer | null };

export type Leftover = Pick<Checkout, 'id' | 'dir' | 'home' | 'branch'>;

export type Worktrees = {
  root?: string;
  add: (id: string, base: string) => Promise<Checkout>;
  delta: (checkout: Checkout, summary?: string) => Promise<Delta[]>;
  ignored: (checkout: Checkout) => Promise<string[]>;
  remove: (checkout: Leftover) => Promise<void>;
  held: (checkout: Leftover) => Promise<Checkout | null>;
  leftovers: () => Promise<Leftover[]>;
};
