export enum SessionState {
  Off = 'off',
  Idle = 'idle',
  Active = 'active',
  Applied = 'applied'
}

export enum LeftReason {
  Dirty = 'dirty',
  Changed = 'changed',
  Moved = 'moved',
  Staged = 'staged'
}

export type Left = { path: string; reason: LeftReason };

export type SessionView = { state: SessionState; label: string; branch: string | null; changes: number; files: number; dirty: string[]; canApply: boolean; canDiscard: boolean };

export type ApplyResult = { ok: true; sha: string | null; committed: string[]; left: Left[] } | { ok: false; reason: string };

const LEFT_TEXT: Record<LeftReason, string> = {
  [LeftReason.Dirty]: 'had your own uncommitted changes',
  [LeftReason.Changed]: 'changed after the last Feega edit',
  [LeftReason.Moved]: 'changed in git since the session began',
  [LeftReason.Staged]: 'has staged changes of your own'
};

export const DISCARD_QUESTION = 'Discard every Feega change in this session? Your own uncommitted work stays as it was.';

export const DISCARD_ACTION = 'Discard all';

const files = (n: number) => `${n} file${n === 1 ? '' : 's'}`;

export function appliedText(out: Extract<ApplyResult, { ok: true }>): string {
  const head = out.committed.length ? `Applied ${files(out.committed.length)} to your branch.` : 'Nothing to commit: your branch already has these changes.';
  const left = out.left.map((l) => `${l.path} ${LEFT_TEXT[l.reason]}`);

  return left.length ? `${head} Left uncommitted: ${left.join('; ')}.` : head;
}
