import type { RoutineRow, RoutineRun } from '../host/routines/rows';
import { Outcome } from '../host/routines/outcome';

export const HISTORY_SHOWN = 5;

export const HOST_COMMAND = 'npx feega host';

export const OUTCOME_TEXT: Record<Outcome, string> = {
  [Outcome.Proposed]: 'Proposed a change',
  [Outcome.Nothing]: 'Nothing to change',
  [Outcome.Failed]: 'Failed',
  [Outcome.OverRuns]: 'Stopped: daily run cap',
  [Outcome.OverTokens]: 'Stopped: daily token budget',
  [Outcome.AgentOff]: 'Skipped: agent is off',
  [Outcome.Asked]: 'Asked you first'
};

const NO_NEXT = 'No schedule';
const MINUTE_MS = 60_000;

export const nextText = (row: Pick<RoutineRow, 'enabled' | 'next'>, now: number): string => {
  if (!row.enabled) {
    return 'Off';
  }
  if (row.next === null) {
    return NO_NEXT;
  }

  const minutes = Math.max(0, Math.round((row.next - now) / MINUTE_MS));

  return minutes < 60 ? `Next in ${minutes} min` : `Next ${new Date(row.next).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`;
};

export const runLine = (run: RoutineRun): string => [OUTCOME_TEXT[run.outcome], run.tokens !== undefined && `${run.tokens} tokens`, run.proposals.length > 0 && `${run.proposals.length} proposal`, run.note].filter(Boolean).join(' · ');
