import { ToView, type ChangeEntryRow, type CheckpointRow, type ViewMessage } from '../messages';

type Heard<Kind extends ToView> = Extract<ViewMessage, { kind: Kind }>;

export type Said = { ok: boolean; text: string; undo: string | null };

export const checkpoints = $state<{ list: CheckpointRow[]; entries: ChangeEntryRow[]; possible: boolean; say: string | null; said: Said | null }>({ list: [], entries: [], possible: false, say: null, said: null });

export function checkpointsHeard(message: Heard<ToView.Checkpoints>) {
  checkpoints.list = message.checkpoints;
  checkpoints.entries = message.entries;
  checkpoints.possible = message.possible;
  checkpoints.say = message.say;
}

export function titleHeard({ id, title, line }: Heard<ToView.TitleUpdated>) {
  checkpoints.entries = checkpoints.entries.map((entry) => (entry.id === id ? { ...entry, title, line } : entry));
}

export function backHeard({ ok, text, undo }: Heard<ToView.CheckpointBack>) {
  checkpoints.said = { ok, text, undo };
}

export function undoneHeard({ id, ok, text }: Heard<ToView.ChangeUndone>) {
  checkpoints.said = { ok, text, undo: null };
  checkpoints.entries = ok ? checkpoints.entries.filter((entry) => entry.id !== id) : checkpoints.entries;
}
