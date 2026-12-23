import type { DiffRow, Kind, Skipped } from '@feega/live-edit/import-kinds';

export enum FigmaStep {
  SignedOut = 'signed-out',
  Disconnected = 'disconnected',
  Connected = 'connected',
  Diff = 'diff',
  Applied = 'applied'
}

export type FigmaView = {
  step: FigmaStep;
  team: string | null;
  connectedBy: string | null;
  canManage: boolean;
  rows?: DiffRow[];
  note?: string;
  error?: string;
  applied?: { count: number; kinds: Kind[]; skipped: Skipped[] };
};

export const keyOf = (row: { name: string; mode?: string }) => `${row.name}|${row.mode ?? ''}`;
