export enum SourceKind {
  Page = 'page',
  Variant = 'variant',
  Proposal = 'proposal',
  Checkpoint = 'checkpoint',
  Worktree = 'worktree',
  Frame = 'frame',
  ChangeBefore = 'change-before',
  ChangeAfter = 'change-after'
}

export type Source = { kind: SourceKind; ref: string };
