import type { RoutineView } from './host';
import { modelText } from '../goals/goal-proposal';
import { TRIGGERS, TriggerKind } from './routine';
import { triggerWords, type EventNames } from './trigger-words';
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
  prompt: string;
  model: string;
  next: number | null;
  runsToday: number;
  runsPerDay: number;
  hook: Hook | null;
  needsHost: boolean;
  history: RoutineRun[];
  running: boolean;
};

const runOf = ({ at, trigger, outcome, tokens, proposals, note }: Run): RoutineRun => ({ at, trigger, outcome, proposals, ...(tokens !== undefined && { tokens }), ...(note && { note }) });

export const rowOf = ({ routine, next, runsToday, hook, history, running }: RoutineView, names: EventNames = {}): RoutineRow => ({
  id: routine.id,
  name: routine.name,
  enabled: routine.enabled,
  trigger: triggerWords(routine.trigger, names),
  agent: routine.agent,
  scope: routine.scope,
  prompt: routine.prompt,
  model: modelText(routine),
  next,
  runsToday,
  runsPerDay: routine.limits.runsPerDay,
  hook,
  needsHost: TRIGGERS[routine.trigger.kind].fed && hook === null,
  history: history.map(runOf),
  running
});
