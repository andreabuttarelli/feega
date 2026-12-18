export enum Place {
  Project = 'project',
  Home = 'home'
}

export enum Reason {
  Change = 'change',
  Discard = 'discard',
  Switch = 'switch',
  Worktree = 'worktree',
  Apply = 'apply',
  Restore = 'restore'
}

export type Snapshot = { id: string; place: Place; at: number; reason: string; files: number };
