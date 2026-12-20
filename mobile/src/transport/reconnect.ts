import { ConnectionKind } from './connect';

export enum Recovery {
  Retry = 'retry',
  Repair = 'repair'
}

const RECOVERY: Record<ConnectionKind, Recovery> = {
  [ConnectionKind.Lan]: Recovery.Repair,
  [ConnectionKind.Remote]: Recovery.Retry,
  [ConnectionKind.Cloud]: Recovery.Retry,
  [ConnectionKind.Link]: Recovery.Repair
};

const FIRST_DELAY_MS = 1000;
const LAST_DELAY_MS = 30_000;

export const recoveryOf = (kind: ConnectionKind): Recovery => RECOVERY[kind];

export const retryDelay = (attempt: number): number => Math.min(FIRST_DELAY_MS * 2 ** attempt, LAST_DELAY_MS);
