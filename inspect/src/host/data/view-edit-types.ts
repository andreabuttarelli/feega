import type { Card } from './dashboard-cards';

export enum EditOp {
  Update = 'update',
  Move = 'move',
  Resize = 'resize',
  Remove = 'remove',
  Add = 'add',
  Rename = 'rename',
  Icon = 'icon'
}

export type ViewEdit =
  | { op: EditOp.Update; at: number; patch: Card }
  | { op: EditOp.Move; from: number; to: number }
  | { op: EditOp.Resize; at: number; columns: number }
  | { op: EditOp.Remove; at: number }
  | { op: EditOp.Add; card: Card; at?: number }
  | { op: EditOp.Rename; title: string }
  | { op: EditOp.Icon; icon: string };
