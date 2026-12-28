import { ProposalState, type DirectionSet } from '../transport/types';

const DECIDED_SHOWN = 3;

export enum Act {
  Accept = 'accept',
  Discard = 'discard',
  Undo = 'undo'
}

export enum Phase {
  Idle = 'idle',
  Pending = 'pending',
  Failed = 'failed'
}

export type Doing = { phase: Phase.Idle } | { phase: Phase.Pending; id: string; act: Act } | { phase: Phase.Failed; id: string; act: Act; reason: string };

export const ACT_WORDS: Record<Act, { pending: string; failed: string }> = {
  [Act.Accept]: { pending: 'Applying on your computer', failed: 'Not applied.' },
  [Act.Discard]: { pending: 'Discarding', failed: 'Not discarded.' },
  [Act.Undo]: { pending: 'Undoing on your computer', failed: 'Not undone.' }
};

export const isWaiting = (set: DirectionSet): boolean => set.directions.some((one) => one.state === ProposalState.Ready);

export function shownSets(sets: DirectionSet[]): DirectionSet[] {
  const decided = sets.filter((set) => !isWaiting(set)).slice(-DECIDED_SHOWN);

  return sets.filter((set) => isWaiting(set) || decided.includes(set));
}
