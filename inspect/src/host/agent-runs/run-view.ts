import type { FileDiff } from '../../messages';

export enum RunStatus {
  Working = 'working',
  Review = 'review',
  Applying = 'applying',
  Conflict = 'conflict',
  Failed = 'failed',
  Interrupted = 'interrupted'
}

export enum FileKind {
  Added = 'added',
  Modified = 'modified',
  Deleted = 'deleted'
}

export type RunFile = { path: string; kind: FileKind; diff: FileDiff | null };

export type RunPullRequest = { number: number; url: string };

export type RunView = {
  id: string;
  chat: string | null;
  agent: string;
  branch: string;
  into: string | null;
  prompt: string;
  status: RunStatus;
  summary: string;
  plan: string[];
  files: RunFile[];
  conflicts: string[];
  note: string | null;
  pr: RunPullRequest | null;
  project?: string;
};
