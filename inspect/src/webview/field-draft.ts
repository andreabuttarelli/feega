export enum UndoOwner {
  Field = 'field',
  Files = 'files'
}

export const undoOwner = (at: { typing: boolean; inPanel: boolean; drafting: boolean }): UndoOwner => (at.typing && (!at.inPanel || at.drafting) ? UndoOwner.Field : UndoOwner.Files);

export function draftKeeper() {
  const drafts = new WeakSet<EventTarget>();

  return {
    typed: (e: Event) => void (e.target && drafts.add(e.target)),
    kept: (e: Event) => void (e.target && drafts.delete(e.target)),
    holds: (target: EventTarget | null) => target !== null && drafts.has(target)
  };
}
