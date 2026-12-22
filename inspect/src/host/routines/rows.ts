import type { RoutineView } from './host';
import { TRIGGERS, TriggerKind } from './routine';
import type { Hook } from './hooks';
import type { Outcome, Run } from './store';

export type RoutineRun = { at: string; trigger: TriggerKind; outcome: Outcome; tokens?: number; proposals: string[]; note?: string };

export type RoutineRow = {
  id: string;
  name: string;
  enabled: boolean;
  trigger: string;
  agent: string;
  scope: string[];
  next: number | null;
  runsToday: number;
  runsPerDay: number;
  hook: Hook | null;
  needsHost: boolean;
  history: RoutineRun[];
  running: boolean;
};

const runOf = ({ at, trigger, outcome, tokens, proposals, note }: Run): RoutineRun => ({ at, trigger, outcome, proposals, ...(tokens !== undefined && { tokens }), ...(note && { note }) });

export const rowOf = ({ routine, next, runsToday, hook, history, running }: RoutineView): RoutineRow => ({
  id: routine.id,
  name: routine.name,
  enabled: routine.enabled,
  trigger: TRIGGERS[routine.trigger.kind].label(routine.trigger),
  agent: routine.agent,
  scope: routine.scope,
  next,
  runsToday,
  runsPerDay: routine.limits.runsPerDay,
  hook,
  needsHost: TRIGGERS[routine.trigger.kind].fed && hook === null,
  history: history.map(runOf),
  running
});
