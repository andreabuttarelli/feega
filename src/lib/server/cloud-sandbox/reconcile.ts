import type { AlertKind } from '../spend/owner-alert';

export enum ReconcileAction {
  Close = 'close',
  FailStuck = 'fail_stuck',
  StopExpired = 'stop_expired',
  StopOverdue = 'stop_overdue',
  StopCapped = 'stop_capped',
  StopIdle = 'stop_idle',
  RestopParked = 'restop_parked',
  StopStray = 'stop_stray',
  RemoveOrphan = 'remove_orphan',
  StopOrphan = 'stop_orphan',
  StopUnverified = 'stop_unverified',
  DeleteIdle = 'delete_idle',
  DeleteSnapshot = 'delete_snapshot',
  RemoveLeftover = 'remove_leftover',
  KeepOld = 'keep_old',
  KeepUnsaved = 'keep_unsaved',
  WarnCapped = 'warn_capped',
  ClearCapped = 'clear_capped',
  RemoveSecond = 'remove_second',
  CloseGhost = 'close_ghost'
}

export const ORPHAN_ACTIONS: ReadonlySet<ReconcileAction | AlertKind> = new Set([ReconcileAction.StopStray, ReconcileAction.StopOrphan, ReconcileAction.RemoveOrphan]);

export type ReconcileRecord = { action: ReconcileAction | AlertKind; providerName: string; sandboxId: string | null; orgId: string | null; projectId: string | null; reason: string };

export type ReconcileRow = { id: string; action: ReconcileAction | AlertKind; providerName: string; reason: string; atMs: number };
