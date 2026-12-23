import type { DiffRow, Skipped } from '@feega/live-edit/import-kinds';

export enum KeySource {
  Typed = 'typed',
  Env = 'env',
  Local = 'local'
}

export enum PenpotStep {
  Key = 'key',
  File = 'file',
  Choose = 'choose',
  Diff = 'diff',
  Applied = 'applied',
  Inserted = 'inserted'
}

export type BoardChoice = { id: string; name: string; page: string };

export enum EnvConsent {
  Granted = 'granted'
}

export type PenpotView = {
  step: PenpotStep;
  instance?: string;
  url?: string;
  keyFrom?: KeySource;
  envFor?: string;
  boards?: BoardChoice[];
  board?: string;
  inserted?: string;
  rows?: DiffRow[];
  note?: string;
  error?: string;
  applied?: { count: number; skipped: Skipped[] };
};
